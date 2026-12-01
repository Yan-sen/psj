import { useEffect, useMemo, useState } from "react";
import { useLang } from "@/i18n";

// 已出口国家/地区（ISO 数字码）。加新市场只需在这里加一行。
const EXPORT_MARKETS: { id: string; cn: string; en: string }[] = [
  { id: "158", cn: "台湾", en: "Taiwan" },
  { id: "344", cn: "香港", en: "Hong Kong" },
  { id: "410", cn: "韩国", en: "South Korea" },
  { id: "392", cn: "日本", en: "Japan" },
  { id: "276", cn: "德国", en: "Germany" },
  { id: "826", cn: "英国", en: "United Kingdom" },
  { id: "840", cn: "美国", en: "United States" },
  { id: "203", cn: "捷克", en: "Czechia" },
  { id: "56", cn: "比利时", en: "Belgium" },
  { id: "528", cn: "荷兰", en: "Netherlands" },
  { id: "250", cn: "法国", en: "France" },
  { id: "360", cn: "印度尼西亚", en: "Indonesia" },
  { id: "784", cn: "阿联酋", en: "UAE" },
];

// —— 极简 Equal Earth 投影（等面积，观感接近 d3 geoEqualEarth） ——
const A1 = 1.340264, A2 = -0.081106, A3 = 0.000893, A4 = 0.003796, M = Math.sqrt(3) / 2;
function project(lambdaDeg: number, phiDeg: number): [number, number] {
  const lambda = (lambdaDeg * Math.PI) / 180;
  const phi = (phiDeg * Math.PI) / 180;
  let theta = Math.asin(M * Math.sin(phi));
  for (let i = 0; i < 12; i++) {
    const t2 = theta * theta, t6 = t2 * t2 * t2;
    const delta =
      (theta * (A1 + t2 * (A2 + t6 * (A3 + A4 * t2))) - M * Math.sin(phi)) /
      (A1 + t2 * (3 * A2 + t6 * (7 * A3 + 9 * A4 * t2)));
    theta -= delta;
    if (Math.abs(delta) < 1e-12) break;
  }
  const t2 = theta * theta, t6 = t2 * t2 * t2;
  const x = (lambda * Math.cos(theta)) / (M * (A1 + t2 * (3 * A2 + t6 * (7 * A3 + 9 * A4 * t2))));
  const y = theta * (A1 + t2 * (A2 + t6 * (A3 + A4 * t2)));
  return [x, y];
}

// —— 极简 TopoJSON 解码 ——
type Topo = {
  transform: { scale: [number, number]; translate: [number, number] };
  arcs: number[][][];
  objects: { countries: { geometries: any[] } };
};

function decodeArc(topo: Topo, arcIdx: number): [number, number][] {
  const idx = arcIdx < 0 ? ~arcIdx : arcIdx;
  const raw = topo.arcs[idx];
  const { scale, translate } = topo.transform;
  const pts: [number, number][] = [];
  let x = 0, y = 0;
  for (const [dx, dy] of raw) {
    x += dx; y += dy;
    pts.push([x * scale[0] + translate[0], y * scale[1] + translate[1]]);
  }
  if (arcIdx < 0) pts.reverse();
  return pts;
}

function ringPath(topo: Topo, ring: number[]): string {
  const pts: [number, number][] = [];
  for (const ai of ring) pts.push(...decodeArc(topo, ai));
  if (pts.length < 3) return "";
  let d = "";
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = project(pts[i][0], pts[i][1]);
    const sx = 480 + x * 172;
    const sy = 250 - y * 172;
    d += (i === 0 ? "M" : "L") + sx.toFixed(1) + "," + sy.toFixed(1);
  }
  return d + "Z";
}

function geomPath(topo: Topo, geom: any): string {
  const polys: number[][][] = geom.type === "Polygon" ? [geom.arcs] : geom.arcs ?? [];
  return polys.map((p) => p.map((r) => ringPath(topo, r)).join("")).join("");
}

export default function ExportMap() {
  const { lang } = useLang();
  const [topo, setTopo] = useState<Topo | null>(null);
  const [hover, setHover] = useState<string | null>(null);

  useEffect(() => {
    fetch("/countries-110m.json").then((r) => r.json()).then(setTopo).catch(() => {});
  }, []);

  const marketIds = useMemo(() => new Set(EXPORT_MARKETS.map((m) => m.id)), []);
  const labelOf = (id: string) => {
    const m = EXPORT_MARKETS.find((x) => x.id === id);
    return m ? (lang === "en" ? m.en : m.cn) : "";
  };

  const paths = useMemo(() => {
    if (!topo) return [];
    return topo.objects.countries.geometries
      .filter((g: any) => g.id !== "010") // 不画南极洲
      .map((g: any) => ({ id: String(g.id), d: geomPath(topo, g), hit: marketIds.has(String(g.id)) }))
      .filter((p) => p.d);
  }, [topo, marketIds]);

  return (
    <div className="relative">
      <svg viewBox="0 0 960 500" className="w-full" role="img" aria-label="Export markets map">
        {paths.map((p) => (
          <path
            key={p.id}
            d={p.d}
            fill={p.hit ? "#c9a227" : "#1c3049"}
            stroke={p.hit ? "#e8c65c" : "#0a1c33"}
            strokeWidth={p.hit ? 0.8 : 0.4}
            opacity={p.hit ? (hover === p.id ? 1 : 0.92) : 0.55}
            style={p.hit ? { cursor: "pointer", transition: "opacity .2s" } : undefined}
            onMouseEnter={() => p.hit && setHover(p.id)}
            onMouseLeave={() => setHover(null)}
          >
            {p.hit && <title>{labelOf(p.id)}</title>}
          </path>
        ))}
      </svg>
      {hover && (
        <div className="pointer-events-none absolute left-1/2 top-2 -translate-x-1/2 border border-[#c9a227] bg-[#06162d]/95 px-3 py-1 text-xs font-semibold text-[#c9a227]">
          {labelOf(hover)}
        </div>
      )}
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {EXPORT_MARKETS.map((m) => (
          <span key={m.id} className="border border-[#c9a227]/40 px-2.5 py-1 text-[11px] tracking-wide text-[#c9a227]">
            {lang === "en" ? m.en : m.cn}
          </span>
        ))}
      </div>
    </div>
  );
}
