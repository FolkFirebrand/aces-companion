'use client'

import { useWolfnetStore } from '@/store/wolfnet'
import {
  BUNKER_CLEARANCE, PLACEMENT_RULES, TERRAIN_PIECES, TERRAIN_TYPES, colorName, matchColors, nextToPlace, pieceOwner,
  piecesPlaced, sideSetup, terrainOrder, terrainRoll, type TerrainCategory, type Who,
} from '@/lib/wolfnet/setup'
import { placements, type Scenario } from '@/lib/wolfnet/scenarios'
import type { SideColor, WnMatch } from '@/lib/wolfnet/types'
import { DossierButton } from '@/components/dossier/DossierButton'
import { ScenarioMap, SIDE_FILL } from './ScenarioMap'
import { cn } from '@/lib/utils'

/** A tick in a side's colour. Without `onToggle` it only shows what that side ticked. */
function SideTick({ color, checked, label, onToggle, disabled = false }: {
  color: SideColor
  checked: boolean
  label: string
  onToggle?: () => void
  disabled?: boolean
}) {
  const box = (
    <span className="size-7 shrink-0 grid place-items-center border-2 font-bold text-[#0f1613]"
      style={{ borderColor: SIDE_FILL[color], background: checked ? SIDE_FILL[color] : 'transparent' }} aria-hidden="true">
      {checked ? '✓' : ''}
    </span>
  )
  if (!onToggle) return <span role="img" aria-label={`${label}: ${checked ? 'done' : 'not yet'}`} className="inline-flex">{box}</span>
  return (
    <button type="button" role="checkbox" aria-checked={checked} aria-label={label} disabled={disabled} onClick={onToggle}
      className={cn('min-h-touch min-w-touch grid place-items-center disabled:cursor-not-allowed', !checked && 'disabled:opacity-40')}>
      {box}
    </button>
  )
}

function Step({ n, title, done, children }: { n: number; title: string; done: boolean; children: React.ReactNode }) {
  return (
    <section className={cn('flex flex-col gap-2 p-3 border-2 bg-surface', done ? 'border-line' : 'border-active')}>
      <h3 className="m-0 flex items-center gap-2 text-base">
        <span className={cn('size-7 grid place-items-center font-mono font-bold text-sm', done ? 'bg-surface-raised text-text-secondary' : 'bg-active text-on-active')}>{done ? '✓' : n}</span>
        {title}
      </h3>
      {children}
    </section>
  )
}

/** Before Round 1: sides, templates, the Terrain Phase in the rules' order, then deployment. */
export function SetupPhase({ match, scenario }: { match: WnMatch; scenario: Scenario | undefined }) {
  const store = useWolfnetStore()
  const colors = matchColors(match)
  const color = (who: Who) => (who === 'me' ? colors.me : colors.opponent)
  const me = sideSetup(match.me)
  const opponent = sideSetup(match.opponent)
  const myName = match.me.playerName || 'You'
  const theirName = match.opponent?.playerName || 'Opponent'
  const name = (who: Who) => `${colorName(color(who))} (${who === 'me' ? myName : theirName})`

  const roll = terrainRoll(me, opponent)
  const order = terrainOrder(me, opponent)
  const placed = piecesPlaced(me, opponent)
  const next = nextToPlace(order, placed)
  const sidesLocked = me.roll !== null || opponent.roll !== null
  const host = match.role === 'host'

  const bothTicks = (mine: boolean, theirs: boolean, what: string, onToggle: (v: boolean) => void) => (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
      <span className="flex items-center gap-1 text-sm"><SideTick color={colors.me} checked={mine} label={`${what}, ${myName}`} onToggle={() => onToggle(!mine)} />{myName}</span>
      <span className="flex items-center gap-2 text-sm"><SideTick color={colors.opponent} checked={theirs} label={`${what}, ${theirName}`} />{match.opponent ? theirName : 'Opponent not joined yet'}</span>
    </div>
  )

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-0.5 px-1">
        <h2 className="m-0 text-lg text-active">Setup</h2>
        <p className="m-0 text-sm text-text-secondary">Work down the steps together. Each of you ticks your own boxes; your ticks show in your colour on both devices.</p>
      </div>

      <Step n={1} title="Sides and home edges" done={sidesLocked}>
        <p className="m-0 text-sm">
          You are <strong style={{ color: SIDE_FILL[colors.me] }}>{colorName(colors.me)}</strong>: your home edge is the {colors.me === 'blue' ? 'top' : 'bottom'} of the map.
          {' '}{match.opponent ? theirName : 'Your opponent'} is <strong style={{ color: SIDE_FILL[colors.opponent] }}>{colorName(colors.opponent)}</strong>.
        </p>
        {host && !sidesLocked && (
          <DossierButton variant="secondary" className="self-start" onClick={() => store.setHostColor(colors.me === 'blue' ? 'red' : 'blue')}>
            Swap: I&apos;ll be {colorName(colors.opponent)}
          </DossierButton>
        )}
        {!host && !sidesLocked && <p className="m-0 text-xs text-text-muted">The host picks colours; they can swap until the terrain roll.</p>}
      </Step>

      <Step n={2} title="Place the scenario's templates" done={me.templatesPlaced && opponent.templatesPlaced}>
        {scenario && (
          <div className="grid gap-3 sm:grid-cols-[minmax(0,18rem)_1fr] text-sm">
            <ScenarioMap scenario={scenario} />
            <div className="flex flex-col gap-1">
              <span className="field-label text-text-secondary">{scenario.name}: components</span>
              <ul className="m-0 pl-4">{scenario.components.map(c => <li key={c}>{c}</li>)}</ul>
              {scenario.map.length > 0 && (
                <>
                  <span className="field-label text-text-secondary pt-1">Placement (to each template&apos;s centre)</span>
                  <ul className="m-0 pl-4">{placements(scenario).map(p => <li key={p}>{p}</li>)}</ul>
                </>
              )}
            </div>
          </div>
        )}
        {bothTicks(me.templatesPlaced, opponent.templatesPlaced, 'Templates placed', store.setTemplatesPlaced)}
      </Step>

      <Step n={3} title="Terrain Phase initiative" done={order !== null}>
        <p className="m-0 text-sm">Each player rolls 2D6. The higher roll picks one: <strong>place the first terrain piece</strong>, or <strong>win initiative in Round 1</strong>. The other player gets the other.</p>
        <div className="grid grid-cols-2 gap-2">
          {(['me', 'opponent'] as Who[]).map(who => {
            const r = (who === 'me' ? me : opponent).roll
            const current = r && r.attempt === roll.attempt
            return (
              <div key={who} className="flex flex-col gap-1 p-2 bg-surface-deep border-2" style={{ borderColor: SIDE_FILL[color(who)] }}>
                <span className="field-label text-text-secondary truncate">{name(who)}</span>
                <span className="font-mono font-bold text-[28px] leading-none text-result">{current ? r.value : '–'}</span>
              </div>
            )
          })}
        </div>
        {roll.state !== 'won' && (
          <div className="flex flex-wrap items-center gap-2">
            <DossierButton variant="primary" className="w-auto px-4" onClick={() => store.rollTerrain(2 + Math.floor(Math.random() * 6) + Math.floor(Math.random() * 6))}>
              {roll.state === 'tie' ? 'Tie: roll again' : 'Roll 2D6'}
            </DossierButton>
            <label className="flex items-center gap-2 text-sm">
              or enter your dice
              <select aria-label="Your 2D6 roll" value="" onChange={e => e.target.value && store.rollTerrain(Number(e.target.value))}
                className="h-touch bg-surface-deep border border-line px-2 text-text-primary">
                <option value="">–</option>
                {Array.from({ length: 11 }, (_, i) => i + 2).map(v => <option key={v} value={v}>{v}</option>)}
              </select>
            </label>
          </div>
        )}
        {roll.state === 'tie' && <p className="m-0 text-sm text-result">Tied. Both roll again.</p>}
        {roll.state === 'rolling' && me.roll?.attempt === roll.attempt && <p className="m-0 text-sm text-text-secondary">Waiting for {theirName}&apos;s roll.</p>}
        {roll.state === 'won' && !order && (roll.winner === 'me' ? (
          <div className="flex flex-col gap-2">
            <p className="m-0 text-sm text-result">You won the roll. Choose:</p>
            <div className="flex flex-wrap gap-2">
              <DossierButton variant="primary" className="w-auto px-4" onClick={() => store.chooseTerrainOption('place-first')}>Place the first terrain</DossierButton>
              <DossierButton variant="primary" className="w-auto px-4" onClick={() => store.chooseTerrainOption('round-one')}>Win Round 1 initiative</DossierButton>
            </div>
          </div>
        ) : <p className="m-0 text-sm text-text-secondary">{name('opponent')} won the roll and is choosing.</p>)}
        {order && (
          <p className="m-0 text-sm">
            <strong style={{ color: SIDE_FILL[color(order.placesFirst)] }}>{name(order.placesFirst)}</strong> places the first terrain piece.
            {' '}<strong style={{ color: SIDE_FILL[color(order.roundOne)] }}>{name(order.roundOne)}</strong> wins initiative in Round 1.
          </p>
        )}
      </Step>

      <Step n={4} title={`Place terrain · ${placed} of ${TERRAIN_PIECES.length}`} done={placed === TERRAIN_PIECES.length}>
        <p className="m-0 text-sm">Take turns placing one piece at a time until all ten are down. Tick each piece you place; your tick shows in your colour.</p>
        {next && (
          <p className="m-0 px-2 py-1.5 text-sm font-bold border-l-4 bg-surface-deep" style={{ borderColor: SIDE_FILL[color(next)] }}>
            Next to place: <span style={{ color: SIDE_FILL[color(next)] }}>{next === 'me' ? `you (${colorName(colors.me)})` : name('opponent')}</span>
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          {(['primary', 'secondary'] as TerrainCategory[]).map(category => (
            <div key={category} className="flex flex-col gap-1">
              <span className="field-label text-text-secondary">{TERRAIN_TYPES[category].name} terrain · {TERRAIN_TYPES[category].about}</span>
              <ul className="m-0 p-0 list-none bg-surface-deep border border-line">
                {TERRAIN_PIECES.filter(p => p.category === category).map(piece => {
                  const owner = pieceOwner(piece.id, me, opponent)
                  const pieceColor = owner ? color(owner) : colors.me
                  return (
                    <li key={piece.id} className="flex items-center gap-2 px-1 border-b border-line last:border-b-0">
                      <SideTick color={pieceColor} checked={owner !== null} label={`${piece.size} ${TERRAIN_TYPES[category].name.toLowerCase()} terrain, ${piece.inches} inches`}
                        onToggle={() => store.toggleTerrain(piece.id)} disabled={owner === 'opponent'} />
                      <span className="flex-1 font-label font-bold">{piece.size}</span>
                      <span className="font-mono text-text-secondary">{piece.inches}&quot;</span>
                      <span className="w-24 text-right text-xs" style={owner ? { color: SIDE_FILL[pieceColor] } : undefined}>
                        {owner ? `${colorName(pieceColor)} placed` : 'Not placed'}
                      </span>
                    </li>
                  )
                })}
              </ul>
              <details className="text-xs text-text-secondary">
                <summary className="cursor-pointer min-h-touch flex items-center field-label">Suggested {TERRAIN_TYPES[category].name.toLowerCase()} types</summary>
                <ul className="m-0 pl-4">{TERRAIN_TYPES[category].types.map(t => <li key={t}>{t}</li>)}</ul>
              </details>
            </div>
          ))}
        </div>
        <div className="flex flex-col gap-0.5 text-sm">
          <span className="field-label text-text-secondary">Placement rules</span>
          <ul className="m-0 pl-4">
            {PLACEMENT_RULES.map(r => <li key={r}>{r}</li>)}
            {scenario?.number === 1 && <li>{BUNKER_CLEARANCE}</li>}
          </ul>
          <p className="m-0 text-xs text-text-muted">Sizes are the recommended guide for fitting everything on the table.</p>
        </div>
      </Step>

      <Step n={5} title="Check the templates again" done={me.templatesChecked && opponent.templatesChecked}>
        <p className="m-0 text-sm">With all the terrain down, check every template is still where the map shows. Measure again for any on a hill.</p>
        {bothTicks(me.templatesChecked, opponent.templatesChecked, 'Templates checked', store.setTemplatesChecked)}
      </Step>

      <Step n={6} title="Deploy" done={false}>
        <ul className="m-0 pl-4 text-sm flex flex-col gap-0.5">
          <li>Roll for deployment. The loser places their first unit or units within 2&quot; of their home edge, then you alternate as for Front-Loaded Initiative until everything is down.</li>
          <li>As each unit is placed, announce Stealth, deliberate overheating and ECM/ECCM.</li>
          {scenario?.number === 7 && <li>Headhunter: name your two Command Units as you deploy (open a card and tap Command Unit).</li>}
          <li>Once everyone is deployed, both forces&apos; cards are open to view.</li>
        </ul>
        {order && (
          <p className="m-0 text-sm">Round 1 initiative goes to <strong style={{ color: SIDE_FILL[color(order.roundOne)] }}>{name(order.roundOne)}</strong>.</p>
        )}
        <DossierButton variant="primary" className="sm:max-w-xs" onClick={() => store.setSetupDone(true)}>Begin Round 1</DossierButton>
        {(placed < TERRAIN_PIECES.length || !order) && <p className="m-0 text-xs text-text-muted">You can begin before every box is ticked, e.g. if you set up the table without the app.</p>}
      </Step>
    </div>
  )
}
