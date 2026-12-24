import "server-only";
import { connect as plain, type Socket } from "node:net";
import { connect as secure } from "node:tls";

/* A small, careful email sender for a mailbox such as Gmail, over one encrypted connection. It works on Cloudflare,
   where the usual libraries don't. The password is only ever sent to the mail server. */
export type Mail = { to: string; subject: string; text: string; html?: string; replyTo?: string | null };
type Server = { host: string; port: number; user: string; password: string; from: string; tls: boolean };

const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64");
const fold = (s: string) => s.replace(/.{76}/g, "$&\r\n");
const word = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`);
const oneLine = (s: string) => s.replace(/[\r\n]+/g, " ").trim();
/** Just the address, and nothing that could smuggle in a second one. */
const address = (s: string) => { const a = (/<([^<>]+)>\s*$/.exec(s)?.[1] ?? s).trim(); if (!/^[^\s<>,;:"]+@[^\s<>,;:"]+$/.test(a)) throw new Error("Not an email address"); return a; };

function message(m: Mail, from: string) {
  const name = /^(.*)<[^<>]+>\s*$/.exec(from)?.[1].trim().replace(/^"|"$/g, ""), sender = address(from), cut = `mn-${crypto.randomUUID()}`;
  const part = (type: string, body: string) => `Content-Type: ${type}; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${fold(b64(body))}\r\n`;
  return [
    `From: ${name ? `${word(oneLine(name))} ` : ""}<${sender}>`, `To: <${address(m.to)}>`, ...(m.replyTo ? [`Reply-To: <${address(m.replyTo)}>`] : []),
    `Subject: ${word(oneLine(m.subject))}`, `Date: ${new Date().toUTCString().replace("GMT", "+0000")}`, `Message-ID: <${crypto.randomUUID()}@${sender.split("@")[1]}>`, "MIME-Version: 1.0",
    ...(m.html ? [`Content-Type: multipart/alternative; boundary="${cut}"`, "", `--${cut}\r\n${part("text/plain", m.text)}--${cut}\r\n${part("text/html", m.html)}--${cut}--`] : [part("text/plain", m.text)]),
  ].join("\r\n");
}

/** Sends each message and says what happened to it. Null means the server accepted it. */
export async function smtpSend(s: Server, mails: Mail[]): Promise<(string | null)[]> {
  const results: (string | null)[] = mails.map(() => "Not sent");
  let socket: Socket | undefined, buffer = "", wake: (() => void) | null = null, dead: string | null = null;
  const end = (why: string) => { dead ??= why; wake?.(); };
  const reply = async () => {
    const until = Date.now() + 15000;
    for (;;) {
      const m = /^(?:\d{3}-[^\r\n]*\r?\n)*(\d{3})[ \r\n][^\n]*\n?/.exec(buffer);
      if (m && buffer.includes("\n", m[0].length - 1)) { buffer = buffer.slice(m[0].length); return Number(m[1]); }
      if (dead) throw new Error(dead);
      const left = until - Date.now();
      if (left <= 0) throw new Error("The mail server didn't answer in time");
      await new Promise<void>((r) => { const t = setTimeout(r, left); wake = () => { clearTimeout(t); r(); }; });
      wake = null;
    }
  };
  const say = async (line: string, want: number[], problem: string) => {
    socket!.write(`${line}\r\n`);
    const code = await reply();
    if (!want.includes(code)) throw new Error(`${problem} (${code})`);
  };
  try {
    socket = s.tls ? secure({ host: s.host, port: s.port, servername: s.host }) : plain({ host: s.host, port: s.port });
    socket.on("data", (d: Buffer) => { buffer += d.toString("latin1"); wake?.(); });
    socket.on("error", () => end("The mail server couldn't be reached"));
    socket.on("close", () => end("The mail server closed the connection"));
    if ((await reply()) !== 220) throw new Error("The mail server isn't taking messages");
    await say("EHLO midnature", [250], "The mail server refused the connection");
    await say(`AUTH PLAIN ${Buffer.from(`\0${s.user}\0${s.password}`).toString("base64")}`, [235], "The mailbox refused the sign-in. Check SMTP_USER and SMTP_PASSWORD");
    for (let i = 0; i < mails.length; i++) {
      try {
        const body = message(mails[i], s.from);
        await say(`MAIL FROM:<${address(s.from)}>`, [250], "The sender was refused");
        await say(`RCPT TO:<${address(mails[i].to)}>`, [250, 251], "The address was refused");
        await say("DATA", [354], "The message was refused");
        await say(`${body}\r\n.`, [250], "The message was refused");
        results[i] = null;
      } catch (e) {
        results[i] = (e as Error).message;
        if (dead) break;
        await say("RSET", [250], "The mail server stopped");
      }
    }
    socket.write("QUIT\r\n");
  } catch (e) {
    const why = (e as Error).message;
    for (let i = 0; i < results.length; i++) if (results[i] === "Not sent") results[i] = why;
  } finally { socket?.destroy(); }
  return results;
}
