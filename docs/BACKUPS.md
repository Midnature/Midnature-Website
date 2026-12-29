# Backup & Recovery

**If something is wrong right now, go to [Recovery](#recovery).**

## How it works

| | |
| --- | --- |
| What | Every record (customers, orders, stock, coupons, invoices, expenses, payments, settings), customer sign-ins, and every photo, video and lab report in Supabase Storage |
| When | Daily at about 1 am India time, whenever you press **Back up now**, and before any restore of the live shop |
| Where | A private Cloudflare R2 bucket, separate from Supabase |
| Kept | Daily 30 days, by hand and before a restore 90 days, the first good one of each month 2 years. The three newest good ones are never removed |
| Who does the work | GitHub Actions. Cloudflare's free plan allows 10 ms of processing per request, which can't copy a database |

A backup is called **Verified** only after it has been downloaded again from R2, restored into a scratch database, and compared with the shop: every table's contents, the customer accounts, and every link between records. If anything differs, it is marked **Failed**, the dashboard warns you, and GitHub emails you. New photos and videos are read back every time; all of them every Sunday, in the first backup of a month, and in every backup by hand.

Files that haven't changed are stored once, however many backups use them.

### Who holds which key

| Place | Can do |
| --- | --- |
| Website (Cloudflare) | **Read** backups, and ask GitHub to start a job. It can't change or delete a backup, so a break-in there can't destroy them |
| GitHub Actions | Read the shop, write backups, restore |
| Browser | Nothing. Downloads use a private link that works for five minutes, and are written in the activity log |

### What it costs

Checked in December 2026; limits can change.

- **R2:** 10 GB stored, 1 million writes and 10 million reads a month are free, and downloads are free. Cloudflare asks for a payment method to switch R2 on. Beyond 10 GB, storage costs about $0.015 to $0.0185 per GB a month. The backup job refuses to pass **9 GB**, so storage can't cause a surprise bill. To allow more, set the GitHub variable `BACKUP_MAX_GB`.
- **GitHub Actions:** free without limit for a public repository; 2,000 minutes a month for a private one. A backup takes a few minutes.
- **Supabase:** a backup counts towards the free 5 GB of monthly downloads. Only new photos and videos are downloaded.

### Why it wasn't working (found 25 December 2026)

1. **GitHub couldn't see the job.** GitHub starts jobs by button or by clock only when their files are on the `main` branch. They are on `launch`, so GitHub listed none and none had ever run.
2. **The website had no key to ask with** (`BACKUP_GITHUB_TOKEN`).
3. **There was nowhere to save to:** no R2 bucket and no keys for it.
4. **The job had no access to the shop:** no secrets in GitHub.

The code itself works. `tools/backup/selftest.mjs` runs the real backup and restore through a whole disaster with invented records, and GitHub repeats it for every change on `launch` (Actions > Checks). So backups start once `main` has these files and the steps below are done.

### The GitHub token

- **Why:** a website on Cloudflare can't run the programs that copy a database, so it asks GitHub to. The token is only for asking.
- **Least it needs:** a *fine-grained* token, *only* this repository, *Actions: Read and write*. No access to code, no account permissions. A "classic" token would give far too much.
- **If it ends or leaks:** nothing is lost. Delete it at GitHub and make another. Backups go on by the spare clock. The page shows how many days it has left.
- It is stored only as a Cloudflare secret, and never appears in a page, a log or the code.

### Code and data are two different backups

The website's code is safe in GitHub, with every past version. Its database, photos and videos are what this page backs up. You need both.

## Set it up (about 20 minutes)

Do this after the database exists (SETUP.md, step 1). Type keys only into the boxes named here, never into chat, email or a file.

**1. The bucket.** Cloudflare > **Storage & databases > R2**. Switch R2 on, then **Create bucket**: name `midnature-backups`, location Asia-Pacific. Leave public access **off**.

**2. Two keys for it.** R2 > **Manage** next to API Tokens > **Create Account API token**, twice. Both times choose *Apply to specific buckets only* and `midnature-backups`:
- `midnature-website`: permission **Object Read only**
- `midnature-backup-job`: permission **Object Read & Write**

**3. The secrets for the job.** GitHub > the repository > **Settings > Secrets and variables > Actions > New repository secret**:

| Name | Value |
| --- | --- |
| `SUPABASE_DB_URL` | Supabase > **Connect** > **Session pooler**, with your database password in place of `[YOUR-PASSWORD]`. The direct address doesn't work from GitHub |
| `SUPABASE_URL` | `https://euiioprcxqyfhrlfvxtc.supabase.co` |
| `SUPABASE_SECRET_KEY` | The same secret key the website uses |
| `R2_ACCOUNT_ID` | Shown on the R2 page |
| `R2_BUCKET` | `midnature-backups` |
| `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | From `midnature-backup-job` (Read & Write) |

If the database password has characters such as `@ : / #`, write them as `%40 %3A %2F %23`, or set a new password of letters and numbers only.

**4. A key that lets the admin button start a job.** GitHub > your photo > **Settings > Developer settings > Fine-grained tokens > Generate**. Only this repository; permission **Actions: Read and write**; the longest life offered. Note the date it ends: after that the button and the 1 am start stop, and a spare clock at GitHub makes the daily backup at about 3:15 am instead.

**5. The website's own secrets.** Cloudflare > the Worker > **Settings > Variables and Secrets**: `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY` from `midnature-website` (**Read only**), and `BACKUP_GITHUB_TOKEN` from step 4.

**6. Try it.** Admin > **Backup & Recovery > Back up now**. Wait for **Verified**, then press **Practise a restore**.

**7. Staging (a real rehearsal).** Make a second, free Supabase project, for example "MIDNATURE staging". Supabase allows two free projects that are running. Add its details as GitHub secrets `STAGING_SUPABASE_DB_URL`, `STAGING_SUPABASE_URL` and `STAGING_SUPABASE_SECRET_KEY`. Then choose **Staging project** under Restore. It may be empty: the tables are built first. The tool refuses if these details point at the live project. Staging then holds real customer data, so protect it the same way, and pause or delete it afterwards.

## Recovery

First decide what is broken.

| What happened | Do this |
| --- | --- |
| One product, coupon or setting was changed by mistake | Look it up under **Activity log** and change it back. Don't restore the whole shop |
| A photo or video is gone | Restore, **Photos and videos only**, to **The live shop**. It puts back what is missing or different and deletes nothing |
| Records are wrong or deleted | Section A |
| The Supabase project is gone or won't open | Section B |
| The website is down but the data is fine | Cloudflare > the Worker > **Deployments** > roll back, but never to a version older than "Later clocks can't start the nightly job" (30 December 2026). Then save anything once in the admin (for example **Settings > Save shop settings**), so no page kept by that older version is shown. No restore needed |

After **any** restore of records, save something once in the admin too. A restore doesn't pass through the change log, so the kept shop pages can't notice it by themselves.

### A. Put the live shop back to an earlier moment

1. Pick the newest backup from **before** the problem.
2. Press **Practise a restore** with it. Go on only when it says Verified.
3. Write down orders and payments made after that backup (Admin > Orders, and Razorpay's dashboard). **They won't be in the restored shop** and you will need to add or refund them by hand.
4. Choose the backup, **The live shop**, type `RESTORE` and its id, and press the button.
5. What then happens: the shop as it is now is saved first. The records are replaced in one step inside the database, compared with the backup, and kept only if everything matches. If not, it is undone completely.
6. Sign in again (everyone is signed out). Check a few orders, stock figures and the newest invoice.

To undo it, restore the backup named in "The shop before it was saved as".

**If the admin won't open:** GitHub > **Actions > Restore > Run workflow**, with the same choices. Backup ids are the folder names in R2 under `backups/`.

**If it stops because the present state can't be saved at all:** run it from GitHub with *Emergency only: don't save the present state first*.

### B. Start again in a new Supabase project

1. Make a new project (Mumbai region). Don't create any tables.
2. In GitHub's secrets, change `SUPABASE_DB_URL`, `SUPABASE_URL` and `SUPABASE_SECRET_KEY` to the new project's.
3. GitHub > **Actions > Restore > Run workflow**: the backup id, `production`, `everything`, and the confirmation. It builds the tables and rules, restores records and customer sign-ins, uploads photos and videos, and points picture addresses at the new project.
4. Change the address and publishable key in `.env.production`, and `SUPABASE_SECRET_KEY` in Cloudflare. Push to `main`.
5. In the new project, set up what a backup can't hold: **Authentication** addresses and email (SETUP.md, step 2).
6. Customers keep their passwords. They only need to sign in again.

### Without GitHub or this website

Everything needed is in R2: `database.dump` opens with `pg_restore` from Postgres 17, `migrations.tar.gz` builds the tables, `auth.sql` holds customer accounts, and `manifest.json` lists each photo with its name under `files/`. `spreadsheets.zip` opens in Excel. Any developer who knows Postgres can use them.

## Good habits

- Every month: look at this page. Is the last backup from today or yesterday?
- Every three months: practise a restore, and once a year restore to staging.
- After changing a database password or key: change it in GitHub too, and press **Back up now**.

## Honest limits

- You can lose up to a day of orders. Razorpay keeps its own record of payments.
- Not included: passwords and keys, Supabase's own settings, emails already sent, and the website's code (that is in GitHub).
- Backups are encrypted by Cloudflare while stored, but anyone with a key or a downloaded file can read customer details. Treat both like cash.
