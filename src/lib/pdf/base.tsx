import { Font, Path, StyleSheet, Svg } from "@react-pdf/renderer";
import { LAND, SUN } from "@/lib/logo-paths";

const dir = typeof window === "undefined" ? "" : `${window.location.origin}/fonts`;
Font.register({
  family: "Noto",
  fonts: [
    { src: `${dir}/NotoSans_400Regular.ttf`, fontWeight: 400 },
    { src: `${dir}/NotoSans_600SemiBold.ttf`, fontWeight: 600 },
  ],
});
Font.register({
  family: "Deva",
  fonts: [
    { src: `${dir}/NotoSansDevanagari_400Regular.ttf`, fontWeight: 400 },
    { src: `${dir}/NotoSansDevanagari_400Regular.ttf`, fontWeight: 600 },
  ],
});
Font.registerHyphenationCallback((word) => [word]);

export const INK = "#1b241d";
export const MUTED = "#5d675f";
export const RULE = "#cfd6cf";

export const s = StyleSheet.create({
  page: { fontFamily: ["Noto", "Deva"], fontSize: 9, color: INK, padding: 36, paddingBottom: 48, lineHeight: 1.4 },
  title: { fontSize: 13, lineHeight: 1.35, fontWeight: 600 },
  bold: { fontWeight: 600 },
  muted: { color: MUTED },
  row: { flexDirection: "row" },
  between: { flexDirection: "row", justifyContent: "space-between" },
  rule: { borderBottomWidth: 0.75, borderColor: RULE },
  right: { textAlign: "right" },
});

export const mm = (n: number) => (n * 72) / 25.4;

/** The official logo, with the gold sun, or all in green for label printers that only know dark and light. */
export const Brand = ({ size = 64, plain }: { size?: number; plain?: boolean }) => (
  <Svg viewBox="0 0 360 360" style={{ width: size, height: size, marginBottom: 4 }}>
    <Path d={SUN} fill={plain ? "#10342a" : "#c49a45"} />
    {LAND.map((d, i) => <Path key={i} d={d} fill="#10342a" />)}
  </Svg>
);
