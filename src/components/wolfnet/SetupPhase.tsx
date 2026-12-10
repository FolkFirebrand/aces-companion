'use client'

import { useWolfnetStore } from '@/store/wolfnet'
import {
  BUNKER_CLEARANCE, PLACEMENT_RULES, TERRAIN_PIECES, TERRAIN_TYPES, colorName, matchColors, nextToPlace, pieceOwner,
  piecesPlaced, sideSetup, terrainOrder, terrainRoll, type TerrainCategory, type Who,
} from '@/lib/wolfnet/setup'
import { placements, type Scenario } from '@/lib/wolfnet/scenarios'
import { ARTILLERY, FORCE_PV, TYPE_NAMES, forcePv } from '@/lib/wolfnet/rules'
import type { SideColor, WnMatch, WnSide } from '@/lib/wolfnet/types'
import { DossierButton } from '@/components/dossier/DossierButton'
import { Select } from '@/components/sortie/fields'
import { DeploymentPicker, DeploymentTotals } from './DeploymentPicker'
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

/** A force list as the other player reads it: every unit with its Skill and PV, and any artillery. */
function ForceListView({ list }: { list: NonNullable<WnSide['forceList']> }) {
  return (
    <div className="flex flex-col gap-1 text-sm">
      <span className="field-label text-text-secondary">{list.units.length} units · {forcePv(list.units, list.artillery)}/{FORCE_PV} PV</span>
      <ul className="m-0 p-0 list-none bg-surface-deep border border-line">
        {list.units.map(u => (
          <li key={u.id} className="flex items-center gap-3 px-2 py-1 border-b border-line last:border-b-0">
            <span className="flex-1 min-w-0 flex flex-col">
              <span className="font-label font-bold truncate">{u.name}</span>
              <span className="text-xs text-text-secondary">{TYPE_NAMES[u.type]} · Skill {u.skill}</span>
            </span>
            <span className="font-mono font-bold text-active">{u.pv}</span>
          </li>
        ))}
        {list.artillery.map(a => (
          <li key={a.id} className="flex items-center gap-3 px-2 py-1 border-b border-line last:border-b-0">
            <span className="flex-1 min-w-0 font-label font-bold truncate">{ARTILLERY[a.kind].name}</span>
            <span className="font-mono font-bold text-active">{ARTILLERY[a.kind].pv}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Before Round 1: sides, force lists and the secret 250 PV pick, templates, the Terrain Phase, then deployment. */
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
  const list = match.me.forceList
  const pick = { unitIds: match.me.units.map(u => u.id), artilleryIds: match.me.artillery.map(a => a.id) }
  const savedLists = (match.deployments ?? []).filter(d => d.unitIds.length > 0)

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

      <Step n={1} title="Sides and home edges" done>
        <p className="m-0 text-sm">
          You are <strong style={{ color: SIDE_FILL[colors.me] }}>{colorName(colors.me)}</strong>: your home edge is the {colors.me === 'blue' ? 'top' : 'bottom'} of the map.
          {' '}{match.opponent ? theirName : 'Your opponent'} is <strong style={{ color: SIDE_FILL[colors.opponent] }}>{colorName(colors.opponent)}</strong>.
        </p>
      </Step>

      <Step n={2} title="Swap force lists" done={!!match.opponent?.forceList}>
        <p className="m-0 text-sm">Read your opponent&apos;s whole force. They can read yours the same way.</p>
        {match.opponent?.forceList
          ? <ForceListView list={match.opponent.forceList} />
          : <p className="m-0 text-sm text-text-secondary">{match.opponent ? `${theirName}'s app hasn't sent a force list. Swap lists by hand.` : 'Waiting for your opponent to join.'}</p>}
      </Step>

      {match.oneOff ? (
        <Step n={3} title="Your 250 PV list" done={me.locked && opponent.locked}>
          <p className="m-0 text-sm">One-off game: you each deploy your whole list, so there&apos;s nothing to pick.</p>
          {list && <DeploymentTotals force={list} pick={pick} />}
        </Step>
      ) : (
        <Step n={3} title="Pick your 250 PV in secret" done={me.locked && opponent.locked}>
          <p className="m-0 text-sm">Pick up to 250 PV and 10 units from your force. Your opponent can&apos;t see your pick until you&apos;ve both finished deploying.</p>
          {list && !me.locked && savedLists.length > 0 && (
            <label className="flex flex-wrap items-center gap-2 text-sm">
              Start from a saved deployment
              <Select id="wn-setup-saved" value="" className="w-auto min-w-[12rem]" onChange={id => {
                const saved = savedLists.find(d => d.id === id)
                if (saved) store.setDeployment(saved)
              }}>
                <option value="">–</option>
                {savedLists.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
              </Select>
            </label>
          )}
          {list && (me.locked
            ? <>
                <DeploymentTotals force={list} pick={pick} />
                <ul className="m-0 pl-4 text-sm">{match.me.units.map(u => <li key={u.id}>{u.name} · {u.pv} PV</li>)}{match.me.artillery.map(a => <li key={a.id}>{ARTILLERY[a.kind].name}</li>)}</ul>
              </>
            : <DeploymentPicker force={list} pick={pick} onChange={store.setDeployment} />)}
          <div className="flex flex-wrap items-center gap-3">
            {!me.locked
              ? <DossierButton variant="primary" className="w-auto px-4" disabled={pick.unitIds.length === 0} onClick={() => store.setLocked(true)}>Lock in my 250</DossierButton>
              : !me.done && !me.revealed && <DossierButton variant="secondary" className="w-auto px-4" onClick={() => store.setLocked(false)}>Change my pick</DossierButton>}
            <span className="text-sm text-text-secondary">
              {match.opponent ? `${theirName} ${opponent.locked ? 'has locked in.' : 'is still picking.'}` : 'Opponent not joined yet.'}
            </span>
          </div>
        </Step>
      )}

      <Step n={4} title="Place the scenario's templates" done={me.templatesPlaced && opponent.templatesPlaced}>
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

      <Step n={5} title="Terrain Phase initiative" done={order !== null}>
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

      <Step n={6} title={`Place terrain · ${placed} of ${TERRAIN_PIECES.length}`} done={placed === TERRAIN_PIECES.length}>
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

      <Step n={7} title="Check the templates again" done={me.templatesChecked && opponent.templatesChecked}>
        <p className="m-0 text-sm">With all the terrain down, check every template is still where the map shows. Measure again for any on a hill.</p>
        {bothTicks(me.templatesChecked, opponent.templatesChecked, 'Templates checked', store.setTemplatesChecked)}
      </Step>

      <Step n={8} title="Deploy" done={me.revealed}>
        <ul className="m-0 pl-4 text-sm flex flex-col gap-0.5">
          <li>Roll for deployment. The loser places their first unit or units within 2&quot; of their home edge, then you alternate as for Front-Loaded Initiative until everything is down.</li>
          <li>As each unit is placed, announce Stealth, deliberate overheating and ECM/ECCM.</li>
          {scenario?.number === 7 && <li>Headhunter: name two Command Units as you deploy. One must be your highest-PV deployed unit (your choice on a tie); neither may be CI or BA.</li>}
          <li>When you&apos;ve both finished deploying, tap Deployment done. Once you both have, each side&apos;s deployment is revealed and Round 1 begins.</li>
        </ul>
        {scenario?.number === 7 && match.me.units.length > 0 && (
          <ul className="m-0 p-0 list-none bg-surface-deep border border-line" aria-label="Command Units">
            {match.me.units.map(u => {
              const command = match.me.commandUnitIds.includes(u.id)
              return (
                <li key={u.id} className="flex items-center gap-3 px-2 border-b border-line last:border-b-0">
                  <span className="flex-1 min-w-0 truncate text-sm"><span className="font-label font-bold">{u.name}</span> · {u.pv} PV</span>
                  <button type="button" aria-pressed={command} onClick={() => store.toggleCommandUnit(u.id)}
                    className={cn('min-h-touch px-3 field-label border-2 my-1', command ? 'border-active bg-active text-on-active' : 'border-line text-text-secondary')}>
                    Command Unit
                  </button>
                </li>
              )
            })}
          </ul>
        )}
        {order && (
          <p className="m-0 text-sm">Round 1 initiative goes to <strong style={{ color: SIDE_FILL[color(order.roundOne)] }}>{name(order.roundOne)}</strong>.</p>
        )}
        {me.done && !me.revealed ? (
          <div className="flex flex-wrap items-center gap-3">
            <p className="m-0 text-sm text-result">Waiting for {theirName} to finish deploying.</p>
            <DossierButton variant="secondary" className="w-auto px-4" onClick={() => store.setSetupDone(false)}>Not done yet</DossierButton>
          </div>
        ) : (
          <DossierButton variant="primary" className="sm:max-w-xs" disabled={!me.locked} onClick={() => store.setSetupDone(true)}>
            {me.revealed ? 'Back to the cards' : 'Deployment done'}
          </DossierButton>
        )}
        {!me.locked && <p className="m-0 text-xs text-text-muted">Lock in your 250 PV first (step 3).</p>}
        {me.locked && !me.done && (placed < TERRAIN_PIECES.length || !order) && <p className="m-0 text-xs text-text-muted">You can finish before every box is ticked, e.g. if you set up the table without the app.</p>}
      </Step>
    </div>
  )
}
