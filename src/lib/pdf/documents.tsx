import { Document, Page, Text, View } from "@react-pdf/renderer";
import { date, dateTime, method, rupees } from "@/lib/format";
import { stateTaxName } from "@/lib/states";
import type { Doc, DocLine } from "@/lib/types";
import { Brand, INK, MUTED, RULE, mm, s } from "./base";

const money = (p?: number) => rupees(p ?? 0, true);
const rate = (r: number) => `${Number(r)}%`;

function party(p: { line1?: string; line2?: string | null; city?: string; state?: string; pincode?: string }) {
  return [p.line1, p.line2, [p.city, p.state, p.pincode].filter(Boolean).join(", ")].filter(Boolean) as string[];
}

/** Every line that carries value, with delivery as its own line on invoices. */
function allLines(doc: Doc): DocLine[] {
  const d = doc.data;
  const lines = [...(d.lines ?? [])];
  if (doc.kind === "invoice" && d.shipping_total) {
    lines.push({ name: "Delivery", quantity: 0, unit: d.shipping, discount: 0, rate: d.shipping_rate ?? 0, tax: d.shipping_tax ?? 0, total: d.shipping_total, taxable: d.shipping_total - (d.shipping_tax ?? 0) });
  }
  return lines;
}

function taxRows(doc: Doc) {
  const by = new Map<number, { taxable: number; tax: number }>();
  for (const l of allLines(doc)) {
    const t = by.get(l.rate) ?? { taxable: 0, tax: 0 };
    by.set(l.rate, { taxable: t.taxable + l.taxable, tax: t.tax + l.tax });
  }
  return [...by].sort((a, b) => a[0] - b[0]).map(([r, v]) => ({ rate: r, ...v }));
}

function A4({ doc }: { doc: Doc }) {
  const d = doc.data;
  const gst = d.gst;
  const local = stateTaxName(d.buyer.state_code);
  const lines = allLines(doc);
  const credit = doc.kind === "credit_note";
  const cols = [
    { h: "Item", w: gst ? "29%" : "46%", v: (l: DocLine) => [l.name, l.label].filter(Boolean).join(", ") },
    ...(gst ? [{ h: "HSN", w: "9%", v: (l: DocLine) => l.hsn ?? "" }] : []),
    { h: "Qty", w: "7%", r: true, v: (l: DocLine) => (l.quantity ? String(l.quantity) : "") },
    ...(credit ? [] : [
      { h: "Price", w: gst ? "12%" : "16%", r: true, v: (l: DocLine) => money(l.unit) },
      { h: "Discount", w: gst ? "11%" : "15%", r: true, v: (l: DocLine) => (l.discount ? "-" + money(l.discount) : "") },
    ]),
    ...(gst ? [
      { h: "Taxable", w: "12%", r: true, v: (l: DocLine) => money(l.taxable) },
      { h: "GST", w: "8%", r: true, v: (l: DocLine) => rate(l.rate) },
    ] : []),
    { h: "Amount", w: credit ? (gst ? "35%" : "47%") : gst ? "12%" : "16%", r: true, v: (l: DocLine) => money(l.total) },
  ];
  return (
    <Page size="A4" style={s.page}>
      <View fixed style={{ position: "absolute", top: 0, left: 0, right: 0, height: 9, backgroundColor: "#10342a", borderBottomWidth: 2.5, borderColor: "#c49a45" }} />
      <View style={s.between}>
        <View style={{ width: "55%" }}>
          <Brand />
          <Text style={[s.muted, { marginBottom: 4 }]}>Farm fresh, lab pure</Text>
          {d.seller.name !== "MIDNATURE" && <Text style={s.bold}>{d.seller.name}</Text>}
          {party(d.seller).map((t) => <Text key={t} style={s.muted}>{t}</Text>)}
          <Text style={s.muted}>{[d.seller.email, d.seller.phone].filter(Boolean).join("   ")}</Text>
          {gst && d.seller.gstin && <Text>GSTIN {d.seller.gstin}</Text>}
          {d.seller.fssai && <Text style={s.muted}>FSSAI licence {d.seller.fssai}</Text>}
        </View>
        <View style={{ width: "42%", alignItems: "flex-end" }}>
          <Text style={s.title}>{d.title}</Text>
          <Text style={s.bold}>{doc.number}</Text>
          <Text>{date(doc.issued_at)}</Text>
          {d.offline ? <Text style={s.muted}>Sold in person</Text> : <Text style={s.muted}>Order {d.order_number}, {date(d.order_date)}</Text>}
          {credit && <Text style={s.muted}>Against invoice {d.invoice_number}, {date(d.invoice_date)}</Text>}
        </View>
      </View>
      {doc.status === "cancelled" && (
        <View style={{ marginTop: 12, padding: 6, borderWidth: 1, borderColor: "#a3271b" }}>
          <Text style={{ color: "#a3271b", fontWeight: 600 }}>CANCELLED{doc.cancel_reason ? `: ${doc.cancel_reason}` : ""}</Text>
        </View>
      )}
      <View style={{ marginVertical: 14, borderBottomWidth: 1.25, borderColor: "#c49a45" }} />
      <Text style={s.muted}>{credit ? "Credited to" : d.offline ? "Billed to" : "Billed and delivered to"}</Text>
      {d.buyer.business && <Text style={s.bold}>{d.buyer.business}</Text>}
      <Text style={s.bold}>{d.buyer.full_name}</Text>
      {party(d.buyer).map((t) => <Text key={t}>{t}</Text>)}
      <Text style={s.muted}>{[d.buyer.phone, d.buyer.email].filter(Boolean).join("   ")}</Text>
      {gst && d.buyer.gstin && <Text>GSTIN {d.buyer.gstin}</Text>}
      {gst && <Text style={s.muted}>Place of supply: {d.buyer.state} ({d.buyer.state_code}). Reverse charge: No.</Text>}

      {doc.kind === "receipt" ? (
        <View style={{ marginTop: 24 }}>
          <Text>Received with thanks</Text>
          <Text style={{ fontSize: 22, lineHeight: 1.35, fontWeight: 600, marginVertical: 6 }}>{money(d.total)}</Text>
          <Text>by {method(d.method)} on {dateTime(d.received_at)}</Text>
          {d.reference && <Text style={s.muted}>Reference {d.reference}</Text>}
          {d.invoice_number && <Text style={s.muted}>For invoice {d.invoice_number}</Text>}
        </View>
      ) : (
        <>
          <View style={[s.row, { marginTop: 16, paddingBottom: 5, borderBottomWidth: 1, borderColor: INK }]} fixed>
            {cols.map((c) => <Text key={c.h} style={[{ width: c.w, paddingRight: 4 }, s.bold, c.r ? s.right : {}]}>{c.h}</Text>)}
          </View>
          {lines.map((l, i) => (
            <View key={i} style={[s.row, { paddingVertical: 6, borderBottomWidth: 0.75, borderColor: RULE }]} wrap={false}>
              {cols.map((c) => <Text key={c.h} style={[{ width: c.w, paddingRight: 4 }, c.r ? s.right : {}]}>{c.v(l)}</Text>)}
            </View>
          ))}
          <View style={[s.between, { marginTop: 12 }]} wrap={false}>
            <View style={{ width: "54%" }}>
              {gst && (
                <>
                  <View style={[s.row, s.rule, { paddingBottom: 3 }]}>
                    {["GST rate", "Taxable", ...(d.interstate ? ["IGST"] : ["CGST", local])].map((h, i) => (
                      <Text key={h} style={[{ flex: 1, color: MUTED }, i ? s.right : {}]}>{h}</Text>
                    ))}
                  </View>
                  {taxRows(doc).map((t) => (
                    <View key={t.rate} style={[s.row, { paddingTop: 3 }]}>
                      {[rate(t.rate), money(t.taxable), ...(d.interstate ? [money(t.tax)] : [money(t.tax / 2), money(t.tax / 2)])].map((v, i) => (
                        <Text key={i} style={[{ flex: 1 }, i ? s.right : {}]}>{v}</Text>
                      ))}
                    </View>
                  ))}
                </>
              )}
              {credit && d.reason && <Text style={{ marginTop: gst ? 8 : 0 }}>Reason: {d.reason}</Text>}
              {!credit && <Text style={[s.muted, { marginTop: gst ? 8 : 0 }]}>Payment: {method(d.payment_method)}{d.offline && d.reference ? `, ${d.reference}` : ""}</Text>}
              {d.note && <Text style={s.muted}>Note: {d.note}</Text>}
            </View>
            <View style={{ width: "38%" }}>
              {(credit
                ? gst ? [["Taxable value", money(d.total - (d.tax ?? 0))], ["GST", money(d.tax)]] : []
                : [
                    ["Items", money(d.subtotal)],
                    ...(d.discount ? [[`Discount${d.coupon_code ? ` (${d.coupon_code})` : ""}`, "-" + money(d.discount)]] : []),
                    ...(d.offline || d.membership ? [] : [["Delivery", d.shipping ? money(d.shipping) : "Free"]]),
                    ...(gst ? [[d.gst_included ? "GST included" : "GST", money(d.tax)]] : []),
                  ]
              ).map(([k, v]) => <View key={k} style={[s.between, { paddingVertical: 1.5 }]}><Text style={s.muted}>{k}</Text><Text>{v}</Text></View>)}
              <View style={[s.between, { marginTop: 6, paddingVertical: 6, paddingHorizontal: 7, backgroundColor: "#f3e8cf" }]}>
                <Text style={[s.bold, { fontSize: 11, lineHeight: 1.35 }]}>{credit ? "Total credited" : "Total"}</Text>
                <Text style={[s.bold, { fontSize: 11, lineHeight: 1.35 }]}>{money(d.total)}</Text>
              </View>
            </View>
          </View>
        </>
      )}
      {d.footer && <Text style={[s.muted, { marginTop: 24 }]}>{d.footer}</Text>}
      <Text style={[s.muted, { position: "absolute", bottom: 24, left: 36, right: 36, fontSize: 8, lineHeight: 1.35, textAlign: "center" }]} fixed>
        This is a computer-generated document.
      </Text>
    </Page>
  );
}

const ROLL = mm(80);

/** 80 mm till roll. The page is as long as the bill. */
function Thermal({ doc }: { doc: Doc }) {
  const d = doc.data;
  const Line = ({ k, v, b }: { k: string; v: string; b?: boolean }) => (
    <View style={s.between}><Text style={[b ? s.bold : {}, { maxWidth: "66%" }]}>{k}</Text><Text style={b ? s.bold : {}}>{v}</Text></View>
  );
  const Dash = () => <View style={{ borderBottomWidth: 0.75, borderStyle: "dashed", borderColor: INK, marginVertical: 5 }} />;
  const lines = d.lines ?? [];
  // react-pdf needs a height up front, so allow for each line and any wrapping.
  const wraps = lines.reduce((n, l) => n + 2 + Math.ceil((l.name.length + (l.label?.length ?? 0)) / 34), 0);
  const height = 350 + wraps * 12 + (d.gst ? 40 + taxRows(doc).length * 24 : 0) + ((d.footer?.length ?? 0) / 40) * 12 + (doc.status === "cancelled" ? 24 : 0);
  return (
    <Page size={[ROLL, height]} style={{ fontFamily: ["Noto", "Deva"], fontSize: 8, color: "#000", padding: mm(4), lineHeight: 1.4 }}>
      <View style={{ alignItems: "center", textAlign: "center" }}>
        <Text style={[s.brand, { fontSize: 13, lineHeight: 1.35 }]}>MIDNATURE</Text>
        {d.seller.name !== "MIDNATURE" && <Text>{d.seller.name}</Text>}
        {party(d.seller).map((t) => <Text key={t}>{t}</Text>)}
        {d.seller.phone && <Text>{d.seller.phone}</Text>}
        {d.gst && d.seller.gstin && <Text>GSTIN {d.seller.gstin}</Text>}
        {d.seller.fssai && <Text>FSSAI {d.seller.fssai}</Text>}
        <Text style={[s.bold, { marginTop: 4, fontSize: 9, lineHeight: 1.35 }]}>{d.title}</Text>
        {doc.status === "cancelled" && <Text style={[s.bold, { fontSize: 11, lineHeight: 1.35 }]}>CANCELLED</Text>}
      </View>
      <Dash />
      <Line k={doc.number} v={date(doc.issued_at)} />
      {!d.offline && <Line k={`Order ${d.order_number}`} v="" />}
      <Line k={d.buyer.full_name} v={d.buyer.phone ?? ""} />
      {d.gst && d.buyer.gstin && <Line k={`GSTIN ${d.buyer.gstin}`} v="" />}
      <Dash />
      {doc.kind === "receipt" ? (
        <>
          <Line k="Received" v={money(d.total)} b />
          <Line k={method(d.method)} v={date(d.received_at)} />
          {d.reference && <Text>Ref {d.reference}</Text>}
          {d.invoice_number && <Text>For invoice {d.invoice_number}</Text>}
        </>
      ) : (
        <>
          {lines.map((l, i) => (
            <View key={i} style={{ marginBottom: 3 }}>
              <Text>{[l.name, l.label].filter(Boolean).join(", ")}</Text>
              <Line k={l.unit ? `${l.quantity} x ${money(l.unit)}` : l.quantity ? `Qty ${l.quantity}` : ""} v={money(l.unit ? l.unit * l.quantity : l.total)} />
            </View>
          ))}
          <Dash />
          {doc.kind === "invoice" && (
            <>
              <Line k="Items" v={money(d.subtotal)} />
              {!!d.discount && <Line k={`Discount${d.coupon_code ? ` ${d.coupon_code}` : ""}`} v={"-" + money(d.discount)} />}
              {!d.offline && !d.membership && <Line k="Delivery" v={d.shipping ? money(d.shipping) : "Free"} />}
            </>
          )}
          {d.gst && taxRows(doc).filter((t) => t.tax).map((t) =>
            d.interstate ? <Line key={t.rate} k={`IGST ${rate(t.rate)}${d.gst_included ? " (included)" : ""}`} v={money(t.tax)} /> : (
              <View key={t.rate}>
                <Line k={`CGST ${rate(t.rate / 2)}${d.gst_included ? " (included)" : ""}`} v={money(t.tax / 2)} />
                <Line k={`${stateTaxName(d.buyer.state_code)} ${rate(t.rate / 2)}${d.gst_included ? " (included)" : ""}`} v={money(t.tax / 2)} />
              </View>
            ),
          )}
          <Dash />
          <View style={[s.between, { fontSize: 11, lineHeight: 1.35 }]}><Text style={s.bold}>{doc.kind === "credit_note" ? "Credited" : "TOTAL"}</Text><Text style={s.bold}>{money(d.total)}</Text></View>
          <Text>{doc.kind === "credit_note" ? `Against invoice ${d.invoice_number}` : `Payment: ${method(d.payment_method)}`}</Text>
        </>
      )}
      {d.note && <Text>Note: {d.note}</Text>}
      {d.footer && <Text style={{ textAlign: "center", marginTop: 8 }}>{d.footer}</Text>}
    </Page>
  );
}

export function DocumentsPdf({ docs, thermal }: { docs: Doc[]; thermal: boolean }) {
  return (
    <Document title={docs.length === 1 ? docs[0].number : "MIDNATURE documents"} author="MIDNATURE">
      {docs.map((d) => (thermal ? <Thermal key={d.id} doc={d} /> : <A4 key={d.id} doc={d} />))}
    </Document>
  );
}
