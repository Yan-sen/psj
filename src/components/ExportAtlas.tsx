import { useEffect, useMemo, useRef, useState } from 'react'
import { geoNaturalEarth1, geoPath, geoGraticule10 } from 'd3-geo'
import { feature } from 'topojson-client'
import { RotateCcw, Globe2, FileCheck2 } from 'lucide-react'
import type { Feature, FeatureCollection, Geometry } from 'geojson'
import type { Topology, GeometryCollection } from 'topojson-specification'
import { useLang } from '@/i18n'
import './ExportAtlas.css'

type Country = Feature<Geometry, { name: string }>
type View = { x: number; y: number; k: number }
const WIDTH = 1100
const HEIGHT = 610

const MARKETS = [
  { id: '158', name: 'Taiwan', cn: '台湾', en: 'Taiwan', regionCn: '东亚地区', regionEn: 'East Asia' },
  { id: '344', name: 'Hong Kong', cn: '香港', en: 'Hong Kong', regionCn: '东亚地区', regionEn: 'East Asia' },
  { id: '410', name: 'South Korea', cn: '韩国', en: 'South Korea', regionCn: '东亚地区', regionEn: 'East Asia' },
  { id: '392', name: 'Japan', cn: '日本', en: 'Japan', regionCn: '东亚地区', regionEn: 'East Asia' },
  { id: '276', name: 'Germany', cn: '德国', en: 'Germany', regionCn: '欧洲地区', regionEn: 'Europe' },
  { id: '826', name: 'United Kingdom', cn: '英国', en: 'United Kingdom', regionCn: '欧洲地区', regionEn: 'Europe' },
  { id: '840', name: 'United States of America', cn: '美国', en: 'United States', regionCn: '北美地区', regionEn: 'North America' },
  { id: '203', name: 'Czechia', cn: '捷克', en: 'Czechia', regionCn: '欧洲地区', regionEn: 'Europe' },
  { id: '56', name: 'Belgium', cn: '比利时', en: 'Belgium', regionCn: '欧洲地区', regionEn: 'Europe' },
  { id: '528', name: 'Netherlands', cn: '荷兰', en: 'Netherlands', regionCn: '欧洲地区', regionEn: 'Europe' },
  { id: '250', name: 'France', cn: '法国', en: 'France', regionCn: '欧洲地区', regionEn: 'Europe' },
  { id: '360', name: 'Indonesia', cn: '印度尼西亚', en: 'Indonesia', regionCn: '东南亚地区', regionEn: 'Southeast Asia' },
  { id: '784', name: 'United Arab Emirates', cn: '阿联酋', en: 'United Arab Emirates', regionCn: '中东地区', regionEn: 'Middle East' },
  { id: '124', name: 'Canada', cn: '加拿大', en: 'Canada', regionCn: '北美地区', regionEn: 'North America' },
  { id: '752', name: 'Sweden', cn: '瑞典', en: 'Sweden', regionCn: '欧洲地区', regionEn: 'Europe' },
  { id: '643', name: 'Russia', cn: '俄罗斯', en: 'Russia', regionCn: '欧洲 / 亚洲', regionEn: 'Europe / Asia' },
  { id: '804', name: 'Ukraine', cn: '乌克兰', en: 'Ukraine', regionCn: '欧洲地区', regionEn: 'Europe' },
  { id: '458', name: 'Malaysia', cn: '马来西亚', en: 'Malaysia', regionCn: '东南亚地区', regionEn: 'Southeast Asia' },
  { id: '704', name: 'Vietnam', cn: '越南', en: 'Vietnam', regionCn: '东南亚地区', regionEn: 'Southeast Asia' },
  { id: '356', name: 'India', cn: '印度', en: 'India', regionCn: '南亚地区', regionEn: 'South Asia' },
  { id: '702', name: 'Singapore', cn: '新加坡', en: 'Singapore', regionCn: '东南亚地区', regionEn: 'Southeast Asia' },
] as const

export default function ExportAtlas() {
  const { lang } = useLang()
  const en = lang === 'en'
  const [countries, setCountries] = useState<Country[]>([])
  const [hovered, setHovered] = useState<Country | null>(null)
  const [selected, setSelected] = useState<Country | null>(null)
  const [view, setView] = useState<View>({ x: 0, y: 0, k: 1 })
  const [pointer, setPointer] = useState({ x: 0, y: 0 })
  const [loaded, setLoaded] = useState(false)
  const svgRef = useRef<SVGSVGElement>(null)
  const drag = useRef<{ x: number; y: number; view: View } | null>(null)
  const ids = useMemo(() => new Set<string>(MARKETS.map(m => m.id)), [])

  useEffect(() => {
    const controller = new AbortController()
    fetch('/countries-50m.json', { signal: controller.signal })
      .then(r => { if (!r.ok) throw new Error('Map data unavailable'); return r.json() })
      .then((topology: Topology) => {
        const collection = feature(topology, topology.objects.countries as GeometryCollection) as unknown as FeatureCollection<Geometry, { name: string }>
        setCountries(collection.features.filter(c => c.properties.name !== 'Antarctica'))
        setLoaded(true)
      })
      .catch(() => {})
    return () => controller.abort()
  }, [])

  const projection = useMemo(() => geoNaturalEarth1().fitExtent([[30, 20], [WIDTH - 30, HEIGHT - 20]], { type: 'Sphere' } as never), [])
  const path = useMemo(() => geoPath(projection), [projection])
  const graticule = useMemo(() => path(geoGraticule10()) || '', [path])
  const sphere = useMemo(() => path({ type: 'Sphere' } as never) || '', [path])
  const active = hovered || selected
  const marketFor = (country?: Country | null) => MARKETS.find(m => m.id === String(country?.id))
  const activeMarket = marketFor(active)
  const marketName = (m?: typeof MARKETS[number]) => m ? (en ? m.en : m.cn) : (en ? 'Explore our destinations' : '探索出口目的地')
  const isMarket = (country: Country) => ids.has(String(country.id))
  const reset = () => { setView({ x: 0, y: 0, k: 1 }); setSelected(null); setHovered(null) }

  const updatePointer = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = svgRef.current!.getBoundingClientRect()
    const px = (e.clientX - rect.left) * WIDTH / rect.width
    const py = (e.clientY - rect.top) * HEIGHT / rect.height
    setPointer({ x: px, y: py })
    if (drag.current) setView({ ...drag.current.view, x: drag.current.view.x + px - drag.current.x, y: drag.current.view.y + py - drag.current.y })
  }

  return (
    <div className="export-atlas">
      <div className="export-atlas-heading">
        <div>
          <p className="atlas-eyebrow">PASHIJIA · GLOBAL REACH</p>
          <h2>{en ? 'From China to the World' : '从中国，走向世界'}<span>.</span></h2>
          <p>{en ? 'Explore the countries and regions where our captive-bred reptiles have found new homes.' : '探索我们的繁育爬宠已经抵达的国家和地区，每一次交付都有完整出口文件支持。'}</p>
        </div>
      </div>

      <div className="atlas-main">
        <div className="atlas-map-frame">
          <div className="atlas-map-meta"><span>21 {en ? 'DESTINATIONS' : '个国家与地区'}</span></div>
          <svg ref={svgRef} className="atlas-world-map" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={en ? 'Interactive export destinations map' : '交互式出口目的地地图'}
            onPointerMove={updatePointer}
            onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); const rect = e.currentTarget.getBoundingClientRect(); drag.current = { x: (e.clientX - rect.left) * WIDTH / rect.width, y: (e.clientY - rect.top) * HEIGHT / rect.height, view } }}
            onPointerUp={() => { drag.current = null }} onPointerLeave={() => { drag.current = null; setHovered(null) }}>
            <defs>
              <radialGradient id="atlas-ocean" cx="50%" cy="45%" r="65%"><stop offset="0%" stopColor="#102943" /><stop offset="100%" stopColor="#06162d" /></radialGradient>
              <filter id="atlas-glow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="5" result="blur" /><feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
              <pattern id="atlas-grid" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M 32 0 L 0 0 0 32" fill="none" stroke="#6f8ca8" strokeOpacity=".08" strokeWidth=".6" /></pattern>
            </defs>
            <rect width={WIDTH} height={HEIGHT} fill="url(#atlas-grid)" />
            <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`} className="atlas-viewport">
              <path d={sphere} className="atlas-sphere" /><path d={graticule} className="atlas-graticule" />
              {countries.map((c, index) => <path key={`${String(c.id)}-${index}`} d={path(c) || ''} className={`atlas-country ${isMarket(c) ? 'market' : ''} ${selected?.id === c.id ? 'selected' : ''}`}
                onPointerEnter={() => isMarket(c) && setHovered(c)} onPointerLeave={() => setHovered(null)}
                onClick={e => { e.stopPropagation(); if (isMarket(c)) { setSelected(c); setHovered(c) } }} />)}
              {hovered && <path d={path(hovered) || ''} className="atlas-country-active" filter="url(#atlas-glow)" />}
              {hovered && <circle cx={path.centroid(hovered)[0]} cy={path.centroid(hovered)[1]} r={3.5 / view.k} className="atlas-pulse" />}
            </g>
          </svg>
          {!loaded && <div className="atlas-loading"><span />{en ? 'Drawing world boundaries…' : '正在绘制世界边界…'}</div>}
          {activeMarket && <div className="atlas-tooltip" style={{ left: `${Math.min(82, Math.max(5, pointer.x / WIDTH * 100 + 2))}%`, top: `${Math.min(76, Math.max(10, pointer.y / HEIGHT * 100 - 12))}%` }}><span>{marketName(activeMarket)}</span><small>{activeMarket.en}</small></div>}
          <div className="atlas-controls">
            <button onClick={reset} aria-label={en ? 'Reset map' : '重置地图'}><RotateCcw size={17} /></button>
          </div>

        </div>

        <aside className="atlas-info">
          <div className="atlas-panel-top"><span>{en ? 'EXPORT DESTINATION' : '出口目的地'}</span><span>01 — 21</span></div>
          <div className="atlas-country-display"><span className="atlas-code">{activeMarket?.id || '000'}</span><Globe2 size={24} /><h3>{marketName(activeMarket)}</h3><p>{activeMarket?.en || 'PASHIJIA EXPORT NETWORK'}</p></div>
          <div className="atlas-data">
            <div><span>{en ? 'Region' : '所属区域'}</span><strong>{activeMarket ? (en ? activeMarket.regionEn : activeMarket.regionCn) : (en ? 'Global reach' : '全球出口网络')}</strong></div>
            <div><span>{en ? 'Status' : '出口状态'}</span><strong className="gold">{en ? 'Export record available' : '已有出口记录'}</strong></div>
            <div><span>{en ? 'Documentation' : '出口文件'}</span><strong>{en ? 'Available for verification' : '历史凭证可供查验'}</strong></div>
          </div>
          <div className="atlas-panel-footer"><FileCheck2 size={17} /><span>{en ? 'CITES · Health Certificate · Air Waybill' : 'CITES 许可证 · 健康证明 · 空运单'}</span></div>
        </aside>
      </div>

    </div>
  )
}
