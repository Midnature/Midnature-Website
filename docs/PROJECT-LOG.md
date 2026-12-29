# Project log

What was changed on `launch`, how it was tested, and how to go back. Nothing here has been put on `main` or on a live shop.

## Going back

Each line is a point to return to: `git checkout <commit>`, or roll the preview back in Cloudflare > Deployments. Database changes only add things, so older code still runs on the newer database, except that reviews are now written only through the order page.

| Commit | State |
| --- | --- |
| `7485014` | Before the performance work |
| `fc174d0` | Before Phase 1 |
| `79348ad` | Before Phase 2 (after banners, cart suggestions, mobile layout) |
| `50a8a69` | Before Phases 3 to 8 (after checkout, tracking, ordering locks) |
| `065ee76` | Before Phases 9 to 11 |

## Database changes

| Migration | What it adds |
| --- | --- |
| `20261225000100_checkout` | The ordering lock, members-only cash on delivery, guest orders joining an account |
| `20261225000200_shop_tools` | `offline_bills`, `email_log`, `ugc_videos`; an end date on memberships; phone and "told on" for Notify Me; place, photo and order on reviews; the welcome offer switch; two storage buckets; their access rules |
| `20261225000300_collection` | Story title, highlights and story picture on products; sizes that can wait without a price but can't be sold until they have one; what a combo or basket holds |
| `20261227000100_edit_stock` | Stock can be corrected on the product page, through the same recorded function |

After the second one, every function on the live project was compared with the tested copy: identical.

## Phases

| | What was built |
| --- | --- |
| 1 | Cart suggestions, clickable swiping banners, mobile layouts, stock shown correctly after a sale |
| 2 | Guest and account checkout with a review screen, tracking by phone, last-order reminder, bills. Ordering locked in Cloudflare and in the database |
| 3 | Offline Bill Management, with its own table and numbers |
| 4 | Cash on delivery only for members whose plan is active today |
| 5 | Notify Me with phone, subscriber page, sending by Gmail or Resend, a log of every message |
| 6 | Reviews from verified buyers, guests too, with a photo; approval, hide, spam, delete; sliding cards |
| 7 | UGC videos: ten at most, 60 seconds, nothing downloaded until tapped |
| 8 | Welcome popup, shown only while a working coupon stands behind it |
| 9 | Why backups never ran, and a test of the whole cycle that GitHub repeats for every change |
| 10 | Workers Paid guide in SETUP.md. Nothing was bought |
| 11 | Stricter content policy, security review, less script on each page, full regression |

## The Honey Collection and MIHI

Four honeys with story titles, sizes waiting for prices, six combos, The Big Basket, faint line drawings, and MIHI as the shopping assistant. The words and sizes are in `supabase/honey-collection.sql`, which is safe to run twice and changes no price and no stock.

To go back: commit `cb64b4c` is the site before this. The database change only adds to what was there, so that older code still runs on it.

`supabase/combo-sizes.sql` adds the 500 g + 500 g size to the six pairs. `supabase/launch-content.sql` then fills in the stories, the starting prices, pictures for the three new packs and the WELCOME10 offer. The prices follow the 250 g prices that were already there; they are not worked out from costs.

Waiting for the owner: real costs, photos, image rights, Jamun's region and Sidr's country.

## The live site (27 December 2026)

`main` now holds the whole site. Added for launch: Shiprocket, every customer email from info@midnature.com, support links, and test payments kept apart from real ones. One database change, `20261227000200_shipping.sql`, which only adds.

To go back: commit `87319fa` is the site before this, and it runs on the changed database. In Cloudflare, the Worker > Deployments > an earlier one > Rollback is quicker.

Backup & Recovery is built and waiting for its keys. Nothing is backed up until they're added.

## Harvest Club (27 December 2026)

One yearly membership, paid once with Razorpay. It starts only while a verified payment is being recorded, once for each order. Nothing renews, orders or charges by itself. The earlier plans with automatic cash on delivery orders are switched off; their empty tables stay.

- Member price: the percentage off the full price, or today's price if lower. A code and the member price are never added together.
- Cash on delivery: members with a membership running today and a confirmed email address. The database decides.
- Monthly Honey Box: a wish list with a date. The member gets a reminder and buys it.
- Payments made with test keys get papers numbered `TEST-…`, stay out of every report, and their memberships stop counting once the first real payment arrives.

Database change: `20261227000300_harvest_club.sql`. To go back: commit `ae4fd17` runs on the changed database.

## Four domains and ordering (27 December 2026)

midnature.com is the shop's home; the other three lead to it, because carts and sign-ins belong to one address. The Cloudflare ordering lock is open for the live site. Test keys work only for a signed-in admin there. Phones get one size list on product pages. To go back: commit `4daf23a`.

## Emails (27 December 2026)

Order emails now show products, prices, address, payment and tracking (`src/lib/email-design.ts`, `src/lib/order-email.ts`). `email_log` is the record that makes each go out once; before, that record cleared itself after a day. Migration `20261227000400_email_once.sql` only adds columns and three functions. To go back: commit `c602092`; the migration can stay.

## Reviews on the order page, test orders set apart (28 December 2026)

- A buyer can review from the order confirmation page as soon as the order is confirmed, one review for each product in each order. Only the database decides who may; nothing shows until an admin approves it. Admins can correct the name, city or words and take a photo off, never the stars. The original stays in the activity log.
- "Loved by Our Customers" sits above the videos on the home page and is hidden while there are no approved reviews.
- Orders paid with test keys are kept as a record under Orders > Test orders and left out of every figure and list.
- A refused refund now shows Razorpay's own reason, and says when the balance may be the cause.

Migration `20261228000100_reviews_and_tests.sql` goes in before the code. To go back: commit `f7ac8d9`.

## Official logo (28 December 2026)

Taken from the approved PDF's own outlines. Green with the gold sun on light backgrounds (`public/logo-color.svg`), all gold on dark ones (`logo-gold.svg`), all green on till receipts and shipping labels. PDFs draw it from `src/lib/logo-paths.ts`; emails load `logo-gold-email.png`. Tab icons are `favicon.*` and `apple-touch-icon.png`; `logo.png` is the one named to search engines. The jar pictures still show the earlier label. To go back: commit `d764bf0`.

## Search (29 December 2026)

- Every public page has its own title, description, canonical address and link preview (`pageMeta` in `src/lib/seo.tsx`). Product titles live in the admin (Products > search title); shelf titles, introductions and buyers' questions are in `src/lib/shop-words.ts`. Keep to its rule: nothing we can't stand behind.
- Facts for search engines: Organization and WebSite (home), Product with a price for each size and delivery, BreadcrumbList. Recipe facts appear once a recipe has a photo. A product not on sale yet gives none.
- New page `/honey-guide`. Recipes, honeys, shelves and the guide link to each other.
- www and .in now lead home with a permanent redirect (301). Accounts, cart and checkout are kept out by "noindex", so robots.txt no longer hides them.
- `node tools/seo-check.mjs <address>` reads the site as a search engine would; the "Live site" action runs it after each publish.

Migration `20261229000100_search_words.sql`. To go back: commit `0045485`.

## Tests

Kept in the repository and run by GitHub on every push to `launch` (Actions > Checks): 240 database rules, the backup and restore cycle, types and lint.

After each publish, Actions > Live site asks the real site from outside: domains, pages, and that every forged webhook is refused.

Run by hand in a browser against an isolated copy with invented records: orders, payments, courier bookings and emails with stand-ins for Razorpay, Shiprocket and Resend, the ordering lock, checkout for guests, sign-in and sign-up, chat, admin pages, every new feature above, layouts from 320 to 1366 pixels, and accessibility.

## Faster pages (30 December 2026)

Browsers keep our files, Cloudflare keeps finished shop pages for up to a day and one copy serves everybody, product pages ask the database everything at once, and a gold line shows that a page is on its way. No database change.

Kept pages are cleared by: any save in the admin that can show in the shop, an order, the nightly job, and a check every 10 minutes that looks for changes made directly in the database and for offers that began or ended. Cart, checkout, accounts and the admin are never kept.

To go back: Cloudflare > the Worker > Deployments > "Later clocks can't start the nightly job" > Rollback, then save anything once in the admin. **Not to anything older:** Cloudflare doesn't put its clocks back, and older code would run the nightly job every 10 minutes.
