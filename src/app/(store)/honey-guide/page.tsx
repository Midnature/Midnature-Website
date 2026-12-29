import type { Metadata } from "next";
import { Answers } from "@/components/answers";
import Link from "@/components/link";
import { Page, Title } from "@/components/page";
import { getProducts } from "@/lib/catalog";
import { rupees } from "@/lib/format";
import { Crumbs, pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({ title: "How to Choose the Best Honey in India", description: "A plain guide to buying honey online: what raw and monofloral mean, what to read on the label, why kitchen purity tests fail, and which honey suits your taste.", path: "/honey-guide" });

const USES: Record<string, string> = { "kashmiri-acacia-raw-honey": "Tea, curd, toast", "sundarban-wild-forest-honey": "Cheese, nuts, black coffee", "jamun-monofloral-raw-honey": "Warm milk, marinades, dressings", "sidr-reserve-raw-honey": "Bread, dates, the spoon" };

export default async function HoneyGuide() {
  const honeys = (await getProducts()).filter((p) => USES[p.slug] && p.status !== "coming_soon" && p.variants.length);
  return (
    <Page>
      <Crumbs trail={[["Honey guide", "/honey-guide"]]} />
      <Title text="The best honey is the one that suits what you eat it with, from a seller who tells you what is in the jar. Here is how to find it.">How to choose the best honey in India</Title>
      <div className="grid items-start gap-12 lg:grid-cols-[1.5fr_1fr] lg:gap-20">
        <div className="prose-x text-lg">
          <h2 className="pt-0!">Start with taste</h2>
          <p>Colour is a good first clue. Pale honeys are usually mild and floral, and disappear politely into tea. Dark honeys are stronger, often with caramel, herbal or bitter notes, and stand up to cheese, spice and coffee. Thick honeys suit bread and the spoon.</p>
          <h2>Know the words</h2>
          <ul>
            <li><strong>Raw</strong> means the honey wasn&apos;t heated and processed the way most supermarket honey is.</li>
            <li><strong>Monofloral</strong> means most of the nectar came from one kind of flower, such as <Link href="/products/kashmiri-acacia-raw-honey">acacia</Link>, <Link href="/products/jamun-monofloral-raw-honey">jamun</Link> or <Link href="/products/sidr-reserve-raw-honey">sidr</Link>.</li>
            <li><strong>Wild or forest</strong> honey comes from bees feeding on whatever flowers in the wild, like the mangroves behind <Link href="/products/sundarban-wild-forest-honey">Sundarban honey</Link>.</li>
          </ul>
          <h2>Read the label before the claims</h2>
          <p>Look for the seller&apos;s name and address, the FSSAI licence number, the net weight, a batch number and a best-before date. The ingredients should be honey and nothing else. Be careful with words such as &ldquo;100% pure&rdquo; that come with nothing you can check.</p>
          <h2>Kitchen tests can&apos;t prove purity</h2>
          <p>Dropping honey in water, lighting a dipped matchstick or watching it on paper mostly shows how thick the honey is, not whether syrup was added. Only a laboratory can tell you that. Our page on <Link href="/lab-reports">honey lab reports</Link> explains what each test looks for.</p>
          <h2>Don&apos;t fear crystals</h2>
          <p>Honey that turns grainy or solid hasn&apos;t gone bad. Some kinds do it in weeks, and acacia can take far longer. Stand the closed jar in warm water and it will loosen.</p>
          <h2>Buy small first</h2>
          <p>A 150 g jar is enough to know whether you like a honey. If you&apos;d rather compare, a <Link href="/collections/combos">honey combo</Link> puts two side by side, and <Link href="/products/the-big-basket">The Big Basket</Link> has all four of ours.</p>
        </div>
        {honeys.length > 0 && <section aria-labelledby="ours" className="rounded-3xl bg-sand p-6 sm:p-8 lg:sticky lg:top-32"><h2 id="ours" className="display text-2xl">Our four, side by side</h2>
          <ul className="mt-4 divide-y divide-line">{honeys.map((p) => <li key={p.id} className="py-4"><Link href={`/products/${p.slug}`} className="link font-serif text-lg font-bold text-brand">{p.name}</Link><p className="mt-1">{p.short_description}</p><p className="mt-1 text-sm text-muted">Good with: {USES[p.slug]}</p><p className="mt-1 text-sm font-semibold">{p.variants[0].label}, {rupees(p.variants[0].price_paise)}</p></li>)}</ul>
          <Link href="/collections/honey" className="pill-green mt-4">See all honeys</Link></section>}
      </div>
      <section className="mt-14 max-w-4xl sm:mt-20"><h2 className="h-section mb-6">Good to know</h2><Answers list={[
        ["Which honey is best to buy online?", "One whose seller names the flower or the place, shows the price per size clearly and tells you how to reach them. After that, choose by taste: pale for mild, dark for strong, thick for the spoon."],
        ["Is expensive honey always better?", "No. Price follows how scarce the flower is and how small the harvest was. A costly honey you don't enjoy is a poor buy."],
        ["Can babies have honey?", "No. Honey isn't suitable for babies under 12 months."],
        ["How should I store honey?", "At room temperature with the lid closed, away from sunlight. It doesn't need the fridge, which only makes it set faster."],
      ]} /></section>
    </Page>
  );
}
