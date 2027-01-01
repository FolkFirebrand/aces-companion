import { act, fireEvent, render, screen } from '@testing-library/react'
import { useCampaignStore } from '@/store/campaign'
import { blankQuickBattle, useQuickBattleStore } from '@/store/quick-battle'
import { opposingTemplate } from '@/lib/opposing-force'
import { quickSideResult } from '@/lib/quick-battle'
import type { Unit } from '@/lib/types'
import { QuickBattlePlay } from '@/components/quick-battle/QuickBattlePlay'

jest.mock('next/navigation', () => ({
  ...jest.requireActual('next/navigation'),
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
}))

const HUNCHBACK: Omit<Unit, 'id'> = {
  nameAndVariant: 'Hunchback HBK-4G', unitType: 'BattleMech', pvAtSkill4: 30, size: 2, ene: false, pilotId: null, totalSpEarned: 0,
  armor: 4, structure: 3,
}
const LOCUST: Omit<Unit, 'id'> = { ...HUNCHBACK, nameAndVariant: 'Locust LCT-1V', pvAtSkill4: 20, size: 1 }

const store = () => useQuickBattleStore.getState()

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia
})

beforeEach(() => {
  act(() => {
    useQuickBattleStore.setState({ quick: blankQuickBattle() })
    useCampaignStore.getState().resetStore()
  })
})

function setUp() {
  act(() => {
    store().addCopies('player', opposingTemplate(HUNCHBACK), 2)
    store().addCopies('opposing', opposingTemplate(LOCUST, 3), 1)
  })
  return { player: store().quick.player, opposing: store().quick.opposing }
}

describe('Quick Battle store', () => {
  it('numbers copies on each side and keeps each unit’s Skill', () => {
    const { player, opposing } = setUp()
    expect(player.map(u => u.nameAndVariant)).toEqual(['Hunchback HBK-4G 1', 'Hunchback HBK-4G 2'])
    expect(opposing[0].skill).toBe(3)
  })

  it('never touches the campaign', () => {
    const before = useCampaignStore.getState().campaign
    setUp()
    act(() => store().markBattle(store().quick.player[0].id, { armor: 2 }))
    expect(useCampaignStore.getState().campaign).toBe(before)
  })

  it('commits pending damage at End Round and moves to the next round', () => {
    const { opposing } = setUp()
    act(() => { store().markBattle(opposing[0].id, { armor: 4, structure: 3 }); store().endRound() })
    const battle = store().quick.battle!
    expect(battle.round).toBe(2)
    expect(battle.units[opposing[0].id].pending).toBeUndefined()
    expect(battle.units[opposing[0].id].destroyedRound).toBe(1)
  })

  it('sums what the battle left of each side, PV at Skill', () => {
    const { opposing, player } = setUp()
    act(() => { store().markBattle(opposing[0].id, { destroyed: true }); store().endRound() })
    const q = store().quick
    // A Locust at Skill 3 is 20 PV × 1.2 = 24 PV.
    expect(quickSideResult(q.opposing, q.battle)).toMatchObject({ units: 1, active: 0, destroyed: 1, pvDestroyed: 24, pvLeft: 0 })
    expect(quickSideResult(player, q.battle)).toMatchObject({ units: 2, active: 2, destroyed: 0, pvDestroyed: 0, pvLeft: 60 })
  })

  it('is read-only once finished; a rematch keeps the forces and clears the battle', () => {
    const { player } = setUp()
    const firstId = store().quick.id
    act(() => { store().markBattle(player[0].id, { armor: 1 }); store().endRound(); store().finish() })
    act(() => store().addCopies('player', opposingTemplate(LOCUST), 1))
    expect(store().quick.player).toHaveLength(2)
    act(() => store().rematch())
    const q = store().quick
    expect(q.player).toHaveLength(2)
    expect(q.battle).toBeUndefined()
    expect(q.finishedAt).toBeUndefined()
    expect(q.id).not.toBe(firstId)
  })

  it('keeps a PV target per side; blank clears it', () => {
    act(() => store().setPvTarget('player', 200))
    expect(store().quick.pvTarget).toEqual({ player: 200 })
    act(() => store().setPvTarget('player', undefined))
    expect(store().quick.pvTarget).toEqual({})
  })

  it('starts a blank battle on New battle', () => {
    setUp()
    act(() => store().newBattle())
    expect(store().hasUnits()).toBe(false)
  })
})

describe('Quick Battle play screen', () => {
  it('shows both forces and ends the battle with a result', () => {
    setUp()
    render(<QuickBattlePlay />)
    expect(screen.getByRole('tab', { name: /Player Force · 2/ })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Battle over' }))
    fireEvent.click(screen.getByRole('button', { name: 'End the battle' }))
    expect(store().quick.finishedAt).toBeDefined()
    expect(screen.getByRole('region', { name: 'Battle result' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Rematch' })).toBeInTheDocument()
  })
})
