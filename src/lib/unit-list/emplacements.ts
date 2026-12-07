// Units from the Scouring Sands and Snowblind cards that MegaMek's catalog lacks, entered by hand from the cards: the emplacements,
// and the Clan Foot Point (Rifle, Energy) Advanced. Only an Opposing Force fields them; Size "–" is kept as 0.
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
  {
    id: 'Heavy Emplacement (AC/20)', chassis: 'Heavy Emplacement', model: '(AC/20)', type: 'BD',
    pv: 15, size: 0, tmm: 0, move: { '': 0 }, armor: 6, structure: 6, damage: ['2', '2', '0'], ov: 0,
    specials: ['CF:6', 'AC2/2/0', 'IMMOBILE'],
  },
  {
    id: 'Medium Missile Emplacement (2x SRM-6)', chassis: 'Medium Missile Emplacement', model: '(2x SRM-6)', type: 'BD',
    pv: 12, size: 0, tmm: 0, move: { '': 0 }, armor: 4, structure: 4, damage: ['2', '2', '0'], ov: 0,
    specials: ['CF:4', 'SRM2/2', 'IMMOBILE'],
  },
  {
    id: 'Heavy Missile Emplacement (LRM-20)', chassis: 'Heavy Missile Emplacement', model: '(LRM-20)', type: 'BD',
    pv: 18, size: 0, tmm: 0, move: { '': 0 }, armor: 6, structure: 6, damage: ['1', '2', '2'], ov: 0,
    specials: ['CF:6', 'IF2', 'IMMOBILE'],
  },
]

/** Every hand-entered card: the emplacements and the infantry card MegaMek's catalog has no match for. */
export const HAND_ENTERED_UNITS: UnitListEntry[] = [
  ...EMPLACEMENTS,
  {
    id: 'Clan Foot Point (Rifle, Energy) Advanced', chassis: 'Clan Foot Point', model: '(Rifle, Energy) Advanced', type: 'CI',
    pv: 11, size: 1, tmm: 0, move: { f: 2 }, armor: 3, structure: 1, damage: ['1', '1', '0'], ov: 0,
    specials: ['AM', 'CAR3'], role: 'Ambusher',
  },
]
