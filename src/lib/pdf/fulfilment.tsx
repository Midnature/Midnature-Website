import bwipjs from "bwip-js/browser";
import { Document, Image, Page, Text, View } from "@react-pdf/renderer";
import { date, rupees } from "@/lib/format";
import type { Address } from "@/lib/types";
import { Brand, INK, mm, s } from "./base";

export type PackOrder = {
  id: string; order_number: string; created_at: string; payment_method: string; payment_status: string; total_paise: number; courier: string | null;
  tracking_number: string | null; shipping_address: Address;
  order_items: { product_name: string; variant_label: string; sku: string; quantity: number; refunded_quantity: number }[];
};
export type Sender = { legal_name: string; address_line1: string | null; address_line2: string | null; city: string | null; state: string | null; pincode: string | null; phone: string | null };

const barcode = (text: string) => {
  const canvas = document.createElement("canvas");
  bwipjs.toCanvas(canvas, { bcid: "code128", text, scale: 3, height: 12, includetext: false });
  return canvas.toDataURL("image/png");
};

const lines = (a: Address) => [a.line1, a.line2, `${a.city}, ${a.state}`].filter(Boolean) as string[];
const from = (b: Sender) => [b.address_line1, b.address_line2, [b.city, b.state, b.pincode].filter(Boolean).join(", ")].filter(Boolean) as string[];

/** 100 x 150 mm, the usual thermal label size. */
export function labelsPdf(orders: PackOrder[], sender: Sender) {
  const codes = orders.map((o) => barcode(o.tracking_number || o.order_number));
  return (
    <Document title="Shipping labels" author="MIDNATURE">
      {orders.map((o, i) => {
        const a = o.shipping_address;
        const cod = o.payment_method === "cod" && o.payment_status === "unpaid";
        return (
          <Page key={o.id} size={[mm(100), mm(150)]} style={{ fontFamily: ["Noto", "Deva"], color: "#000", padding: mm(5), fontSize: 9, lineHeight: 1.35 }}>
            <View style={[s.between, { paddingBottom: 6, borderBottomWidth: 1.5 }]}>
              <Text style={[s.brand, { fontSize: 12, lineHeight: 1.35 }]}>MIDNATURE</Text>
              <Text style={[s.bold, { fontSize: 12, lineHeight: 1.35 }]}>{cod ? "COD" : "PREPAID"}</Text>
            </View>
            <Text style={{ marginTop: 8 }}>Deliver to</Text>
            <Text style={[s.bold, { fontSize: 14, lineHeight: 1.35 }]}>{a.full_name}</Text>
            {lines(a).map((t) => <Text key={t} style={{ fontSize: 11, lineHeight: 1.35 }}>{t}</Text>)}
            <Text style={[s.bold, { fontSize: 20, lineHeight: 1.35, marginTop: 2 }]}>{a.pincode}</Text>
            <Text style={{ fontSize: 11, lineHeight: 1.35 }}>Phone {a.phone}</Text>
            {a.instructions && <Text style={{ marginTop: 4 }}>Note: {a.instructions}</Text>}
            {cod && <Text style={[s.bold, { fontSize: 13, lineHeight: 1.35, marginTop: 8, padding: 5, borderWidth: 1.5 }]}>Collect {rupees(o.total_paise)}</Text>}
            <View style={{ marginTop: "auto", alignItems: "center" }}>
              {/* eslint-disable-next-line jsx-a11y/alt-text -- PDF image, not HTML */}
              <Image src={codes[i]} style={{ width: "88%", height: 48 }} />
              <Text>{o.tracking_number || o.order_number}{o.tracking_number && o.courier ? ` (${o.courier})` : ""}</Text>
            </View>
            <View style={{ marginTop: 8, paddingTop: 6, borderTopWidth: 0.75, fontSize: 8, lineHeight: 1.35 }}>
              <Text>Order {o.order_number}, {date(o.created_at)}</Text>
              <Text>If undelivered, return to: {[sender.legal_name, ...from(sender), sender.phone].filter(Boolean).join(", ")}</Text>
            </View>
          </Page>
        );
      })}
    </Document>
  );
}

export function packingPdf(orders: PackOrder[], sender: Sender) {
  return (
    <Document title="Packing slips" author="MIDNATURE">
      {orders.map((o) => (
        <Page key={o.id} size="A4" style={s.page}>
          <View style={s.between}>
            <View><Brand />{from(sender).map((t) => <Text key={t} style={s.muted}>{t}</Text>)}</View>
            <View style={{ alignItems: "flex-end" }}><Text style={s.title}>Packing slip</Text><Text style={s.bold}>{o.order_number}</Text><Text>{date(o.created_at)}</Text></View>
          </View>
          <View style={[s.rule, { marginVertical: 14 }]} />
          <Text style={s.muted}>Deliver to</Text>
          <Text style={s.bold}>{o.shipping_address.full_name}</Text>
          {lines(o.shipping_address).map((t) => <Text key={t}>{t}</Text>)}
          <Text>{o.shipping_address.pincode}   {o.shipping_address.phone}</Text>
          {o.shipping_address.instructions && <Text>Note: {o.shipping_address.instructions}</Text>}
          <View style={[s.row, s.bold, { marginTop: 18, paddingBottom: 5, borderBottomWidth: 1, borderColor: INK }]}>
            <Text style={{ width: "8%" }}>Packed</Text><Text style={{ width: "52%", paddingLeft: 12 }}>Item</Text><Text style={{ width: "28%" }}>SKU</Text><Text style={[{ width: "12%" }, s.right]}>Quantity</Text>
          </View>
          {o.order_items.map((i) => (
            <View key={i.sku} style={[s.row, s.rule, { paddingVertical: 9, alignItems: "center" }]} wrap={false}>
              <View style={{ width: "8%" }}><View style={{ width: 12, height: 12, borderWidth: 1, borderColor: INK }} /></View>
              <Text style={{ width: "52%", paddingLeft: 12 }}>{i.product_name}, {i.variant_label}</Text><Text style={{ width: "28%" }}>{i.sku}</Text>
              <Text style={[{ width: "12%", fontSize: 12, lineHeight: 1.35 }, s.right, s.bold]}>{i.quantity - i.refunded_quantity}</Text>
            </View>
          ))}
          <Text style={{ marginTop: 14 }}>Total units: {o.order_items.reduce((n, i) => n + i.quantity - i.refunded_quantity, 0)}</Text>
        </Page>
      ))}
    </Document>
  );
}
