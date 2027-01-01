// My Units' own store: the Custom Units saved on this device, under their own localStorage key, so every campaign
// shares them (ADR 0013). Campaign Files carry them too.
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { v4 as uuidv4 } from 'uuid'
import { mergeMyUnits } from '@/lib/my-units'
import type { IncomingUnit, MyUnit, MyUnitsMerge } from '@/lib/my-units'

interface MyUnitsState {
  units: MyUnit[]
  /** Whether unit-list searches list My Units too; on until the player turns it off. */
  include: boolean
  add: (incoming: IncomingUnit[]) => MyUnitsMerge
  remove: (id: string) => void
  setInclude: (include: boolean) => void
}

export const useMyUnitsStore = create<MyUnitsState>()(
  persist(
    (set, get) => ({
      units: [],
      include: true,
      add: incoming => {
        const result = mergeMyUnits(get().units, incoming, new Date(), uuidv4)
        if (result.saved.length) set({ units: result.units })
        return result
      },
      remove: id => set(s => ({ units: s.units.filter(m => m.id !== id) })),
      setInclude: include => set({ include }),
    }),
    { name: 'aces-my-units', version: 1 },
  ),
)
