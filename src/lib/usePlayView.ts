import { useEffect, useState } from 'react'

/**
 * How a player has laid out a play screen (which cards are open, which side is shown), saved in
 * this browser for one sortie or match so switching sides or leaving the page doesn't reset it.
 * Only the latest sortie or match is kept; a new one starts with every card closed.
 * Read straight from storage, so only use it in components that render after hydration.
 */
export function usePlayView<V extends { open: string[] }>(storageKey: string, scopeId: string, fresh: V) {
  const [saved, setSaved] = useState(() => load(storageKey, scopeId, fresh))
  const view: V = saved.scopeId === scopeId ? saved.view : fresh

  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(saved)) } catch { /* private mode */ }
  }, [storageKey, saved])

  const update = (change: (v: V) => Partial<V>) =>
    setSaved(s => {
      const current = s.scopeId === scopeId ? s.view : fresh
      return { scopeId, view: { ...current, ...change(current) } }
    })

  return {
    view,
    update: (change: Partial<V>) => update(() => change),
    toggleCard: (id: string) => update(v => ({ open: v.open.includes(id) ? v.open.filter(o => o !== id) : [...v.open, id] }) as Partial<V>),
    closeAll: () => update(() => ({ open: [] as string[] }) as Partial<V>),
  }
}

function load<V>(storageKey: string, scopeId: string, fresh: V): { scopeId: string; view: V } {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null') as { scopeId: string; view: V } | null
    if (saved?.scopeId === scopeId) return { scopeId, view: { ...fresh, ...saved.view } }
  } catch { /* unreadable: start fresh */ }
  return { scopeId, view: fresh }
}
