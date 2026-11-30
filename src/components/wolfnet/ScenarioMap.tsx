import { TABLE, type DoorFacing, type MapColor, type MapDimension, type Scenario } from '@/lib/wolfnet/scenarios'

const FILL: Record<MapColor, string> = {
  blue: '#5b9bd5',
  red: '#e0685a',
  neutral: '#c3c8bb',
  orange: '#e8a04a',
  purple: '#a98bd6',
  green: '#7fc97f',
}

/** The two sides' colours, for anything marked as Blue's or Red's. */
export const SIDE_FILL = { blue: FILL.blue, red: FILL.red } as const

const DOOR_ANGLE: Record<DoorFacing, number> = { right: 0, down: 90, left: 180, up: 270 }

const { width: W, depth: D, deployment: DZ } = TABLE
/** Room around the table for the edge scale. */
const MARGIN = 2.6
const TICK_EVERY = 6
const DIM = '#e9d66b'

/** A measurement label: the length in inches on a dark pill, so it reads over templates and lines. */
function DimLabel({ x, y, text }: { x: number; y: number; text: string }) {
  const w = 0.75 * text.length + 0.7
  return (
    <g>
      <rect x={x - w / 2} y={y - 0.85} width={w} height={1.7} rx={0.35} fill="#0f1613" stroke={DIM} strokeWidth={0.1} />
      <text x={x} y={y + 0.48} textAnchor="middle" fontSize={1.35} fontWeight={700} fill={DIM}>{text}</text>
    </g>
  )
}

/** A chain of measurements: a line through the stops with end ticks, each gap labelled in inches. */
function Dimension({ dim }: { dim: MapDimension }) {
  const point = (along: number) => (dim.axis === 'x' ? { x: along, y: dim.at } : { x: dim.at, y: along })
  const first = point(dim.stops[0])
  const last = point(dim.stops[dim.stops.length - 1])
  return (
    <g>
      <line x1={first.x} y1={first.y} x2={last.x} y2={last.y} stroke={DIM} strokeWidth={0.12} />
      {dim.stops.map(stop => {
        const p = point(stop)
        return dim.axis === 'x'
          ? <line key={`t${stop}`} x1={p.x} y1={p.y - 0.6} x2={p.x} y2={p.y + 0.6} stroke={DIM} strokeWidth={0.16} />
          : <line key={`t${stop}`} x1={p.x - 0.6} y1={p.y} x2={p.x + 0.6} y2={p.y} stroke={DIM} strokeWidth={0.16} />
      })}
      {dim.stops.slice(1).map((stop, i) => {
        const from = dim.stops[i]
        const mid = point((from + stop) / 2)
        return <DimLabel key={`l${stop}`} x={mid.x} y={mid.y} text={`${stop - from}"`} />
      })}
    </g>
  )
}

/** Ticks every 6" along the top and left edges, numbered, for scale. */
function EdgeScale() {
  const across = Array.from({ length: W / TICK_EVERY + 1 }, (_, i) => i * TICK_EVERY)
  const down = Array.from({ length: D / TICK_EVERY + 1 }, (_, i) => i * TICK_EVERY)
  return (
    <g fill="#a9b2a6" fontSize={1.1}>
      {across.map(x => (
        <g key={`x${x}`}>
          <line x1={x} y1={-0.6} x2={x} y2={0} stroke="#a9b2a6" strokeWidth={0.12} />
          <text x={x} y={-0.9} textAnchor="middle">{x}</text>
        </g>
      ))}
      {down.map(y => (
        <g key={`y${y}`}>
          <line x1={-0.6} y1={y} x2={0} y2={y} stroke="#a9b2a6" strokeWidth={0.12} />
          <text x={-0.9} y={y + 0.4} textAnchor="end">{y}</text>
        </g>
      ))}
    </g>
  )
}

/** Bunker template proportions, as fractions of its radius: the door bar sits a quarter of the way out. */
const DOOR_OUT = 0.25
const WEDGE_EDGE = Math.SQRT1_2
/** How far past the template the line-of-sight rays are drawn, in inches. */
const LOS_REACH = 3.5

/**
 * A 3" bunker template, drawn facing right then turned to its door: the 1" tall round in its side's colour, and the
 * flattened 0" wedge, whose straight sides run out at 45° from the yellow door bar to the rim.
 */
function Bunker({ x, y, color, door, los }: { x: number; y: number; color: 'blue' | 'red'; door: DoorFacing; los?: true }) {
  const r = 1.5
  const d = r * DOOR_OUT
  const e = r * WEDGE_EDGE
  const ray = e + LOS_REACH * WEDGE_EDGE
  return (
    <g transform={`translate(${x} ${y}) rotate(${DOOR_ANGLE[door]})`}>
      {los && (
        <path d={`M ${e} ${-e} L ${ray} ${-ray} M ${e} ${e} L ${ray} ${ray}`} stroke={FILL[color]} strokeWidth={0.15} strokeDasharray="0.4 0.3" opacity={0.9} />
      )}
      <circle r={r} fill={FILL[color]} stroke="#0f1613" strokeWidth={0.15} />
      <path d={`M ${d} ${-d} L ${e} ${-e} A ${r} ${r} 0 0 1 ${e} ${e} L ${d} ${d} Z`} fill="#a9b2a6" stroke="#0f1613" strokeWidth={0.08} />
      <line x1={d} y1={-d - 0.05} x2={d} y2={d + 0.05} stroke="#e9d66b" strokeWidth={0.3} />
      <circle r={r} fill="none" stroke="#0f1613" strokeWidth={0.15} />
    </g>
  )
}

/** The scenario's table from above: blue home edge at the top, red at the bottom, templates where they go. */
export function ScenarioMap({ scenario, className }: { scenario: Scenario; className?: string }) {
  return (
    <figure className={className} style={{ margin: 0 }}>
      <svg viewBox={`${-MARGIN} ${-MARGIN} ${W + MARGIN + 0.5} ${D + MARGIN + 0.5}`} role="img" aria-label={`Map for ${scenario.name}: a 36 by 42 inch table, blue home edge at the top, red at the bottom`}
        className="block w-full h-auto font-label">
        <rect x={0} y={0} width={W} height={D} fill="#2c3a34" stroke="#3b4b43" strokeWidth={0.3} />
        <rect x={0} y={0} width={W} height={DZ} fill={FILL.blue} opacity={0.35} />
        <rect x={0} y={D - DZ} width={W} height={DZ} fill={FILL.red} opacity={0.35} />
        <text x={W - 1} y={1.35} textAnchor="end" fontSize={1.1} fill="#e6e2d3">BLUE HOME EDGE</text>
        <text x={W - 1} y={D - 0.65} textAnchor="end" fontSize={1.1} fill="#e6e2d3">RED HOME EDGE</text>
        <line x1={W / 2} y1={DZ} x2={W / 2} y2={D - DZ} stroke="#a9b2a6" strokeWidth={0.1} strokeDasharray="0.6 0.6" opacity={0.6} />
        <line x1={0} y1={D / 2} x2={W} y2={D / 2} stroke="#a9b2a6" strokeWidth={0.1} strokeDasharray="0.6 0.6" opacity={0.6} />

        {scenario.map.map((f, i) => {
          switch (f.kind) {
            case 'line':
              return <line key={i} x1={0} y1={f.y} x2={W} y2={f.y} stroke="#e6e2d3" strokeWidth={0.2} />
            case 'zone':
              return <text key={i} x={W / 2} y={f.y + 0.5} textAnchor="middle" fontSize={f.text.length > 2 ? 1.4 : 3} fontWeight={700} fill="#e6e2d3" opacity={0.85}>{f.text}</text>
            case 'bunker':
              return <Bunker key={i} {...f} />
            case 'oat':
              return (
                <g key={i}>
                  <circle cx={f.x} cy={f.y} r={f.diameter / 2} fill={FILL[f.color]} stroke="#0f1613" strokeWidth={0.15} />
                  {f.label && <text x={f.x} y={f.y + 0.45} textAnchor="middle" fontSize={1.2} fontWeight={700} fill="#0f1613">{f.label}</text>}
                </g>
              )
          }
        })}
        {scenario.dimensions.map((dim, i) => <Dimension key={i} dim={dim} />)}
        <EdgeScale />
        {scenario.map.length === 0 && (
          <text x={W / 2} y={D / 2 - 1} textAnchor="middle" fontSize={1.4} fill="#c3c8bb">No templates at the start</text>
        )}
      </svg>
      <figcaption className="mt-1 text-[11px] leading-tight text-text-muted">
        36&quot; wide × 42&quot; deep, numbered every 6&quot;. Yellow measurements run to the centre of each template. Bunkers show their grey 0&quot; wedge and yellow door{scenario.map.some(f => f.kind === 'bunker' && f.los) ? ', with dashed rays marking each door’s line-of-sight zone' : ''}. Dashed lines are the centre lines; the tinted bands are the 2&quot; deployment zones.
      </figcaption>
    </figure>
  )
}
