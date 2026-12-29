import type { Metadata } from "next";
import { Crumbs, pageMeta } from "@/lib/seo";
import { Download } from "lucide-react";
import Link from "@/components/link";
import { Page, Title } from "@/components/page";
import { getLabReports } from "@/lib/catalog";
import { date } from "@/lib/format";

export const metadata: Metadata = pageMeta({ title: "Honey Lab Reports & How to Read Them", description: "What honey tests look for, in plain words: C3 and C4 sugars, moisture, HMF, antibiotic residue and pollen. MIDNATURE posts its reports here as they come in.", path: "/lab-reports" });

const GUIDE = [
  ["C3 and C4 sugar tests", "Bees mostly visit C3 plants. Cane and corn are C4 plants, and rice and beet are C3, so two different tests are needed to catch added syrup of either kind."],
  ["Moisture", "Honey with too much water can ferment. Indian food rules set an upper limit, and ripe honey sits comfortably below it."],
  ["HMF", "A compound that rises when honey is heated or stored badly. A low number is a sign of gentle handling."],
  ["Antibiotic residue", "Looks for traces of medicines given to bee colonies. The result to look for is “not detected”."],
  ["Pollen", "Every honey carries pollen from the flowers it came from. Counting the grains shows the main bloom and the likely region."],
];

export default async function LabReports() {
  const reports = await getLabReports();
  return (
    <Page><Crumbs trail={[["Lab reports", "/lab-reports"]]} />
      <Title text="Each report covers one batch. Match the batch number on your jar to the one here.">Lab reports</Title>
      {reports.length ? (
        <ul className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">{reports.map((r) => (
          <li key={r.id} className="card flex flex-col border-t-4 border-t-gold p-7"><h2 className="display text-xl">{r.title}</h2><p className="mt-1 text-muted">{[r.batch_number && `Batch ${r.batch_number}`, r.lab_name, date(r.tested_on)].filter(Boolean).join(", ")}</p>
            <dl className="my-5 divide-y divide-line border-y border-line">{r.results.map((x) => <div key={x.label} className="flex justify-between gap-4 py-2.5"><dt>{x.label}</dt><dd className="text-right font-semibold text-good">{x.value}</dd></div>)}</dl>
            <div className="mt-auto flex flex-wrap gap-4">{r.file_url && <a href={r.file_url} target="_blank" rel="noopener noreferrer" className="pill-green"><Download aria-hidden size={17} className="text-gold" />Open report</a>}{r.product && <Link href={`/products/${r.product.slug}`} className="link self-center">See the honey</Link>}</div></li>
        ))}</ul>
      ) : <div className="card border-dashed border-gold p-10 text-center"><p className="font-serif text-2xl font-bold">The first reports will be posted here</p><p className="mx-auto mt-2 max-w-lg text-muted">Want to see a report for a particular jar before then? <Link className="link" href="/contact?subject=Lab%20report">Ask us for it.</Link></p></div>}
      <section className="mt-16"><h2 className="h-section">How to read one</h2><dl className="mt-8 grid gap-x-12 gap-y-8 md:grid-cols-2">{GUIDE.map(([t, d]) => <div key={t} className="border-l-2 border-gold pl-5"><dt className="display text-lg">{t}</dt><dd className="mt-1 leading-relaxed text-muted">{d}</dd></div>)}</dl></section>
    </Page>
  );
}
