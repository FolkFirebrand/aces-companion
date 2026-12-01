import { readFileSync } from 'fs'
import { join } from 'path'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { logCompletedSortie } from './helpers'
import { useCampaignStore } from '@/store/campaign'
import { BookForce } from '@/components/sortie/BookForce'
import { BookPoolButton } from '@/components/roster/BookPoolButton'
import { bookUnitPool } from '@/lib/book-forces'
import { SCOURING_SANDS } from '@/lib/campaign-books/scouring-sands'
import { HAND_ENTERED_UNITS } from '@/lib/unit-list/emplacements'
import { UNIT_LIST } from '@/lib/unit-list/manifest'
import type { UnitListFile } from '@/lib/unit-list/convert'
import type { OpposingListUnit } from '@/lib/types'

const catalog = JSON.parse(readFileSync(join(process.cwd(), 'public', UNIT_LIST.file), 'utf8')) as UnitListFile

jest.mock('@/lib/unit-list/load', () => ({
  loadOpposingUnitListFile: () => Promise.resolve({ ...catalog, units: [...catalog.units, ...HAND_ENTERED_UNITS] }),
}))

const store = useCampaignStore.getState

beforeEach(() => act(() => store().resetStore()))

function startSortie(sortieNumber: string, keywordsBefore: string[] = []) {
  if (keywordsBefore.length) logCompletedSortie({ keywordsGained: keywordsBefore })
  let id = ''
  act(() => {
    id = store().addSortie()
    store().updateSortie(id, { sortieNumber })
  })
  return id
}

const sortie = (id: string) => store().campaign.sorties.find(s => s.id === id)!

/** The load button, once the unit list has loaded. */
async function loadButton(name: string) {
  const button = screen.getByRole('button', { name })
  await waitFor(() => expect(button).toBeEnabled())
  return button
}

describe('loading a Scouring Sands Opposing Force in step 6', () => {
  it('picks the book sortie from the sortie number and loads its units at the book’s Skills', async () => {
    const id = startSortie('10')
    render(<BookForce sortie={sortie(id)} />)

    expect(screen.getByLabelText('Scouring Sands sortie')).toHaveValue('10')
    fireEvent.click(await loadButton('Load these 5 units'))

    expect(sortie(id).opposingForce!.map(u => [u.nameAndVariant, u.skill, !!u.commander, !!u.reserve])).toEqual([
      ['Thunderbolt IIC', 2, true, false],
      ['Kraken (Bane) 3', 3, false, false],
      ['Thor (Summoner) H', 3, false, false],
      ['Baboon (Howler) 6', 3, false, true],
      ['Locust IIC', 3, false, true],
    ])
  })

  it('numbers copies, as adding them by hand does', async () => {
    const id = startSortie('06')
    render(<BookForce sortie={sortie(id)} />)
    fireEvent.click(await loadButton('Load these 7 units'))

    expect(sortie(id).opposingForce!.filter(u => u.baseName.startsWith('Elemental')).map(u => u.nameAndVariant))
      .toEqual([1, 2, 3, 4, 5].map(n => `Elemental Battle Armor [AP Gauss](Sqd5) ${n}`))
  })

  it('ticks the keyword when an earlier sortie gained it, adding its units', async () => {
    const id = startSortie('5', ['Early Warning'])
    render(<BookForce sortie={sortie(id)} />)

    expect(screen.getByRole('checkbox')).toBeChecked()
    expect(await loadButton('Load these 8 units')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('checkbox'))
    expect(screen.getByRole('button', { name: 'Load these 6 units' })).toBeInTheDocument()
  })

  it('offers no units until a sortie is chosen when the number isn’t one of the book’s', async () => {
    const id = startSortie('22')
    render(<BookForce sortie={sortie(id)} />)
    await act(async () => {})

    expect(screen.getByLabelText('Scouring Sands sortie')).toHaveValue('0')
    expect(screen.queryByRole('button', { name: /these/ })).not.toBeInTheDocument()
  })
})

describe('loading a Snowblind sortie with two forces', () => {
  function pickSnowblind() {
    fireEvent.change(screen.getByLabelText('Campaign book'), { target: { value: 'snowblind' } })
  }

  it('remembers the campaign’s book and picks the sortie again from its number', async () => {
    const id = startSortie('18')
    render(<BookForce sortie={sortie(id)} />)
    pickSnowblind()

    expect(store().campaign.campaignBook).toBe('snowblind')
    expect(screen.getByLabelText('Snowblind sortie')).toHaveValue('18')
    expect(screen.getByText('PIRATE OCCUPATION FORCE')).toBeInTheDocument()
    expect(screen.getByText('JOINER CAVALRY STAR')).toBeInTheDocument()
    expect(screen.getByText(/Command deck: Pirate, starting with card A/)).toBeInTheDocument()
    expect(screen.getByText(/Command deck: MechWarrior, Rasalhague Dominion, starting with card A/)).toBeInTheDocument()
  })

  it('tags each unit with its force, each force keeping its own Commander', async () => {
    const id = startSortie('18')
    render(<BookForce sortie={sortie(id)} />)
    pickSnowblind()
    fireEvent.click(await loadButton('Load these 11 units'))

    const force = sortie(id).opposingForce!
    expect(force.filter(u => u.force === 'Pirate Occupation Force')).toHaveLength(6)
    expect(force.filter(u => u.force === 'Joiner Cavalry Star')).toHaveLength(5)
    expect(force.filter(u => u.commander).map(u => u.force)).toEqual(['Pirate Occupation Force', 'Joiner Cavalry Star'])
    expect(force.some(u => u.allied)).toBe(false)
  })

  it('marks sortie 04’s convoy allied', async () => {
    const id = startSortie('4')
    render(<BookForce sortie={sortie(id)} />)
    pickSnowblind()
    expect(screen.getByText('Allied')).toBeInTheDocument()
    fireEvent.click(await loadButton('Load these 9 units'))

    expect(sortie(id).opposingForce!.filter(u => u.allied).map(u => u.force)).toEqual(Array(3).fill('Joiner Convoy'))
  })

  it('leaves a one-force sortie’s units untagged', async () => {
    const id = startSortie('2')
    render(<BookForce sortie={sortie(id)} />)
    pickSnowblind()
    fireEvent.click(await loadButton('Load these 6 units'))

    expect(sortie(id).opposingForce!.every(u => u.force === undefined)).toBe(true)
  })
})

describe('adding the Scouring Sands units to the Opposing Force Roster', () => {
  it('adds each unit and Skill once, then nothing more', async () => {
    const list: OpposingListUnit[] = []
    const onAdd = (u: OpposingListUnit) => list.push(u)
    const { rerender } = render(<BookPoolButton units={list} onAdd={onAdd} />)

    fireEvent.click(screen.getByRole('button', { name: '+ Add the Scouring Sands units' }))
    const pool = bookUnitPool(SCOURING_SANDS)
    expect(await screen.findByText(`${pool.length} units added.`)).toBeInTheDocument()
    expect(list.find(u => u.unitListId === 'BMThunderboltIIC' && u.skill === 2)).toBeDefined()

    rerender(<BookPoolButton units={[...list]} onAdd={onAdd} />)
    fireEvent.click(screen.getByRole('button', { name: '+ Add the Scouring Sands units' }))
    expect(await screen.findByText('Every Scouring Sands unit is already on the list.')).toBeInTheDocument()
    expect(list).toHaveLength(pool.length)
  })

  it('offers each campaign book', () => {
    render(<BookPoolButton units={[]} onAdd={() => {}} />)
    expect(screen.getByRole('button', { name: '+ Add the Snowblind units' })).toBeInTheDocument()
  })
})
