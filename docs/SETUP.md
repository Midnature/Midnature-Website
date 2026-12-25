# Setting up MIDNATURE

Allow about an hour. Do the steps in order: the site shows an error until its database exists.

## 1. Create the database

> **Already done** on the live project ("Midnature Website Project") on 24 December 2026: all six files, the collections and the optional catalogue. Skip to step 2. The steps below are only for a **new** project, such as the staging one used to test restores. Don't use `supabase db push` on the live project: its history records the same changes under different numbers.

In your Supabase project, open **SQL Editor**, and run each file from `supabase/migrations` **in this order**. Paste one, press Run, wait for "Success", then do the next.

1. `20261224000100_core.sql`
2. `20261224000200_logic.sql`
3. `20261224000250_club_and_content.sql`
4. `20261224000270_support_chat.sql`
5. `20261224000300_reports.sql`
6. `20261224000400_security.sql` (don't skip this one: it locks everything down)

Then run `supabase/seed.sql` for the collections.

**Optional:** `supabase/reference-catalogue.sql` adds the honeys, combos, coming-soon items and recipes from your design. They arrive with **no stock**, so people can see them but not buy until you've checked each price.

For a new project you can use the Supabase command line instead: `npx supabase link`, then `npx supabase db push`.

## 2. Set up sign-in

**Authentication > URL Configuration**

- Site URL: your address, for example `https://midnature.in`
- Redirect URLs: add `https://midnature.in/**` and `http://localhost:3000/**`

**Authentication > Emails > SMTP Settings:** connect an email service (Resend, Zoho, Amazon SES and similar all work). Supabase's built-in sender is for testing and only sends a few emails an hour, so real customers would miss their confirmation and password emails.

**Authentication > Sign In / Providers > Email:** keep "Confirm email" on.

## 3. Make yourself the admin

1. Create an account on the site (`/signup`) and confirm it.
2. In the SQL Editor, run this with your own email:

```sql
insert into public.admin_users (user_id)
select id from auth.users where email = 'you@example.com';
```

3. Open `/admin`.

To remove an admin: `delete from public.admin_users where user_id = (select id from auth.users where email = '...');`

## 4. Put it on Cloudflare

The site runs on **Cloudflare Workers**. The repository already holds the settings (`wrangler.jsonc`), so there is little to type.

**Don't use "Create application > GitHub".** That route publishes `main` as soon as you save. Make an empty Worker first instead:

1. [Cloudflare dashboard](https://dash.cloudflare.com) > **Workers & Pages** > **Create application** > **Start with Hello World!** > **Get started**. Name it exactly `midnature-website` and press **Deploy**. This only puts up a "Hello World" page, not the shop.
2. In the Worker: **Settings > Variables and secrets**, switch to **Previews Base**, and add `SUPABASE_SECRET_KEY` with the type **Secret** (Supabase > Project Settings > API Keys: the **secret** key). Do this before the first preview is built: later changes only reach new previews.
3. **Settings > Builds > Connect**, choose `Midnature/Midnature-Website`, and use:

| Setting | Value |
| --- | --- |
| Git branch (production) | `main` |
| Build command | `npx opennextjs-cloudflare build` |
| Deploy command | `npx opennextjs-cloudflare deploy` |
| Enable Preview Builds | On |
| Preview command | `npx wrangler preview` |

Connecting builds nothing. After that, a push to `launch` (or any other branch) makes a test address, and **a push to `main` publishes the shop**.

The Supabase address and publishable key are public by design and are already in `.env.production`, so you don't have to add them. If you want to set them in Cloudflare too, they belong in **Settings > Build > Build variables and secrets**, named `NEXT_PUBLIC_SUPABASE_URL` (just `https://your-project.supabase.co`, with nothing after `.co`) and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.

**Before launch**, add the live site's own values under **Settings > Variables and secrets > Production**. Choose the type **Secret** for all except the last two:

| Name | Where to find it |
| --- | --- |
| `SUPABASE_SECRET_KEY` | As above. Needed |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Step 5 |
| `SMTP_USER` and `SMTP_PASSWORD`, or `RESEND_API_KEY` | Step 6 |
| `EMAIL_FROM` | Step 6 |
| `SITE_URL` | Only once you have a domain: your address, no slash at the end |

**The live site has no address until you add your domain** (`workers_dev` is `false` in `wrangler.jsonc`), so nothing goes public by accident.

**Test addresses** end in `workers.dev`. They are kept out of search engines, but anyone with the link can open them, and they use the real database.

**Your domain:** add the domain to Cloudflare (it shows you which nameservers to set where you bought it). Then the Worker > **Settings > Domains & Routes > Add > Custom domain**. Cloudflare makes the DNS record and the SSL certificate. Check existing DNS records, email ones above all, before you switch nameservers. Then set `SITE_URL`, and update the address in step 2 and in Razorpay.

**In your domain's settings on Cloudflare:** SSL/TLS mode **Full (strict)**, **Always Use HTTPS** on, and **Bot Fight Mode** only after a test payment: it can block Razorpay's webhook.

A clock inside the Worker runs a job at 1 am India time. It frees unpaid orders, places Harvest Club deliveries that are due, and saves last month's report. Nobody can start it from the internet.

### What is free, and where it stops

Checked in December 2026. These limits can change.

| Service | Free allowance | When it runs out |
| --- | --- | --- |
| Cloudflare Workers | 100,000 page and data requests a day; pictures and scripts don't count | Visitors see an error until midnight UTC (5:30 am) |
| Cloudflare Workers | **10 ms of processing per request** | That page shows "Error 1102" |
| Cloudflare builds | 3,000 minutes a month | No new deployments until next month |
| Supabase | 500 MB database, 1 GB files, 5 GB downloads, 50,000 sign-ins a month. **Pauses after a week without use. No backups** | Paused or read-only |
| Resend | 100 emails a day, 3,000 a month | Emails stop |
| Razorpay | No monthly fee; takes a share of each online payment | |
| Chat assistant | No limit of its own: it is part of the site | |

**The 10 ms limit is the one to watch.** Public shop pages are kept by Cloudflare for five minutes (and cleared when you save a change in the admin), so most visits need very little. Account, cart, checkout, chat and admin pages are never kept. Admin, account and checkout pages are drawn for each person and may need more than 10 ms. Look at **Workers & Pages > midnature-website > Metrics** for "Exceeded CPU limit". If you see it, Cloudflare's Workers Paid plan (from $5 a month) removes the problem with no change to the site. Nothing turns it on without you.

### Moving to Workers Paid

Checked on Cloudflare's own pages on 25 December 2026; look again on the day.

| | |
| --- | --- |
| Fixed cost | US$5 a month for the account, every month until you cancel. Tax and your bank's conversion charge may come on top |
| Included each month | 10 million requests and 30 million milliseconds of processing |
| Beyond that | US$0.30 for each further million requests, US$0.02 for each further million milliseconds |
| Processing for one request | Up to 30 seconds, instead of the Free plan's 10 milliseconds. This is the reason to move |
| An example, not a promise | 100,000 page views a month, if each makes 10 requests to the Worker at 50 ms, is 1 million requests and 50 million ms: US$5 + 20 x US$0.02 = about **US$5.40** |

**The US$5 is not a ceiling.** Heavy traffic or an attack adds usage charges. Cloudflare has a **spending limit** for this: Billing > Spend limits > Workers. It counts only the usage above what's included, not the US$5. When it is reached Cloudflare stops *all* your Workers, so the shop goes offline until the next period or until you raise it. It isn't exact, because counting takes a while. A good start: an email alert at US$3 and a limit of US$10.

To buy it, when everything else is ready:

1. Cloudflare > **Workers & Pages > Plans** > **Workers Paid**. Read the last screen: it should say US$5 a month and nothing else.
2. Don't add Workers for Platforms, Images, Argo, Load Balancing, R2 plans, Pro or any other extra. This shop needs none of them. Turning on R2 for backups is separate and free up to 10 GB.
3. Confirm the payment yourself. Then set the alert and limit above.
4. No code changes: the longer processing time applies by itself.

To go back: the same page > cancel. The shop then has the Free plan's limits again.

## 5. Connect Razorpay

1. In Razorpay, stay in **Test mode** and make API keys. Add both to Cloudflare as secrets.
2. **Webhooks > Add**: URL `https://your-domain/api/razorpay/webhook`, a secret you make up (the same as `RAZORPAY_WEBHOOK_SECRET`), and these events: `payment.authorized`, `payment.captured`, `order.paid`, `refund.processed`, `refund.failed`.
3. Set payments to **capture automatically** in Razorpay's settings.
4. Place a test order, then refund it from the admin.
5. When that works, switch to **Live mode**, make live keys and a live webhook, and replace all three values.

Without keys, checkout offers only cash on delivery (if you've turned it on).

## 6. Connect email

Order confirmations with the invoice link, Notify Me messages, chat order codes and replies all go through one sender. Use **one** of these. Admin > Settings > Email shows which is on, has a **Send a test to me** button, and lists what was sent and what wasn't.

**Your Gmail address (free, about 500 a day, set up in five minutes)**

1. Sign in to the Google account that should be the sender, and turn on 2-Step Verification: Google Account > Security.
2. Open **App passwords** (search for it in Google Account), name it "MIDNATURE website" and copy the 16 letters. This isn't your normal password and only sends mail. You can delete it any time.
3. Cloudflare > the Worker > **Settings > Variables and Secrets**. Add both as **Secret**: `SMTP_USER` (the full Gmail address) and `SMTP_PASSWORD` (the 16 letters). For the preview, add them to the preview's variables too.
4. Admin > Settings > Email > **Send a test to me**.

**Resend, once you have your own domain** (messages then come from your brand's address): resend.com > add the domain and its DNS records > API key. Add `RESEND_API_KEY`, and `EMAIL_FROM` such as `MIDNATURE <care@midnature.in>`. If both are present, Gmail is used, so remove the two SMTP ones.

Then in Admin > Settings, set the support email. Requests from the chat are sent there.

The sign-in emails in step 2 are sent by Supabase and need the same details typed there: host `smtp.gmail.com`, port `465`, the Gmail address and the app password. Without email, the chat can't send order codes, so it points people to Track an order.

## 7. Fill in the admin

- **Settings and GST:** business name and address, FSSAI number, delivery fee, free delivery amount, cash on delivery, contact details. Leave GST off unless you're registered.
- **Products:** check every price, replace the pictures with your own photos, add the other sizes.
- **Inventory > Stock arrived:** add stock **with its cost**. Profit can't be right without costs.
- **Chat support > Assistant and FAQs:** your business facts, opening hours, and answers to common questions.
- **Announcements, Coupons, Lab reports, Harvest Club:** as you need them.

## 8. Turn on backups

Follow [BACKUPS.md](BACKUPS.md). Supabase's free plan keeps no backups of its own, so do this before the first real order.

## Before you open

- [ ] Every claim on the site is true and you can show it: "raw", "unheated", "lab tested", "no added sugar", the places of origin, "A2", and the flower seed in each jar. Food claims in India are regulated by FSSAI.
- [ ] The label shown on the product pictures matches your real jars.
- [ ] A lawyer has read the privacy, terms and shipping pages. They're sensible drafts, not legal advice.
- [ ] Your accountant has confirmed GST rates, HSN codes and an example invoice.
- [ ] Backup & Recovery shows a **Verified** backup, and a practice restore has passed.
- [ ] One real order, payment and refund has gone all the way through.

## Opening the shop for orders

Ordering is locked in two places, and both start shut. While either is shut, customers can go through checkout as far as
the review screen, and every attempt to place an order is refused, including one sent straight to the server.

1. **Cloudflare**: the Worker needs `ORDERING_ENABLED` set to `true` (a plain variable, under Production only). Leave it out
   of Previews, so test addresses stay locked after the shop opens.
2. **Database**: in Supabase, SQL Editor, run `update private.ordering set is_open = true, changed_at = now();`.
   No key, no sign-in and no admin page can do this. To shut the shop at once, run the same with `false`.

Do this only at launch, after payments, email, stock and backups are ready. Razorpay also needs its own keys. Cash on
delivery needs its switch in Admin > Settings, and is offered only to active Harvest Club members with a confirmed email.
