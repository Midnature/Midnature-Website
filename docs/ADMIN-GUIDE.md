# Running the shop

## An order, start to finish

1. A paid order (or a cash on delivery order) arrives as **Confirmed**. Its stock is taken and its invoice made automatically.
2. Open it. Print the packing slip and label. Press **Start preparing**, then **Mark as packed**.
3. **With Shiprocket:** weigh the packed box, type its weight and size, and press **Ship with Shiprocket**. Then **Request pickup** and **Download courier label**. The courier and tracking number fill themselves in, and the order moves to Shipped, Out for delivery and Delivered as the parcel does. To change your mind, press **Cancel booking**, then ship again. If a booking stops halfway, press **Finish booking**: it checks first, so nothing is booked twice.
   **Without it:** add the courier, tracking number and expected date, and press **Mark as shipped**. The customer sees it on Track order and gets an email.
4. Press **Out for delivery** if you like, then **Mark as delivered**. For cash on delivery, also press **Record payment**, which makes a receipt.

**On hold** means someone's payment arrived after their 30 minutes ran out and the last jar had gone. Add stock and confirm, or cancel and refund.

## Cancelling and refunding

- **Not delivered yet:** Cancel order. Stock goes back. If they'd paid, refund them next: the order shows what's owed.
- **Came back after delivery:** use Refund, choose the items, and say if each jar goes back in stock or is damaged.
- **A goodwill amount:** Refund > An amount.
- Choosing **Razorpay** sends the money. The other choices only record money you've already sent.
- Credit notes are made for you. If an unpaid order is cancelled in the month it was invoiced, the invoice is cancelled instead.

If a refund says Razorpay gave no clear answer, press **Check with Razorpay** before trying again.

## Honeys, sizes, combos and the basket

Open **Products**, choose one, and you can change all of this yourself:

- **Story title:** the name above the product's name, such as Mangrove Gold.
- **MIHI's note:** end a honey's description with a new line that starts `From MIHI's notebook:` and it shows under the story with her picture. Delete the line to remove it.
- **Highlights:** up to six short lines. Only write what you can show is true.
- **Story picture:** the wide picture lower on the product's page. Leave it empty and that section isn't shown.
- **What's inside:** the jars in a combo or basket, with their size and number.
- **Sizes:** a size with no price shows as "coming soon". Enter the MRP and selling price, tick **On sale**, and save. The database refuses to put a size on sale without a price.

To change anything about a product, open **Products** and press **Edit**. Everything is on that page, including stock. A stock number changed there is saved as a corrected count. When a batch arrives, use **Stock arrived** under Inventory instead, so its cost is counted.

The six combos come in two sizes, 250 g + 250 g and 500 g + 500 g, and each size has its own price and stock.

A combo has its own stock, separate from the single jars. If you pack ten combos, take those jars off the single-jar stock with **Adjust stock**.

## Stock

- **Stock arrived:** new purchases, with cost per unit. The average cost updates itself.
- **Adjust stock:** damage, items set aside, and corrections. Each needs a reason.
- **Combos have their own stock.** When you pack single jars into combos, take the singles out with a correction and add the combos with Stock arrived, at the cost of the jars inside.

## Money

Net sales = invoices, less GST, less credit notes.
Gross profit = net sales, less what those jars cost you.
Net profit = gross profit, less damaged stock, Razorpay fees and expenses.

Don't enter stock you buy as an expense, or it's counted twice. If a report warns that units have no cost, add it for the next batch; jars already sold keep the cost they were sold with.

## GST

Off by default. Turning it on needs your address, state, GSTIN and a default rate. Each product can have its own rate and HSN code. It affects new orders only.

The GST report is for your accountant. This site doesn't file returns.

## Harvest Club

Members pay once for a year. The membership starts when Razorpay confirms the payment, and nobody can add a paid one by hand.

- **Members:** search, or filter by active, expired and cancelled. Open one to see every year they've had, their orders and their honey box.
- **Price and benefits:** a change applies to new members and to new orders. It never changes a year already paid for.
- **Which products members save on:** tick each product. **Early access until** keeps a new honey for members until that time. For packs that stay members-only, tick **Only Harvest Club members can buy it** on the product.
- **Offers for members:** make a coupon and tick **Harvest Club members only**. Checkout uses the code or the member price, whichever saves more, never both.
- **Monthly honey selection:** choose the month and jars, then tick to show it.
- **Honey boxes** are plans, not orders. Members get an email when theirs is due, and buy it themselves.
- **Complimentary membership:** needs a reason, and is kept as a free one with your name.
- **Refunds:** open the membership's order and refund it. A full refund ends that year. **Cancel membership** stops the benefits without returning money.
- Cash on delivery must be on in Settings. Only active members with a confirmed email address see it.

## Chat support

The assistant is called MIHI. She answers from your products, prices, stock, offers and saved answers, using fixed rules in our own code. No outside AI service is used, so there is nothing to pay and no key to protect.

- **Conversations** lists every chat. "Needs a person" comes first, and the menu shows how many are waiting.
- **Replying takes the chat over:** the assistant stays quiet until you press **Hand back to the assistant**. If the customer has left, your reply is emailed.
- **Questions and statistics** shows what people ask, and what the assistant couldn't answer. Press **Add answer** and it knows from the next message. Do this every few days at first: it is how the assistant gets better.
- **It isn't AI.** It recognises words and phrases in English, Hindi and Hinglish, looks up your live shop, and replies with set sentences. It won't make things up, but it can miss an unusual question. Then it says so and offers your team.
- In **Other ways people ask**, add the words your customers use, in any language.
- It already knows live products, prices, stock, delivery and policies. Put other facts in Business information, one on each line, and only true ones.
- It only mentions coupons where you've ticked **The assistant may offer it**.
- It can't change or cancel orders, refund, or alter prices. Those come to you.
- To see an order, a customer signs in, or enters the order number and phone and then a code emailed to the address on the order. Never give order details to someone in chat just because they know the number.

A member has a **last day** if you set one. The day after, cash on delivery, member coupons and automatic orders stop by themselves.

## Offline Bill Management

For sales made in person. Orders > **Offline Bill Management** > New bill. Pick products or type your own items, change prices, take a discount, add GST if you have a GSTIN, and save. Print it on A4 or an 80 mm roll, or download the PDF.

- These bills have their own numbers (MNS/2627/00001) and stay out of online orders, invoices and reports. Export them for your accountant with XLSX.
- A saved bill can't be edited, because numbers must stay trustworthy. **Correct this bill** makes a new one and cancels the old. An unpaid one can be marked as paid.
- **Stock doesn't change.** Take what you sold off the shelf in Inventory > Adjust stock.

## Notify Me subscribers

Everyone who asked to be told about a product, with their phone if they gave it. Phones are for you to call; the site never texts anyone. When a product is in stock, ordering is open and email is connected, **Email them now** tells up to 50 people at a time. The nightly job does the same for whoever is left. Each person is written to once. Every message has a link to stop.

Newsletter addresses are in Enquiries. Sending is up to you: copy them into your email tool, using BCC.

## Reviews

The form appears by itself on the customer's order page after you mark the order **Delivered**, for guests too. Nothing shows until you approve it. **Hide** takes a review off the shop and keeps it, **Spam** files it away, **Delete** removes it and its photo for good. Approve unhappy reviews too: hiding them misleads buyers and may break consumer law.

## UGC videos

Up to 10 videos, 60 seconds and 40 MB each, shown under the reviews. MP4 (H.264) works on every phone. From an iPhone, if a video is refused, share it as "Most Compatible" first. Get the person's permission in writing. Supabase's free plan holds 1 GB and sends out 5 GB a month, so ten small videos are better than ten big ones.

## Welcome popup

Coupons > **Welcome popup** > choose the percentage > create. New visitors see it once, 3.5 seconds after the home page opens, and not again for 30 days. It only shows while a working first-order coupon stands behind it. The discount itself is checked on the server against the customer's email, phone and account.

## When changes appear

You see your own change on the shop at once. Other visitors may see the old page for a minute or so, and a page nobody has opened lately can show its old version once more. The cart and checkout always use the live price and stock.

## Backup & Recovery

The page shows the last verified backup, the history, and downloads. The dashboard warns you if a day is missed. Press **Back up now** before big changes. How to recover: [BACKUPS.md](BACKUPS.md).
