import { readFileSync } from 'fs'
import { join } from 'path'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useCampaignStore } from '@/store/campaign'
import { selectFieldedPv, selectRearmingUnits } from '@/store/selectors'
import { StepContent } from '@/components/sortie/StepContent'
import { UNIT_LIST } from '@/lib/unit-list/manifest'
import type { UnitListFile } from '@/lib/unit-list/convert'
import type { Unit } from '@/lib/types'

const catalog = JSON.parse(readFileSync(join(process.cwd(), 'public', UNIT_LIST.file), 'utf8')) as UnitListFile

jest.mock('@/lib/unit-list/load', () => ({
  useUnitList: () => null,
  loadOpposingUnitListFile: () => Promise.resolve(catalog),
}))

const store = useCampaignStore.getState

beforeEach(() => act(() => store().resetStore()))

function startSortie() {
  let id = ''
  act(() => { id = store().addSortie() })
  return id
}

const sortie = (id: string) => store().campaign.sorties.find(s => s.id === id)!

function addUnits(count: number) {
  act(() => {
    for (let i = 0; i < count; i++) {
      store().addUnit({
        id: `u${i}`, nameAndVariant: `Unit ${i}`, unitType: 'BattleMech', size: 2, pvAtSkill4: 20, pilotId: null,
        totalSpEarned: 0, ene: false,
      } as Unit)
    }
  })
}

describe('the book’s Player Force PV in Sortie Setup', () => {
  it('follows the Sortie Number typed in step 1', () => {
    const id = startSortie()
    const { rerender } = render(<StepContent stepId="setup-1" sortie={sortie(id)} />)
    expect(screen.getByText(/Scouring Sands 01: your force is up to 180 PV/)).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Sortie Number'), { target: { value: '09' } })
    rerender(<StepContent stepId="setup-1" sortie={sortie(id)} />)

    expect(sortie(id).listedPv).toBe(360)
    expect(screen.getByText(/Scouring Sands 09: your force is up to 360 PV/)).toBeInTheDocument()
  })

  it('shows the PV Limit after the difficulty in step 5', () => {
    act(() => store().updateCampaignMeta({ difficultyLevel: 'elite' }))
    const id = startSortie()
    render(<StepContent stepId="setup-5" sortie={sortie(id)} />)

    expect(screen.getByText('Scouring Sands 01 lists up to 180 PV, before modifiers.')).toBeInTheDocument()
    expect(screen.getByText('PV Limit 144: 180 Listed PV, Elite -20%.')).toBeInTheDocument()
  })

  it('offers the book’s PV back after the player changes it', () => {
    const id = startSortie()
    act(() => store().updateSortie(id, { listedPv: 200 }))
    const { rerender } = render(<StepContent stepId="setup-5" sortie={sortie(id)} />)

    fireEvent.click(screen.getByRole('button', { name: "Use the book's 180 PV" }))
    rerender(<StepContent stepId="setup-5" sortie={sortie(id)} />)

    expect(sortie(id).listedPv).toBe(180)
    expect(screen.queryByRole('button', { name: /Use the book/ })).not.toBeInTheDocument()
  })

  it('warns when the fielded units break the book’s unit count', () => {
    addUnits(7)
    const id = startSortie()
    act(() => {
      store().updateSortie(id, { sortieNumber: '07' })
      for (let i = 0; i < 7; i++) store().setFielded(id, `u${i}`, true)
    })
    render(<StepContent stepId="setup-5" sortie={sortie(id)} />)

    expect(screen.getByText('Scouring Sands 07 lists up to 180 PV, up to 6 units, before modifiers.')).toBeInTheDocument()
    expect(screen.getByText('This sortie fields at most 6 units. You have 7 fielded.')).toBeInTheDocument()
  })
})

describe('00’s ready-made lances', () => {
  function start00() {
    const id = startSortie()
    act(() => store().updateSortie(id, { sortieNumber: '00', listedPv: 300 }))
    return id
  }

  it('field in one tap for this sortie only, counting toward the Fielded PV', async () => {
    const id = start00()
    const { rerender } = render(<StepContent stepId="setup-5" sortie={sortie(id)} />)
    const field = screen.getByRole('button', { name: 'Field these 8 units' })
    await waitFor(() => expect(field).toBeEnabled())

    fireEvent.click(field)
    rerender(<StepContent stepId="setup-5" sortie={sortie(id)} />)

    expect(sortie(id).bookPlayerUnits!.map(u => u.nameAndVariant)).toHaveLength(8)
    expect(store().campaign.units).toHaveLength(0)
    expect(selectFieldedPv(sortie(id))).toBe(307)
    expect(selectRearmingUnits(sortie(id))).toBe(0)
    expect(screen.getByText(/ready-made units are fielded at 307 PV/)).toBeInTheDocument()
    expect(screen.getByText("The book's ready-made force, fielded as the book prints it.")).toBeInTheDocument()
    expect(screen.queryByText(/over your PV Limit/)).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: "Remove the book's units" }))
    expect(sortie(id).bookPlayerUnits).toEqual([])
  })

  it('take damage in play mode like any other card', () => {
    const id = start00()
    act(() => store().setBookPlayerUnits(id, [{
      baseName: 'Wasp WSP-5A', skill: 4, unitType: 'BattleMech', size: 1, pvAtSkill4: 17, ene: false, armor: 2, structure: 1,
      force: 'Recon Lance',
    } as never]))
    const wasp = sortie(id).bookPlayerUnits![0]

    act(() => {
      store().markBattle(id, wasp.id, { armor: 2, structure: 1 })
      store().applyBattle(id, wasp.id)
    })

    expect(sortie(id).battle!.units[wasp.id].destroyedRound).toBe(1)
  })
})
