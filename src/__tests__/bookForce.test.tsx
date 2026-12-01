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
})
