import { WIN_VP } from '@/lib/wolfnet/rules'
import { PRE_GAME, placements, type Scenario } from '@/lib/wolfnet/scenarios'
import { ScenarioMap } from './ScenarioMap'

function Part({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="field-label text-text-secondary">{title}</span>
      <ul className="m-0 pl-4 flex flex-col gap-0.5">{items.map(item => <li key={item}>{item}</li>)}</ul>
    </div>
  )
}

/** A scenario's map, setup and how to win it, for choosing it and for the table during the match. */
export function ScenarioDetails({ scenario }: { scenario: Scenario }) {
  return (
    <div className="grid gap-3 sm:grid-cols-[minmax(0,22rem)_1fr] text-sm text-left">
      <div className="flex flex-col gap-2 w-full max-w-[22rem] mx-auto sm:mx-0">
        <ScenarioMap scenario={scenario} />
        {scenario.map.length > 0 && <Part title="Placement (to each template's centre)" items={placements(scenario)} />}
      </div>
      <div className="flex flex-col gap-2 min-w-0">
        <p className="m-0 font-bold">{scenario.objective}</p>
        <Part title="Components" items={scenario.components} />
        <Part title="Setup" items={scenario.setup} />
        <Part title="Rules" items={scenario.rules} />
        <Part title="Scoring" items={scenario.scoring} />
        <Part title="Victory" items={scenario.win} />
        <details className="text-text-secondary">
          <summary className="field-label cursor-pointer min-h-touch flex items-center">Pre-game order (every scenario)</summary>
          <ol className="m-0 pl-5 flex flex-col gap-0.5">{PRE_GAME.map(step => <li key={step}>{step}</li>)}</ol>
        </details>
        <p className="m-0 text-xs text-text-muted">First to {WIN_VP} objective points wins; ties at time go to the tie breakers. Full rules: AS350 rules, page {scenario.page}.</p>
      </div>
    </div>
  )
}
