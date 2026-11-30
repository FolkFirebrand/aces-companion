import { TABLE, type DoorFacing, type MapColor, type Scenario } from '@/lib/wolfnet/scenarios'

const FILL: Record<MapColor, string> = {
  blue: '#5b9bd5',
  red: '#e0685a',
  neutral: '#c3c8bb',
  orange: '#e8a04a',
  purple: '#a98bd6',
  green: '#7fc97f',
}

const DOOR_ANGLE: Record<DoorFacing, number> = { right: 0, down: 90, left: 180, up: 270 }

const { width: W, depth: D, deployment: DZ } = TABLE

/** A 3" bunker: its side's colour, with the wedge and door on the side it faces. */
function Bunker({ x, y, color, door }: { x: number; y: number; color: 'blue' | 'red'; door: DoorFacing }) {
  const r = 1.5
  return (
    <g transform={`translate(${x} ${y}) rotate(${DOOR_ANGLE[door]})`}>
      <circle r={r} fill={FILL[color]} stroke="#0f1613" strokeWidth={0.15} />
      <path d={`M 0 ${-r} A ${r} ${r} 0 0 1 0 ${r} Z`} fill="#e6e2d3" />
      <line x1={0.35} y1={-0.8} x2={0.35} y2={0.8} stroke="#e9d66b" strokeWidth={0.4} />
      <circle r={r} fill="none" stroke="#0f1613" strokeWidth={0.15} />
    </g>
  )
}

/** The scenario's table from above: blue home edge at the top, red at the bottom, templates where they go. */
export function ScenarioMap({ scenario, className }: { scenario: Scenario; className?: string }) {
  return (
    <figure className={className} style={{ margin: 0 }}>
      <svg viewBox={`-1 -1 ${W + 2} ${D + 2}`} role="img" aria-label={`Map for ${scenario.name}: a 36 by 42 inch table, blue home edge at the top, red at the bottom`}
        className="block w-full h-auto font-label">
        <rect x={0} y={0} width={W} height={D} fill="#2c3a34" stroke="#3b4b43" strokeWidth={0.3} />
        <rect x={0} y={0} width={W} height={DZ} fill={FILL.blue} opacity={0.35} />
        <rect x={0} y={D - DZ} width={W} height={DZ} fill={FILL.red} opacity={0.35} />
        <text x={W / 2} y={1.35} textAnchor="middle" fontSize={1.1} fill="#e6e2d3">BLUE HOME EDGE</text>
        <text x={W / 2} y={D - 0.65} textAnchor="middle" fontSize={1.1} fill="#e6e2d3">RED HOME EDGE</text>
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
        {scenario.map.length === 0 && (
          <text x={W / 2} y={D / 2 - 1} textAnchor="middle" fontSize={1.4} fill="#c3c8bb">No templates at the start</text>
        )}
      </svg>
      <figcaption className="mt-1 text-[11px] leading-tight text-text-muted">
        36&quot; wide × 42&quot; deep. Dashed lines are the centre lines; the tinted bands are the 2&quot; deployment zones.
      </figcaption>
    </figure>
  )
}
