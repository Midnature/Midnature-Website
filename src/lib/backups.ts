import "server-only";
import { AwsClient } from "aws4fetch";

/* The site can look at backups and ask for one. It can't make, change or delete them: its R2 key is read-only, and the
   work happens in GitHub Actions (tools/backup), which holds the other keys. */
export type Run = {
  id: string; kind: "daily" | "manual" | "safety"; folder: string | null; by: string; status: "running" | "verified" | "failed"; stage: string; started: string; finished?: string; monthly?: boolean; bytes?: number;
  download?: { name: string; size: number }[]; tables?: number; rows?: number; files?: number; files_bytes?: number; new_files?: number; deep?: boolean; error?: string; detail?: string; warning?: string;
};
export type Restore = { id: string; backup: string; target: "rehearsal" | "staging" | "production"; what: string; by: string; status: Run["status"]; stage: string; started: string; finished?: string; error?: string; detail?: string; warning?: string; safety?: string };
export type Status = { runs: Run[]; restores: Restore[]; used?: number; limit?: number };
export type Manifest = { id: string; created: string; postgres: string; accounts: string; tables: { schema: string; name: string; rows: string }[]; files: { name: string; size: number }[]; storage: { bucket: string; path: string; size: number; sha256: string }[]; verified: { at: string; every_file_read: boolean } | null };

const env = process.env;
export const missingStore = () => ["R2_ACCOUNT_ID", "R2_BUCKET", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY"].filter((n) => !env[n]);
export const canStart = () => Boolean(env.BACKUP_GITHUB_TOKEN);
export const REPO = env.BACKUP_REPO || "Midnature/Midnature-Website";

const aws = () => new AwsClient({ accessKeyId: env.R2_ACCESS_KEY_ID!, secretAccessKey: env.R2_SECRET_ACCESS_KEY!, service: "s3", region: "auto", retries: 1 });
const at = (key: string) => `${env.R2_ENDPOINT || `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`}/${env.R2_BUCKET}/${key}`;

async function readJson<T>(key: string): Promise<T | null> {
  const signed = await aws().sign(at(key));
  const r = await fetch(signed.url, { headers: signed.headers, cache: "no-store", signal: AbortSignal.timeout(10000) });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`The backup store answered with status ${r.status}`);
  return (await r.json()) as T;
}
export const getStatus = async (): Promise<Status> => (await readJson<Status>("status/index.json")) ?? { runs: [], restores: [] };
export const getManifest = (folder: string) => readJson<Manifest>(`${folder}/manifest.json`);

/** Only keys this shape can ever be downloaded. */
export const isKey = (k: string) => /^(backups\/(daily|manual|safety|monthly)\/\d{8}T\d{6}Z\/[\w-]+(\.[\w-]+)+|files\/[0-9a-f]{64})$/.test(k);
/** A link straight to R2 that works for five minutes, so big files don't pass through the site. */
export async function downloadLink(key: string, name: string) {
  const u = new URL(at(key));
  u.searchParams.set("X-Amz-Expires", "300");
  u.searchParams.set("response-content-disposition", `attachment; filename="${name.replace(/[^\w. -]/g, "_")}"`);
  return (await aws().sign(u.href, { aws: { signQuery: true } })).url;
}

const github = (path: string, body?: object) => fetch(`${env.GITHUB_API_URL || "https://api.github.com"}/repos/${REPO}/actions/${path}`, {
  method: body ? "POST" : "GET", body: body && JSON.stringify(body), cache: "no-store", signal: AbortSignal.timeout(10000),
  headers: { authorization: `Bearer ${env.BACKUP_GITHUB_TOKEN}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", "user-agent": "midnature-website" },
});
/** GitHub only starts jobs whose files are on the main branch. */
const NOT_ON_MAIN = "GitHub doesn't have the backup job yet. Its files are on the launch branch, and GitHub only starts jobs that are on main.";
async function start(workflow: string, inputs: Record<string, string>): Promise<string | null> {
  try {
    const r = await github(`workflows/${workflow}/dispatches`, { ref: "main", inputs });
    if (r.ok) return null;
    console.error("GitHub refused to start", workflow, r.status, (await r.text()).slice(0, 300));
    if (r.status === 404 && (await github(`workflows/${workflow}`)).status === 404) return NOT_ON_MAIN;
    return r.status === 401 ? "GitHub no longer accepts BACKUP_GITHUB_TOKEN. It has probably expired: make a new one." : r.status === 403 || r.status === 404 ? "BACKUP_GITHUB_TOKEN isn't allowed to start this. It needs Actions: Read and write on the website's repository." : `GitHub couldn't start it (status ${r.status}). Try again in a few minutes.`;
  } catch (e) {
    console.error("GitHub not reached", e);
    return "GitHub couldn't be reached. Try again in a few minutes.";
  }
}
export const startBackup = (kind: "daily" | "manual", by: string) => start("backup.yml", { kind, by, if_due: String(kind === "daily") });
export const startRestore = (backup: string, target: Restore["target"], what: string, confirm: string) => start("restore.yml", { backup, target, what, confirm, by: "admin" });

export type Job = { name: string; status: string; conclusion: string | null; created_at: string; html_url: string };
export type GitHub = { job: Job | null; expires: string | null; problem: string | null };
/** The newest job at GitHub, to notice one that is queued, or that stopped before it could write its own status; and
    whether the key still works. The key itself is never shown or logged. */
export async function askGithub(): Promise<GitHub> {
  if (!canStart()) return { job: null, expires: null, problem: null };
  try {
    const [r, file] = await Promise.all([github("runs?per_page=10"), github("workflows/backup.yml")]);
    const until = Date.parse((r.headers.get("github-authentication-token-expiration") ?? "").replace(" UTC", "Z").replace(" ", "T"));
    const expires = Number.isNaN(until) ? null : new Date(until).toISOString();
    if (r.status === 401) return { job: null, expires, problem: "GitHub no longer accepts BACKUP_GITHUB_TOKEN. It has probably expired: make a new one." };
    if (!r.ok) return { job: null, expires, problem: "BACKUP_GITHUB_TOKEN can't see this repository's jobs. It needs Actions: Read and write on it." };
    const job = ((await r.json()) as { workflow_runs: Job[] }).workflow_runs.find((x) => /^(Backup|Restore)/.test(x.name)) ?? null;
    return { job, expires, problem: file.status === 404 ? NOT_ON_MAIN : null };
  } catch { return { job: null, expires: null, problem: null }; }
}

/** True when it said it was running but has gone quiet for longer than a job is allowed to take. */
export const stuck = (r: { status: string; started: string }) => r.status === "running" && Date.now() - new Date(r.started).getTime() > 65 * 60000;
export const lastGood = (s: Status) => s.runs.find((r) => r.status === "verified");
export const hoursSince = (iso: string) => (Date.now() - new Date(iso).getTime()) / 3600e3;
export const sizeOf = (n: number | undefined) => (n == null ? "" : n < 1024 ? `${n} bytes` : n < 1048576 ? `${Math.round(n / 1024)} KB` : n < 1e9 ? `${(n / 1048576).toFixed(1)} MB` : `${(n / 1e9).toFixed(2)} GB`);
