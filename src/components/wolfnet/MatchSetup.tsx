'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useWolfnetStore } from '@/store/wolfnet'
import { newMatchCode } from '@/lib/wolfnet/codes'
import { SCENARIOS, rollScenario } from '@/lib/wolfnet/scenarios'
import { checkDeployment } from '@/lib/wolfnet/rules'
import type { MatchRole, SideColor } from '@/lib/wolfnet/types'
import { FileHeader, PageBody } from '@/components/dossier/FileHeader'
import { DossierButton, dossierButtonClass } from '@/components/dossier/DossierButton'
import { StatusTag } from '@/components/dossier/StatusTag'
import { Field, Section, Select, TextInput } from '@/components/sortie/fields'
import { DeploymentPicker, type DeploymentPick } from './DeploymentPicker'
import { ScenarioDetails } from './ScenarioDetails'
import { SIDE_FILL } from './ScenarioMap'
import { cn } from '@/lib/utils'

const CUSTOM = 'custom'

/** Before a match: the host picks the scenario; both pick a force and the 250 PV of it they deploy. */
export function MatchSetup({ role, code }: { role: MatchRole; code?: string }) {
  const router = useRouter()
  const { forces, match, playerName, setPlayerName, startMatch } = useWolfnetStore()
  const [forceId, setForceId] = useState(forces[0]?.id ?? '')
  const force = forces.find(f => f.id === forceId)
  const [deploymentId, setDeploymentId] = useState(force?.deployments[0]?.id ?? CUSTOM)
  const [custom, setCustom] = useState<DeploymentPick>({ unitIds: [], artilleryIds: [] })
  const [scenario, setScenario] = useState<number | null>(null)
  const [includeBeta, setIncludeBeta] = useState(false)
  const [expanded, setExpanded] = useState<number | null>(null)
  const [hostColor, setHostColor] = useState<SideColor>('blue')

  const saved = force?.deployments.find(d => d.id === deploymentId)
  const pick: DeploymentPick = saved ?? custom
  const problems = force ? checkDeployment(force, pick).problems : []
  const host = role === 'host'

  function chooseForce(id: string) {
    setForceId(id)
    setDeploymentId(forces.find(f => f.id === id)?.deployments[0]?.id ?? CUSTOM)
    setCustom({ unitIds: [], artilleryIds: [] })
  }

  // Picking a scenario opens its map and setup; tapping the picked one again folds it away.
  function chooseScenario(number: number) {
    setExpanded(scenario === number && expanded === number ? null : number)
    setScenario(number)
  }

  function start() {
    if (!force) return
    const matchCode = host ? newMatchCode() : code!
    if (startMatch({ code: matchCode, role, forceId: force.id, unitIds: pick.unitIds, artilleryIds: pick.artilleryIds, scenario, hostColor })) router.push('/wolfnet/match')
  }

  return (
    <>
      <FileHeader label={host ? 'Wolfnet 350 · Host a match' : `Wolfnet 350 · Join match ${code}`} title={host ? 'Start a Match' : 'Join a Match'}
        summary={host ? 'Choose the scenario and your deployment. Your opponent joins with the code you get next.' : 'Choose your deployment; the host has chosen the scenario.'} />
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

        {host && (
          <Section title="Your home edge">
            <p className="m-0 text-sm text-text-secondary">Sit down at the table first: whoever takes the blue edge is Blue, at the top of every scenario map. Your opponent gets the other colour.</p>
            <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="Your home edge">
              {(['blue', 'red'] as SideColor[]).map(color => (
                <button key={color} type="button" role="radio" aria-checked={hostColor === color} onClick={() => setHostColor(color)}
                  className={cn('min-h-touch px-3 py-2 flex items-center gap-2 border-2 font-label font-bold', hostColor === color ? 'border-active bg-surface-raised' : 'border-line bg-surface')}>
                  <span className="size-4 rounded-full" style={{ background: SIDE_FILL[color] }} aria-hidden="true" />
                  {color === 'blue' ? 'Blue · top edge' : 'Red · bottom edge'}
                </button>
              ))}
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
                  {forces.map(f => <option key={f.id} value={f.id}>{f.name || 'Unnamed force'}</option>)}
                </Select>
              </Field>
              {force && (
                <Field id="wn-setup-deployment" label="Deployment">
                  <Select id="wn-setup-deployment" value={deploymentId} onChange={setDeploymentId}>
                    {force.deployments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                    <option value={CUSTOM}>Pick units now</option>
                  </Select>
                </Field>
              )}
              {force && (saved
                ? <DeploymentPicker force={force} pick={saved} onChange={p => { setCustom(p); setDeploymentId(CUSTOM) }} />
                : <DeploymentPicker force={force} pick={custom} onChange={setCustom} />)}
            </>
          )}
        </Section>

        {problems.length > 0 && <p className="m-0 text-sm text-text-secondary">You can still play with this deployment, but it isn&apos;t tournament legal.</p>}
        <div className="flex flex-wrap gap-2">
          <DossierButton variant="primary" className="sm:max-w-xs" disabled={!force || pick.unitIds.length === 0 || (host && scenario === null)} onClick={start}>
            {host ? 'Start match' : 'Join match'}
          </DossierButton>
          <Link href="/wolfnet" className={dossierButtonClass('secondary')}>Cancel</Link>
        </div>
        {host && scenario === null && <p className="m-0 text-xs text-text-muted">Choose or roll a scenario to start.</p>}
      </PageBody>
    </>
  )
}
