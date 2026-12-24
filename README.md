# MIDNATURE

The MIDNATURE shop and business admin: storefront, accounts, cart, checkout, orders, billing with optional GST, stock, expenses, profit, reports, printing, and a free, rule-based shopping assistant with a support desk.

Built with Next.js (App Router), TypeScript, Tailwind CSS, Framer Motion, Lucide, Supabase, and Razorpay. Runs on Cloudflare Workers through OpenNext.

- **Going live?** Follow [docs/SETUP.md](docs/SETUP.md).
- **Backups and recovery?** See [docs/BACKUPS.md](docs/BACKUPS.md).
- **Running the shop?** Read [docs/ADMIN-GUIDE.md](docs/ADMIN-GUIDE.md).

## Run it on your computer

Needs Node.js 22 or newer, and a Supabase project that has been set up (steps 1 to 3 of the setup guide).

```bash
npm install
cp .env.example .env.local   # then fill it in
npm run dev                  # http://localhost:3000
```

Other commands: `npm run preview` (runs it as Cloudflare does; do this before a big change goes live), `npm run lint`, `npm run typecheck`.

## Where things are

| Path | What |
| --- | --- |
| `src/app/(store)` | Customer pages |
| `src/app/admin` | Admin pages, and `actions.ts` with every admin change |
| `src/app/api` | Cart pricing, checkout, Razorpay, nightly job |
| `src/components` | Shared pieces; `components/admin` is admin only |
| `worker/index.ts` | The front door on Cloudflare: the kept public pages, the chat's "anything new?" check, sign-in renewal, nightly job |
| `src/lib/support` | The assistant: understanding words (`language.ts`), its rules (`brain.ts`), order codes, opening hours |
| `tools/backup`, `.github/workflows` | Daily backups to R2, checks and restore |
| `src/lib/pdf`, `src/lib/reports` | Invoices, labels and reports, drawn in the browser |
| `src/app/globals.css` | Every colour, font and shared style |
| `supabase/migrations` | Database tables, rules and permissions |
| `supabase/tests/logic.sql` | Tests for money, tax, stock and access rules |

## How it stays correct

- **The database decides prices, stock, tax and document numbers**, inside transactions. Pages only ask.
- Money is stored as whole paise.
- Stock changes only through functions that write a history line. Unpaid checkouts hold stock for 30 minutes.
- An issued invoice is a frozen copy. A database trigger blocks edits and deletion, so changing GST or prices never alters the past.
- A payment counts only after its signature is checked **and** Razorpay confirms the money was captured.
- The assistant can only read. Order details need a sign-in or a one-time code, and the code goes in a form, never in the chat. No message is sent to an AI service.
- Admin access is a row in `admin_users`, checked on the server for every page, action and download, then again by row level security.

## Testing the database rules

Against a **local** database only (`npx supabase start` gives you one):

```bash
psql "$LOCAL_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/logic.sql
```

It runs in a transaction and rolls everything back.
