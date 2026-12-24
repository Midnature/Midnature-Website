# Setting up MIDNATURE

Allow about an hour. Do the steps in order.

## 1. Create the database

In your Supabase project, open **SQL Editor**, and run each file from `supabase/migrations` **in this order**. Paste one, press Run, wait for "Success", then do the next.

1. `20261224000100_core.sql`
2. `20261224000200_logic.sql`
3. `20261224000250_club_and_content.sql`
4. `20261224000270_support_chat.sql`
5. `20261224000300_reports.sql`
6. `20261224000400_security.sql` (don't skip this one: it locks everything down)

Then run `supabase/seed.sql` for the collections.

**Optional:** `supabase/reference-catalogue.sql` adds the honeys, combos, coming-soon items and recipes from your design. They arrive with **no stock**, so people can see them but not buy until you've checked each price.

If you use the Supabase command line instead: `npx supabase link`, then `npx supabase db push`.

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

## 4. Put it on Vercel

1. Vercel > **Add New Project** > import `Midnature/Midnature-Website`. It detects Next.js by itself.
2. Before deploying, add these under **Environment Variables**:

| Name | Where to find it |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase > Project Settings > API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Same place: the publishable key |
| `SUPABASE_SECRET_KEY` | Same place: the **secret** key. Never share it or put `NEXT_PUBLIC_` in front |
| `NEXT_PUBLIC_SITE_URL` | Your address, no slash at the end |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Step 5 |
| `RAZORPAY_WEBHOOK_SECRET` | Step 5 |
| `CRON_SECRET` | Any long random text you make up |
| `ANTHROPIC_API_KEY` | Step 6 |
| `RESEND_API_KEY`, `EMAIL_FROM` | Step 6 |

3. Deploy, then add your domain under **Settings > Domains**.

The database must be ready (step 1) first, because the build reads your products. Changing a variable later needs a new deployment.

`vercel.json` runs a job at about 1 am India time. It frees unpaid orders, places Harvest Club deliveries that are due, and saves last month's report.

Vercel's free Hobby plan is for personal, non-commercial use, so check their current terms: a shop normally needs Pro.

## 5. Connect Razorpay

1. In Razorpay, stay in **Test mode** and make API keys. Add both to Vercel.
2. **Webhooks > Add**: URL `https://your-domain/api/razorpay/webhook`, a secret you make up (the same as `RAZORPAY_WEBHOOK_SECRET`), and these events: `payment.authorized`, `payment.captured`, `order.paid`, `refund.processed`, `refund.failed`.
3. Set payments to **capture automatically** in Razorpay's settings.
4. Place a test order, then refund it from the admin.
5. When that works, switch to **Live mode**, make live keys and a live webhook, and replace all three values.

Without keys, checkout offers only cash on delivery (if you've turned it on).

## 6. Connect the AI assistant and email

**AI (Claude, by Anthropic):**

1. At [platform.claude.com](https://platform.claude.com), make an account, add billing and create an API key. Put it in Vercel as `ANTHROPIC_API_KEY`.
2. Set a monthly spending limit there too. The admin has its own daily limit on replies.
3. The assistant uses Claude Haiku 5.5. To use another Claude model, set `AI_MODEL`.

**Email (Resend),** for order codes, new-request alerts and replies:

1. At [resend.com](https://resend.com), verify your domain and create an API key.
2. Add `RESEND_API_KEY`, and `EMAIL_FROM` such as `MIDNATURE <care@midnature.in>`.
3. In Admin > Settings, set the support email. New requests are sent there.

You can use the same Resend account for the sign-in emails in step 2.

Without the AI key, chat still shows products, offers, order tracking and your team. Without email, it can't send order codes, so it points people to Track an order.

Redeploy, then open the site and try: "I want honey for my tea", "मुझे 500 रुपये तक का शहद चाहिए", "where is my order", "can honey cure my cough?" (it should decline) and "talk to a person". Read the answers critically before you open: this is the one part that can't be tested without your key.

## 7. Fill in the admin

- **Settings and GST:** business name and address, FSSAI number, delivery fee, free delivery amount, cash on delivery, contact details. Leave GST off unless you're registered.
- **Products:** check every price, replace the pictures with your own photos, add the other sizes.
- **Inventory > Stock arrived:** add stock **with its cost**. Profit can't be right without costs.
- **AI support > Assistant and FAQs:** your business facts, opening hours, and answers to common questions.
- **Announcements, Coupons, Lab reports, Harvest Club:** as you need them.

## Before you open

- [ ] Every claim on the site is true and you can show it: "raw", "unheated", "lab tested", "no added sugar", the places of origin, "A2", and the flower seed in each jar. Food claims in India are regulated by FSSAI.
- [ ] The label shown on the product pictures matches your real jars.
- [ ] A lawyer has read the privacy, terms and shipping pages. They're sensible drafts, not legal advice.
- [ ] Your accountant has confirmed GST rates, HSN codes and an example invoice.
- [ ] One real order, payment and refund has gone all the way through.
