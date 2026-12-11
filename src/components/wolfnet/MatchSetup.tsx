'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useWolfnetStore } from '@/store/wolfnet'
import { newMatchCode } from '@/lib/wolfnet/codes'
import { SCENARIOS, rollScenario } from '@/lib/wolfnet/scenarios'
import { forceLimits, forcePv } from '@/lib/wolfnet/rules'
import type { MatchRole } from '@/lib/wolfnet/types'
import { FileHeader, PageBody } from '@/components/dossier/FileHeader'
import { DossierButton, dossierButtonClass } from '@/components/dossier/DossierButton'
import { StatusTag } from '@/components/dossier/StatusTag'
import { Field, Section, Select, TextInput } from '@/components/sortie/fields'
import { ScenarioDetails } from './ScenarioDetails'
import { DeploymentTotals } from './DeploymentPicker'
import { cn } from '@/lib/utils'

/**
 * Before a match: the host picks the scenario and whether it's a one-off game; both pick a force. In a tournament
 * match the 250 PV each deploys is picked in setup; in a one-off the whole list is deployed.
 */
export function MatchSetup({ role, code }: { role: MatchRole; code?: string }) {
  const router = useRouter()
  const { forces, match, playerName, setPlayerName, startMatch } = useWolfnetStore()
  const [forceId, setForceId] = useState(forces[0]?.id ?? '')
  const force = forces.find(f => f.id === forceId)
  const [scenario, setScenario] = useState<number | null>(null)
  const [includeBeta, setIncludeBeta] = useState(false)
  const [oneOff, setOneOff] = useState(!!forces[0]?.oneOff)
  const [expanded, setExpanded] = useState<number | null>(null)

  const host = role === 'host'

  // Picking a scenario opens its map and setup; tapping the picked one again folds it away.
  function chooseScenario(number: number) {
    setExpanded(scenario === number && expanded === number ? null : number)
    setScenario(number)
  }

  // A one-off force is made for one-off games, so picking one ticks the box; it can still be unticked.
  function chooseForce(id: string) {
    setForceId(id)
    if (forces.find(f => f.id === id)?.oneOff) setOneOff(true)
  }

  function start() {
    if (!force) return
    const matchCode = host ? newMatchCode() : code!
    if (startMatch({ code: matchCode, role, forceId: force.id, scenario, oneOff })) router.push('/wolfnet/match')
  }

  return (
    <>
      <FileHeader label={host ? 'Wolfnet 350 · Host a match' : `Wolfnet 350 · Join match ${code}`} title={host ? 'Start a Match' : 'Join a Match'}
        summary={host ? 'Choose the scenario and your force. Your opponent joins with the code you get next.' : 'Choose your force; the host has chosen the scenario.'} />
      <PageBody>
        {match && (
          <p className="m-0 p-3 bg-surface border border-danger text-sm">
            This replaces the match in progress (code {match.code}). <Link href="/wolfnet/match" className="text-result underline">Back to it</Link>
          </p>
        )}

        <Field id="wn-setup-player" label="Player name">
          <TextInput id="wn-setup-player" value={playerName} onChange={setPlayerName} placeholder="Your name or callsign" />
        </Field>

        {host && (
          <Section title="Game">
            <label className="flex items-start gap-2 text-sm min-h-touch">
              <input type="checkbox" checked={oneOff} onChange={e => setOneOff(e.target.checked)} className="size-5 mt-0.5 accent-[var(--color-active)]" />
              <span className="flex flex-col">
                <span className="font-label font-bold">One-off game</span>
                <span className="text-text-secondary">Each player brings a single 250 PV list and deploys all of it. No 350 PV force or secret pick.</span>
              </span>
            </label>
          </Section>
        )}

        {host && (
          <Section title="Scenario">
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-sm min-h-touch">
                <input type="checkbox" checked={includeBeta} onChange={e => setIncludeBeta(e.target.checked)} className="size-5 accent-[var(--color-active)]" />
                Include beta scenarios (9, 10)
              </label>
              <DossierButton variant="secondary" onClick={() => { const rolled = rollScenario(includeBeta); setScenario(rolled); setExpanded(rolled) }}>Roll D10</DossierButton>
            </div>
            <div className="grid gap-1.5 sm:grid-cols-2" role="radiogroup" aria-label="Scenario">
              {SCENARIOS.filter(s => includeBeta || !s.beta || scenario === s.number).map(s => {
                const open = expanded === s.number
                return (
                  <div key={s.number} className={cn('flex flex-col border-2', open && 'sm:col-span-2', scenario === s.number ? 'border-active bg-surface-raised' : 'border-line bg-surface')}>
                    <button type="button" role="radio" aria-checked={scenario === s.number} onClick={() => chooseScenario(s.number)}
                      className="min-h-touch px-3 py-2 flex items-center gap-3 text-left">
                      <span className="w-6 font-mono font-bold text-result">{s.number}</span>
                      <span className="flex-1 flex flex-col">
                        <span className="font-label font-bold">{s.name}</span>
                        {!open && <span className="text-xs text-text-secondary">{s.objective}</span>}
                      </span>
                      {s.beta && <StatusTag tone="neutral">Beta</StatusTag>}
                      <span className="field-label text-text-muted" aria-hidden="true">{open ? '▲' : '▼'}</span>
                    </button>
                    {open && <div className="px-3 pb-3 pt-1 border-t border-line"><ScenarioDetails scenario={s} /></div>}
                  </div>
                )
              })}
            </div>
          </Section>
        )}

        <Section title="Your force">
          {forces.length === 0 ? (
            <p className="m-0 text-sm">You have no forces on this device yet. <Link href="/wolfnet" className="text-result underline">Build one first</Link>.</p>
          ) : (
            <>
              <Field id="wn-setup-force" label="Force">
                <Select id="wn-setup-force" value={forceId} onChange={chooseForce}>
                  {forces.map(f => <option key={f.id} value={f.id}>{f.name || 'Unnamed force'}{f.oneOff ? ' (one-off, 250 PV)' : ''}</option>)}
                </Select>
              </Field>
              {force && (host && oneOff ? (
                <>
                  <p className="m-0 text-sm text-text-secondary">One-off game: you deploy this whole list.</p>
                  <DeploymentTotals force={force} pick={{ unitIds: force.units.map(u => u.id), artilleryIds: force.artillery.map(a => a.id) }} />
                </>
              ) : (
                <p className="m-0 text-sm text-text-secondary">
                  {force.units.length} unit{force.units.length === 1 ? '' : 's'} · {forcePv(force.units, force.artillery)}/{forceLimits(force).pv} PV.
                  {' '}{host
                    ? 'In setup you swap force lists with your opponent, then pick the 250 PV you deploy in secret.'
                    : 'In setup you swap force lists with your opponent. In a tournament match you then pick the 250 PV you deploy in secret; in a one-off game you deploy the whole list.'}
                </p>
              ))}
            </>
          )}
        </Section>

        <div className="flex flex-wrap gap-2">
          <DossierButton variant="primary" className="sm:max-w-xs" disabled={!force || force.units.length === 0 || (host && scenario === null)} onClick={start}>
            {host ? 'Start match' : 'Join match'}
          </DossierButton>
          <Link href="/wolfnet" className={dossierButtonClass('secondary')}>Cancel</Link>
        </div>
        {host && scenario === null && <p className="m-0 text-xs text-text-muted">Choose or roll a scenario to start.</p>}
      </PageBody>
    </>
  )
}
