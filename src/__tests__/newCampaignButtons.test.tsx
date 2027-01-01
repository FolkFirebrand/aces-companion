import { act, fireEvent, render, screen } from '@testing-library/react'
import { useCampaignStore } from '@/store/campaign'
import { NewCampaignButtons } from '@/components/welcome/NewCampaignButtons'

const push = jest.fn()
jest.mock('next/navigation', () => ({
  ...jest.requireActual('next/navigation'),
  useRouter: () => ({ push, replace: jest.fn(), back: jest.fn() }),
}))

const store = useCampaignStore.getState

beforeEach(() => {
  push.mockClear()
  act(() => store().resetStore())
})

function startDraft(name: string) {
  act(() => {
    store().startSetup()
    store().updateSetup({ name })
  })
}

describe('NewCampaignButtons', () => {
  it('offers a new campaign alongside a setup in progress', () => {
    startDraft('Test')
    render(<NewCampaignButtons />)
    expect(screen.getByRole('button', { name: 'Continue setting up: Test' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Start new campaign' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'New campaign with Existing Force' })).toBeInTheDocument()
  })

  it('warns before discarding the setup in progress, and keeps it on cancel', () => {
    startDraft('Test')
    render(<NewCampaignButtons />)
    fireEvent.click(screen.getByRole('button', { name: 'Start new campaign' }))
    expect(screen.getByText('This discards the setup in progress: Test.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(store().setupDraft?.name).toBe('Test')
    expect(push).not.toHaveBeenCalled()
  })

  it('starts a fresh setup once confirmed', () => {
    startDraft('Test')
    render(<NewCampaignButtons />)
    fireEvent.click(screen.getByRole('button', { name: 'Start new campaign' }))
    const dialog = screen.getByRole('dialog')
    fireEvent.click(Array.from(dialog.querySelectorAll('button')).find(b => b.textContent === 'Start new campaign')!)
    expect(store().setupDraft).not.toBeNull()
    expect(store().setupDraft?.name).toBe('')
    expect(push).toHaveBeenCalledWith('/setup')
  })

  it('goes straight to setup when there is nothing to lose', () => {
    render(<NewCampaignButtons />)
    fireEvent.click(screen.getByRole('button', { name: 'Start new campaign' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(push).toHaveBeenCalledWith('/setup')
  })
})
