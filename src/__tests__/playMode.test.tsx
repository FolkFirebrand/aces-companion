import { act, fireEvent, render, screen } from '@testing-library/react'
import { useCampaignStore } from '@/store/campaign'
import { useWolfnetStore } from '@/store/wolfnet'
import { PlayMode } from '@/components/play/PlayMode'
import { MatchScreen } from '@/components/wolfnet/MatchScreen'
import type { OpposingUnit } from '@/lib/types'
import { BLANK_SETUP } from '@/lib/wolfnet/setup'
import type { WnMatchUnit, WnSide } from '@/lib/wolfnet/types'

jest.mock('next/navigation', () => ({
  ...jest.requireActual('next/navigation'),
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
}))

jest.mock('@/components/wolfnet/useMatchSync', () => ({
  useMatchSync: () => ({ status: 'live', opponentOnline: true }),
}))

const enemy = (id: string, name: string): OpposingUnit => ({
  id, nameAndVariant: name, baseName: name, unitType: 'BattleMech', pvAtSkill4: 30, size: 2, ene: false,
  armor: 4, structure: 3, skill: 4,
})

beforeAll(() => {
  // Phone width: one side at a time behind the tab bar.
  window.matchMedia = ((query: string) => ({
    matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia
})

function startSortie() {
  let id = ''
  act(() => {
    id = useCampaignStore.getState().addSortie()
    useCampaignStore.getState().updateSortie(id, { opposingForce: [enemy('e1', 'Hunchback HBK-4G'), enemy('e2', 'Locust LCT-1V')] })
  })
  return useCampaignStore.getState().campaign.sorties.find(s => s.id === id)!
}

const card = (name: RegExp) => screen.getByRole('button', { name })
const isOpen = (name: RegExp) => card(name).getAttribute('aria-expanded') === 'true'

test('open cards stay open when switching between Player and Opposing, and Close all shuts them', () => {
  render(<PlayMode sortie={startSortie()} />)
  fireEvent.click(screen.getByRole('tab', { name: /Opposing/ }))
  fireEvent.click(card(/Hunchback/))
  fireEvent.click(card(/Locust/))
  expect(isOpen(/Hunchback/) && isOpen(/Locust/)).toBe(true)

  fireEvent.click(screen.getByRole('tab', { name: /Player Force/ }))
  fireEvent.click(screen.getByRole('tab', { name: /Opposing/ }))
  expect(isOpen(/Hunchback/) && isOpen(/Locust/)).toBe(true)

  fireEvent.click(screen.getByRole('button', { name: 'Close all' }))
  expect(isOpen(/Hunchback/) || isOpen(/Locust/)).toBe(false)
  expect(screen.queryByRole('button', { name: 'Close all' })).not.toBeInTheDocument()
})

test('End round asks first; Cancel keeps the round, confirming commits it and starts the next', () => {
  const sortie = startSortie()
  const round = () => useCampaignStore.getState().campaign.sorties.find(s => s.id === sortie.id)!.battle?.round ?? 1
  render(<PlayMode sortie={sortie} />)

  fireEvent.click(screen.getByRole('button', { name: 'End round' }))
  expect(screen.getByRole('dialog', { name: 'End round 1?' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(round()).toBe(1)

  fireEvent.click(screen.getByRole('button', { name: 'End round' }))
  fireEvent.click(screen.getAllByRole('button', { name: 'End round' }).at(-1)!)
  expect(round()).toBe(2)
})

const wnUnit = (id: string, name: string): WnMatchUnit => ({
  id, unitListId: id, name, chassis: name, type: 'BM', basePv: 30, pv: 30, skill: 4, size: 2, tmm: 1, move: { '': 10 },
  armor: 4, structure: 3, damage: ['3', '3', '1'], ov: 0, specials: [],
})
const wnSide = (playerId: string, units: WnMatchUnit[]): WnSide => ({
  playerId, playerName: playerId, forceName: '', faction: null, era: null, units, artillery: [], battle: { round: 1, units: {} },
  vp: 0, commandUnitIds: [], updatedAt: 0,
})

test('Wolfnet: a new match starts in Setup, and finishing deployment once the opponent has brings up the cards', () => {
  act(() => useWolfnetStore.setState({
    match: {
      code: 'ABCDEF', role: 'host', scenario: 1, startedAt: '',
      me: { ...wnSide('me', [wnUnit('m1', 'Atlas AS7-D')]), setup: { ...BLANK_SETUP, locked: true } },
      opponent: { ...wnSide('them', [wnUnit('t1', 'Locust LCT-1V')]), setup: { ...BLANK_SETUP, locked: true, done: true } },
    },
  }))
  render(<MatchScreen />)
  expect(screen.getByRole('heading', { name: 'Setup' })).toBeTruthy()
  fireEvent.click(screen.getByRole('checkbox', { name: /Large primary terrain/ }))
  expect(screen.getByText('Red placed')).toBeTruthy()
  fireEvent.click(screen.getAllByRole('button', { name: 'Deployment done' })[0])
  expect(card(/Atlas/)).toBeTruthy()
})

test('Wolfnet: open cards stay open when switching between your force and the opponent, and Close all shuts them', () => {
  act(() => useWolfnetStore.setState({
    match: {
      code: 'ABCDEF', role: 'host', scenario: 1, startedAt: '',
      me: wnSide('me', [wnUnit('m1', 'Atlas AS7-D')]), opponent: wnSide('them', [wnUnit('t1', 'Hunchback HBK-4G'), wnUnit('t2', 'Locust LCT-1V')]),
    },
  }))
  render(<MatchScreen />)
  fireEvent.click(card(/Atlas/))
  fireEvent.click(screen.getByRole('tab', { name: /Opponent/ }))
  fireEvent.click(card(/Hunchback/))
  fireEvent.click(card(/Locust/))

  fireEvent.click(screen.getByRole('tab', { name: /Your force/ }))
  expect(isOpen(/Atlas/)).toBe(true)
  fireEvent.click(screen.getByRole('tab', { name: /Opponent/ }))
  expect(isOpen(/Hunchback/) && isOpen(/Locust/)).toBe(true)

  fireEvent.click(screen.getByRole('button', { name: 'Close all' }))
  expect(isOpen(/Hunchback/) || isOpen(/Locust/)).toBe(false)
  fireEvent.click(screen.getByRole('tab', { name: /Your force/ }))
  expect(isOpen(/Atlas/)).toBe(false)
})
