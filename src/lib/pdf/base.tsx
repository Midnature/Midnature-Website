import "server-only";
import path from "node:path";
import { Font, StyleSheet, Text, renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import type { ReactElement } from "react";

const dir = path.join(process.cwd(), "src/assets/fonts");
Font.register({
  family: "Noto",
  fonts: [
    { src: path.join(dir, "NotoSans_400Regular.ttf"), fontWeight: 400 },
    { src: path.join(dir, "NotoSans_600SemiBold.ttf"), fontWeight: 600 },
  ],
});
Font.register({
  family: "Deva",
  fonts: [
    { src: path.join(dir, "NotoSansDevanagari_400Regular.ttf"), fontWeight: 400 },
    { src: path.join(dir, "NotoSansDevanagari_400Regular.ttf"), fontWeight: 600 },
  ],
});
Font.registerHyphenationCallback((word) => [word]);

export const INK = "#1b241d";
export const MUTED = "#5d675f";
export const RULE = "#cfd6cf";

export const s = StyleSheet.create({
  page: { fontFamily: ["Noto", "Deva"], fontSize: 9, color: INK, padding: 36, paddingBottom: 48, lineHeight: 1.4 },
  brand: { fontSize: 15, lineHeight: 1.35, fontWeight: 600, letterSpacing: 2 },
  title: { fontSize: 13, lineHeight: 1.35, fontWeight: 600 },
  bold: { fontWeight: 600 },
  muted: { color: MUTED },
  row: { flexDirection: "row" },
  between: { flexDirection: "row", justifyContent: "space-between" },
  rule: { borderBottomWidth: 0.75, borderColor: RULE },
  right: { textAlign: "right" },
});

export const mm = (n: number) => (n * 72) / 25.4;

export async function pdfResponse(doc: ReactElement<DocumentProps>, name: string, download: boolean) {
  const body = await renderToBuffer(doc);
  return new Response(new Uint8Array(body), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `${download ? "attachment" : "inline"}; filename="${name.replace(/[^\w.-]+/g, "-")}.pdf"`,
      "cache-control": "private, no-store",
    },
  });
}

export const Brand = () => <Text style={s.brand}><Text style={{ color: "#10342a" }}>MID</Text><Text style={{ color: "#a67c2b" }}>NATURE</Text></Text>;
