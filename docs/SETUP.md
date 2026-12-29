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

Sign-up and password emails go out through the shop's own email service once step 6 is done. Until then Supabase's built-in sender is used. It is for testing and only sends a few an hour.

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
| `RESEND_FROM_EMAIL`, `RESEND_WEBHOOK_SECRET` | Step 6 |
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

**The 10 ms limit is the one to watch.** Public shop pages are kept by Cloudflare for up to a day and cleared the moment something on them changes: a save in the admin, an order or a payment. Every 10 minutes the site also looks for offers that began or ended and for changes made directly in the database, and clears the pages then. So most visits need very little. Account, cart, checkout, chat and admin pages are never kept. Admin, account and checkout pages are drawn for each person and may need more than 10 ms. Look at **Workers & Pages > midnature-website > Metrics** for "Exceeded CPU limit". If you see it, Cloudflare's Workers Paid plan (from $5 a month) removes the problem with no change to the site. Nothing turns it on without you.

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

All three values go in Cloudflare > Workers & Pages > `midnature-website` > **Settings > Variables and Secrets**, type **Secret**. Never in the code, in chat or in an email. Test keys belong in **Previews Base** only; **Production** gets live keys only.

| Secret | Where it comes from |
| --- | --- |
| `RAZORPAY_KEY_ID` | Razorpay > Account & Settings > API Keys (`rzp_test_…` or `rzp_live_…`) |
| `RAZORPAY_KEY_SECRET` | Shown once, beside the key |
| `RAZORPAY_WEBHOOK_SECRET` | A long password you make up, typed the same in Razorpay's webhook and here |

1. **Webhooks > Add**: URL `https://your-domain/api/razorpay/webhook`, your webhook secret, and these events: `payment.authorized`, `payment.captured`, `order.paid`, `refund.processed`, `refund.failed`. Test mode and Live mode each need their own webhook.
2. Set payments to **capture automatically**.
3. Admin > Settings shows **TEST MODE** or **LIVE**. Orders paid with test keys are marked as tests, say so to the customer, and can't be shipped.
4. After adding live keys, make one small real order and refund it from the admin. Refunds come out of your Razorpay balance, and Razorpay keeps its fee from each payment, so a full refund is refused while the balance is lower than the order's total.

An order becomes paid only after the server has checked Razorpay's signature and asked Razorpay about that payment. The browser saying "paid" is never enough, and the same payment can't count twice.

Without keys, checkout offers only cash on delivery (if you've turned it on, and only to members).

## 6. Connect email

Sign-up links, password resets, order, payment, shipping, delivery, cancellation and refund emails, Notify Me and chat replies all go out from **info@midnature.com** through Resend. Until a key is there, nothing is sent and Supabase sends its own sign-up and reset emails.

1. Make a [Resend](https://resend.com) account > **Domains > Add domain** > `midnature.com`, region **Tokyo (ap-northeast-1)**.
2. Resend shows the records to add. Copy them exactly; the long key is made for your account and nobody else can know it. Add them where the domain's DNS is managed (now GoDaddy > midnature.com > DNS). They look like this:

| Type | Name | Value | Priority |
| --- | --- | --- | --- |
| TXT | `resend._domainkey` | `p=…` (the long key Resend shows) | |
| MX | `send` | `feedback-smtp.ap-northeast-1.amazonses.com` | 10 |
| TXT | `send` | `v=spf1 include:amazonses.com ~all` | |
| TXT | `_dmarc` | `v=DMARC1; p=none;` (only if there is none yet) | |

   Newer Resend accounts may show CNAME records instead. Whatever Resend shows is right.

   **Leave the existing records alone**: the MX records at `@` (`smtp.secureserver.net`, `mailstore1.secureserver.net`) and the TXT `v=spf1 include:secureserver.net -all` are what bring mail to your inbox.
3. Press **Verify** in Resend and wait for **Verified**.
4. Resend > **API Keys** > make one with **Sending access**. Add it in Cloudflare as the Secret `RESEND_API_KEY`. `RESEND_FROM_EMAIL` (or the older name `EMAIL_FROM`) says who emails are from: `MIDNATURE <info@midnature.com>`, also when it is empty.
5. Admin > Settings > Email > **Send a test to me**. The list there shows each message and, if one was refused, why. **Send me a sample of each order email** sends nine marked samples about an order that doesn't exist.
6. Optional, so the admin shows whether emails arrived: Resend > **Webhooks > Add**, `https://midnature.com/api/resend/webhook`, events `email.delivered`, `email.delivery_delayed`, `email.bounced`, `email.complained`, `email.failed`. Add its signing secret in Cloudflare as the Secret `RESEND_WEBHOOK_SECRET`.

**What goes out by itself.** After Razorpay confirms a payment: order confirmation and payment receipt to the customer, and a new-order notice to info@midnature.com. Then preparing, packed, on its way, out for delivery, delivered, returned, cancelled and refunded. An order that isn't paid gets no email. Each goes out once, however often its event is repeated, and one that fails is tried again by the nightly job for three days. That is 3 emails for each new order and up to 5 more until it is delivered; Resend's free plan allows 100 a day.

`info@midnature.com` must also be a real mailbox, because customers reply to it.

A Gmail mailbox also works (`SMTP_USER`, and `SMTP_PASSWORD` with a Google app password). It is used only while there is no Resend key.

## 6b. Connect Shiprocket

1. Shiprocket: finish KYC, add a **pickup address**, and put money in the wallet.
2. **Settings > Additional Settings > API Users > Add**: use an email address that isn't your Shiprocket login.
3. In Cloudflare, Production, as **Secret**: `SHIPROCKET_EMAIL` and `SHIPROCKET_PASSWORD` (the API user's). With more than one pickup address, also `SHIPROCKET_PICKUP_LOCATION`, the address's nickname.
4. For automatic updates: make up a password of 16 letters or more, add it as `SHIPROCKET_WEBHOOK_TOKEN`, and in Shiprocket > Settings > API > **Webhooks** enter `https://your-domain/api/courier/updates` with the same password as the token.

There is no test mode: a booking is real and is charged. Don't add these to Previews. Nothing is booked until an admin presses **Ship with Shiprocket** on an order.

## 6c. Connect midnature.com

The Worker can only answer on a domain whose DNS is at Cloudflare. Moving it is free and doesn't move the registration away from GoDaddy.

1. Cloudflare > **Add a domain** > `midnature.com` > **Free**. It copies the records it finds.
2. **Check before going on** that both MX records, the SPF record and the Resend records are in the list. Email stops if they're missing. The two A records (`15.197.148.33`, `3.33.130.190`) are GoDaddy's parking page.
3. GoDaddy > midnature.com > **Nameservers > Change**: enter the two Cloudflare gives you.
4. When Cloudflare says **Active**: the Worker > **Settings > Domains & Routes > Add > Custom domain**: `midnature.com`, and again for `www.midnature.com`.
5. `SITE_URL` in `wrangler.jsonc` is `https://midnature.com`: the shop's one home. www.midnature.com, midnature.in and www.midnature.in lead to the same page there. In Supabase, put the same address in Authentication > URL Configuration.
6. Update the addresses in Razorpay's and Shiprocket's webhooks.

All four domains were connected on 27 December 2026. `https://midnature-website.midnatureadmin.workers.dev` still works for checks, and is kept out of search engines.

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

Ordering has two locks, and both must be open:

1. **Cloudflare**: `ORDERING_ENABLED` in `wrangler.jsonc`. It is `true` for the live site and `false` for previews.
2. **Database**: in Supabase, SQL Editor, run `update private.ordering set is_open = true, changed_at = now();`.
   No key, no sign-in and no admin page can do this. **To shut the shop at once**, run the same with `false`.

Open locks don't take money by themselves. What customers can do depends on the Razorpay keys:

| Keys in Production | Customers | You, signed in as an admin |
| --- | --- | --- |
| None | Told that payment isn't switched on yet | The same |
| Test (`rzp_test_…`) | The same as with none | Can make a test payment, marked TEST MODE |
| Live (`rzp_live_…`) | Can order and pay | Can order and pay |

**To test before going live:** add the test keys and the test webhook secret, sign in as the admin, buy a jar that is in
stock, check the order in Admin > Orders, then cancel it so the jar comes back. Then replace all three with the live ones.

`https://midnature.com/api/status` shows what is switched on, without showing any key.

Cash on
delivery needs its switch in Admin > Settings, and is offered only to active Harvest Club members with a confirmed email.
