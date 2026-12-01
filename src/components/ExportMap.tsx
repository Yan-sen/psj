import { useEffect, useMemo, useState } from "react";
import { useLang } from "@/i18n";

// 已出口国家/地区（ISO 数字码）。加新市场只需在这里加一行。
const EXPORT_MARKETS = [
  { id: "158", cn: "台湾", en: "Taiwan", region: "asia", point: [121, 23.7] },
  { id: "344", cn: "香港", en: "Hong Kong", region: "asia", point: [114.2, 22.3] },
  { id: "410", cn: "韩国", en: "South Korea", region: "asia", point: [127.8, 36.3] },
  { id: "392", cn: "日本", en: "Japan", region: "asia", point: [138, 37] },
  { id: "276", cn: "德国", en: "Germany", region: "europe", point: [10.4, 51] },
  { id: "826", cn: "英国", en: "United Kingdom", region: "europe", point: [-2, 54] },
  { id: "840", cn: "美国", en: "United States", region: "america", point: [-98, 39] },
  { id: "203", cn: "捷克", en: "Czechia", region: "europe", point: [15.5, 49.8] },
  { id: "56", cn: "比利时", en: "Belgium", region: "europe", point: [4.6, 50.6] },
  { id: "528", cn: "荷兰", en: "Netherlands", region: "europe", point: [5.5, 52.2] },
  { id: "250", cn: "法国", en: "France", region: "europe", point: [2.3, 46.5] },
  { id: "360", cn: "印度尼西亚", en: "Indonesia", region: "asia", point: [118, -3] },
  { id: "784", cn: "阿联酋", en: "UAE", region: "asia", point: [54, 24] },
] as const;

type Region = "all" | "europe" | "asia" | "america";
type Market = (typeof EXPORT_MARKETS)[number];

const REGION_VIEWS: Record<Region, string> = {
  all: "0 0 1000 500",
  europe: "405 85 190 180",
  asia: "690 170 290 270",
  america: "55 135 320 230",
};

const REGION_ZOOM: Record<Region, number> = { all: 1, europe: 1000 / 190, asia: 1000 / 290, america: 1000 / 320 };

const LABEL_OFFSETS: Record<string, [number, number]> = {
  "826": [-20, -13], "276": [15, -12], "250": [-18, 17], "528": [4, -15],
  "56": [-18, 3], "203": [21, 8], "840": [0, -16], "410": [18, -12],
  "392": [20, 4], "158": [18, 8], "344": [-20, 16], "360": [0, 22], "784": [-4, 20],
};

type Topo = {
  transform: { scale: [number, number]; translate: [number, number] };
  arcs: number[][][];
  objects: { countries: { geometries: any[] } };
};

// 标准经纬度平面投影，不弯曲、不倾斜。
function project(lon: number, lat: number): [number, number] {
  return [((lon + 180) / 360) * 1000, ((90 - lat) / 180) * 500];
}

function decodeArc(topo: Topo, arcIdx: number): [number, number][] {
  const idx = arcIdx < 0 ? ~arcIdx : arcIdx;
  const { scale, translate } = topo.transform;
  let x = 0, y = 0;
  const pts: [number, number][] = [];
  for (const [dx, dy] of topo.arcs[idx]) {
    x += dx; y += dy;
    pts.push([x * scale[0] + translate[0], y * scale[1] + translate[1]]);
  }
  if (arcIdx < 0) pts.reverse();
  return pts;
}

function ringPath(topo: Topo, ring: number[]): string {
  const pts = ring.flatMap((arc) => decodeArc(topo, arc));
  return pts.length < 3 ? "" : pts.map(([lon, lat], i) => {
    const [x, y] = project(lon, lat);
    return `${i ? "L" : "M"}${x.toFixed(2)},${y.toFixed(2)}`;
  }).join("") + "Z";
}

function geomPath(topo: Topo, geom: any): string {
  const polys: number[][][] = geom.type === "Polygon" ? [geom.arcs] : geom.arcs ?? [];
  return polys.map((poly) => poly.map((ring) => ringPath(topo, ring)).join("")).join("");
}

export default function ExportMap() {
  const { lang } = useLang();
  const [topo, setTopo] = useState<Topo | null>(null);
  const [region, setRegion] = useState<Region>("all");
  const [activeId, setActiveId] = useState("276");
  const [failed, setFailed] = useState(false);
  const isEnglish = lang === "en";
  const active = EXPORT_MARKETS.find((m) => m.id === activeId) ?? EXPORT_MARKETS[4];
  const marketIds = useMemo(() => new Set(EXPORT_MARKETS.map((m) => m.id)), []);
  const nameOf = (m: Market) => isEnglish ? m.en : m.cn;
  const regions: { id: Region; cn: string; en: string }[] = [
    { id: "all", cn: "全球", en: "World" },
    { id: "europe", cn: "欧洲", en: "Europe" },
    { id: "asia", cn: "亚洲与中东", en: "Asia & Middle East" },
    { id: "america", cn: "北美洲", en: "North America" },
  ];

  useEffect(() => {
    const controller = new AbortController();
    fetch("/countries-110m.json", { signal: controller.signal })
      .then((r) => { if (!r.ok) throw new Error("Map unavailable"); return r.json(); })
      .then(setTopo).catch((error) => { if (error.name !== "AbortError") setFailed(true); });
    return () => controller.abort();
  }, []);

  const paths = useMemo(() => {
    if (!topo) return [];
    return topo.objects.countries.geometries
      .filter((g: any) => g.id !== "010")
      .map((g: any) => ({ id: String(g.id), d: geomPath(topo, g), hit: marketIds.has(String(g.id)) }))
      .filter((p) => p.d);
  }, [topo, marketIds]);

  const chooseRegion = (next: Region) => {
    setRegion(next);
    const first = EXPORT_MARKETS.find((m) => next === "all" ? m.id === "276" : m.region === next);
    if (first) setActiveId(first.id);
  };

  const visibleMarkets = EXPORT_MARKETS.filter((m) => region === "all" || m.region === region);

  return (
    <div className="overflow-hidden border border-white/10 bg-[#081b31] shadow-[0_24px_70px_rgba(0,0,0,0.22)]">
      <div className="flex flex-col gap-4 border-b border-white/10 px-5 py-4 sm:flex-row sm:items-center sm:justify-between md:px-7">
        <div className="flex items-center gap-3 text-xs tracking-[0.14em] text-[#d8bb65]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#d8bb65]" />
          {isEnglish ? "13 VERIFIED DESTINATIONS" : "13 个出口目的地"}
        </div>
        <div className="grid grid-cols-2 gap-1 sm:flex sm:max-w-full" role="group" aria-label={isEnglish ? "Map region" : "地图区域"}>
          {regions.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => chooseRegion(item.id)}
              aria-pressed={region === item.id}
              className={`min-h-11 shrink-0 cursor-pointer px-3 text-xs transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e2c675] ${region === item.id ? "bg-[#c9a227] font-semibold text-[#07182b]" : "text-white/65 hover:bg-white/5 hover:text-white"}`}
            >
              {isEnglish ? item.en : item.cn}
            </button>
          ))}
        </div>
      </div>

      <div className="relative bg-[#0a2039]">
        <svg viewBox={REGION_VIEWS[region]} className="block aspect-[2/1] w-full transition-all duration-200" role="img" aria-label={isEnglish ? "Flat map of export destinations" : "出口目的地平面地图"}>
          <defs>
            <pattern id="map-grid" width="83.333" height="83.333" patternUnits="userSpaceOnUse">
              <path d="M 83.333 0 L 0 0 0 83.333" fill="none" stroke="#94b5cc" strokeOpacity="0.075" strokeWidth="0.65" />
            </pattern>
            <filter id="market-glow" x="-100%" y="-100%" width="300%" height="300%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
            </filter>
          </defs>
          <rect width="1000" height="500" fill="url(#map-grid)" />
          {paths.map((p, index) => (
            <path
              key={`${p.id}-${index}`}
              d={p.d}
              fill={p.hit ? (activeId === p.id ? "#e7c665" : "#c9a227") : "#294158"}
              stroke={p.hit ? "#f0d47d" : "#466078"}
              strokeWidth={p.hit ? 0.8 : 0.55}
              vectorEffect="non-scaling-stroke"
              opacity={p.hit ? 1 : 0.72}
              onClick={() => p.hit && setActiveId(p.id)}
              className={p.hit ? "cursor-pointer transition-[fill] duration-200 hover:fill-[#e7c665]" : undefined}
            >
              {p.hit && <title>{nameOf(EXPORT_MARKETS.find((m) => m.id === p.id)!)}</title>}
            </path>
          ))}
          {visibleMarkets.map((m) => {
            const [x, y] = project(m.point[0], m.point[1]);
            const [rawDx, rawDy] = LABEL_OFFSETS[m.id] ?? [0, -14];
            const zoom = REGION_ZOOM[region];
            const dx = rawDx / zoom, dy = rawDy / zoom;
            const selected = activeId === m.id;
            return (
              <g key={`marker-${m.id}`} transform={`translate(${x} ${y})`} className="pointer-events-none">
                <circle r={(selected ? 10 : 6) / zoom} fill="#c9a227" opacity={selected ? 0.2 : 0.12} />
                <circle r={(selected ? 3.8 : 2.5) / zoom} fill={selected ? "#fff1b8" : "#f0cf72"} />
                {(region !== "all" || ["840", "826", "276", "250", "392", "360"].includes(m.id)) && (
                  <text x={dx} y={dy} textAnchor="middle" fill={selected ? "#fff4cd" : "#eee6cf"} fontSize={11 / zoom} fontWeight={selected ? 650 : 500} letterSpacing={0.3 / zoom}>
                    {nameOf(m)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        {!topo && !failed && <div className="absolute inset-0 flex items-center justify-center text-sm text-white/60">{isEnglish ? "Loading map…" : "地图加载中…"}</div>}
        {failed && <div className="absolute inset-0 flex items-center justify-center text-sm text-white/70">{isEnglish ? "Destinations are listed below." : "出口目的地请见下方列表。"}</div>}
        <div className="pointer-events-none absolute bottom-4 left-5 hidden items-center gap-2 text-[10px] uppercase tracking-[0.2em] text-white/45 sm:flex">
          <span className="h-px w-8 bg-[#c9a227]/70" /> Pashijia export network
        </div>
      </div>

      <div className="grid border-t border-white/10 md:grid-cols-[1fr_1.45fr]">
        <div className="flex min-h-28 flex-col justify-center border-b border-white/10 px-5 py-5 md:border-b-0 md:border-r md:px-7" aria-live="polite">
          <div className="text-[10px] uppercase tracking-[0.22em] text-white/45">{isEnglish ? "Selected destination" : "当前目的地"}</div>
          <div className="mt-1.5 font-serif-display text-xl font-semibold text-[#f0d47d]">{nameOf(active)}</div>
          <div className="mt-1 text-xs leading-5 text-white/60">{isEnglish ? "Export documentation available for verification" : "历史出口凭证可供查验"}</div>
        </div>
        <div className="flex flex-wrap content-center gap-x-1 gap-y-1 px-3 py-4 md:px-5">
          {visibleMarkets.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setActiveId(m.id)}
              aria-pressed={activeId === m.id}
              className={`min-h-11 cursor-pointer px-3 text-xs transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#e2c675] ${activeId === m.id ? "bg-white/10 font-medium text-[#f0d47d]" : "text-white/65 hover:bg-white/5 hover:text-white"}`}
            >
              {nameOf(m)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
