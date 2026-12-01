// The campaign books whose sortie Opposing Forces the app can load.
import type { CampaignBook } from '@/lib/book-forces'
import { SCOURING_SANDS } from './scouring-sands'
import { SNOWBLIND } from './snowblind'

export const CAMPAIGN_BOOKS: CampaignBook[] = [SCOURING_SANDS, SNOWBLIND]

/** The campaign's book by id; Scouring Sands, the first book, when unset or unknown. */
export function campaignBookFor(id: string | undefined): CampaignBook {
  return CAMPAIGN_BOOKS.find(b => b.id === id) ?? SCOURING_SANDS
}
