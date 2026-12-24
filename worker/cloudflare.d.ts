declare module "cloudflare:workers" {
  export abstract class WorkerEntrypoint<Env = unknown> {
    protected env: Env;
    protected ctx: { waitUntil(p: Promise<unknown>): void };
    constructor(ctx: unknown, env: Env);
  }
}
