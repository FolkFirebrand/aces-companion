import { isStaleReleaseError, reloadOnceForStaleRelease } from '@/lib/error-recovery'

const reload = jest.fn()

beforeEach(() => {
  reload.mockClear()
  sessionStorage.clear()
})

describe('a page that failed to draw', () => {
  it('is recognised as a stale release when its code files went missing', () => {
    expect(isStaleReleaseError({ name: 'ChunkLoadError', message: 'Loading chunk 123 failed.' })).toBe(true)
    expect(isStaleReleaseError({ name: 'TypeError', message: 'Failed to fetch dynamically imported module: /_next/x.js' })).toBe(true)
    expect(isStaleReleaseError({ name: 'TypeError', message: "Cannot read properties of undefined (reading 'map')" })).toBe(false)
  })

  it('reloads once for a stale release, and not again moments later', () => {
    const stale = { name: 'ChunkLoadError', message: 'Loading chunk 1 failed.' }
    expect(reloadOnceForStaleRelease(stale, 1_000_000, reload)).toBe(true)
    expect(reloadOnceForStaleRelease(stale, 1_010_000, reload)).toBe(false)
    expect(reload).toHaveBeenCalledTimes(1)
    expect(reloadOnceForStaleRelease(stale, 1_100_000, reload)).toBe(true)
  })

  it('never reloads on its own for any other error', () => {
    expect(reloadOnceForStaleRelease(new TypeError('boom'), Date.now(), reload)).toBe(false)
    expect(reload).not.toHaveBeenCalled()
  })
})
