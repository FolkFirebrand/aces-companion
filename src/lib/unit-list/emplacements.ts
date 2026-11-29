// Emplacements from the Scouring Sands cards. MegaMek's catalog has none, so they are entered by hand from the cards.
// Only an Opposing Force fields them; Size "–" is kept as 0.
import type { UnitListEntry } from './convert'

export const EMPLACEMENTS: UnitListEntry[] = [
  {
    id: 'Light Emplacement (3x AC/2)', chassis: 'Light Emplacement', model: '(3x AC/2)', type: 'BD',
    pv: 9, size: 0, tmm: 0, move: { '': 0 }, armor: 3, structure: 3, damage: ['0*', '1', '1'], ov: 0,
    specials: ['CF:3', 'IMMOBILE'],
  },
  {
    id: 'Medium Emplacement (2x AC/5)', chassis: 'Medium Emplacement', model: '(2x AC/5)', type: 'BD',
    pv: 10, size: 0, tmm: 0, move: { '': 0 }, armor: 4, structure: 4, damage: ['1', '1', '1'], ov: 0,
    specials: ['CF:4', 'AC1/1/1', 'IMMOBILE'],
  },
]
