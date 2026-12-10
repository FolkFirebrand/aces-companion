import { useState } from 'react'

/**
 * True once `present` has been true on this page. Deleting a record and then navigating away
 * re-renders the page with the record gone before the navigation lands (Safari reliably so), so a
 * page uses this to render nothing in that moment instead of a 404.
 */
export function useWasPresent(present: boolean): boolean {
  const [seen, setSeen] = useState(present)
  if (present && !seen) setSeen(true)
  return seen || present
}
