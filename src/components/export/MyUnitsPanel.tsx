'use client'

import { useMyUnitsStore } from '@/store/my-units'
import { myUnitName } from '@/lib/my-units'
import { MY_UNITS_LOCAL_NOTICE } from '@/components/roster/ForceFile'

/** The File page's list of My Units: what's saved on this device, and a way to remove a unit or an old version. */
export function MyUnitsPanel() {
  const { units, remove } = useMyUnitsStore()
  const sorted = [...units].sort((a, b) => myUnitName(a).localeCompare(myUnitName(b)))

  return (
    <div className="border border-bt-border rounded p-4 bg-bt-surface space-y-4">
      <h2 className="text-bt-accent">My Units</h2>
      <p className="text-sm text-bt-text-primary/60">
        Custom Units from your uploads, ready to pick in any campaign&apos;s unit search. {MY_UNITS_LOCAL_NOTICE}
      </p>
      {sorted.length === 0
        ? <p className="m-0 text-sm text-bt-text-primary/60">None yet. Upload a force file with units that aren&apos;t on the unit list and they&apos;re saved here.</p>
        : (
          <ul className="m-0 p-0 list-none flex flex-col border-t border-line">
            {sorted.map(m => (
              <li key={m.id} className="flex items-center gap-2 min-h-touch py-1 border-b border-line text-[15px]">
                <span className="flex-1 min-w-0">
                  {myUnitName(m)}{' '}
                  <span className="font-label font-semibold text-[11px] tracking-[1px] text-text-secondary uppercase">· {m.unit.unitType} · Size {m.unit.size}</span>
                </span>
                <span className={m.unit.pvAtSkill4 > 0 ? 'font-display font-bold text-base text-active' : 'font-label font-bold text-xs tracking-[1px] uppercase text-danger'}>
                  {m.unit.pvAtSkill4 > 0 ? m.unit.pvAtSkill4 : 'No PV'}
                </span>
                <button type="button" aria-label={`Remove ${myUnitName(m)} from My Units`} onClick={() => remove(m.id)} className="w-touch h-touch text-text-secondary hover:text-danger">✕</button>
              </li>
            ))}
          </ul>
        )}
    </div>
  )
}
