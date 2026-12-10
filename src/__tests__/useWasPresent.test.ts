import { renderHook } from '@testing-library/react'
import { useWasPresent } from '@/lib/useWasPresent'

describe('useWasPresent', () => {
  it('is false for a record that never existed', () => {
    const { result } = renderHook(() => useWasPresent(false))
    expect(result.current).toBe(false)
  })

  it('stays true after the record is deleted', () => {
    const { result, rerender } = renderHook(({ present }) => useWasPresent(present), { initialProps: { present: true } })
    rerender({ present: false })
    expect(result.current).toBe(true)
  })
})
