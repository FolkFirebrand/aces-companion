// Units from the Scouring Sands cards that MegaMek's catalog lacks, entered by hand from the cards: the emplacements,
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
]

// Stand-ins for the Snowblind Medium and Heavy Missile Emplacements, whose cards aren't found yet: the closest cards
// we have (11/38 and 13/38). Their weapons, size and PV differ from what the book names; swap them out once the real
// cards turn up. WGT CAP, DMG ABSP and CLPSE DMG aren't kept.
export const MISSILE_BATTERIES: UnitListEntry[] = [
  {
    id: 'Light Missile Battery (LRM-5 x4)', chassis: 'Stand-in: Light Missile Battery', model: '(LRM-5 x4)', type: 'BD',
    pv: 17, size: 0, tmm: 0, move: { '': 0 }, armor: 3, structure: 3, damage: ['0', '0', '0'], ov: 0,
    specials: ['CF:3', 'SEAL', 'SRCH', 'TUR(1/2/2,IF1,LRM1/1/1)', 'IMMOBILE'],
  },
  {
    id: 'Heavy Missile Battery (SRM-6 x4)', chassis: 'Stand-in: Heavy Missile Battery', model: '(SRM-6 x4)', type: 'BD',
    pv: 31, size: 0, tmm: 0, move: { '': 0 }, armor: 6, structure: 6, damage: ['0', '0', '0'], ov: 0,
    specials: ['CF:6', 'SEAL', 'SRCH', 'TUR(4/4/0,AMS,SRM3/3)', 'IMMOBILE'],
  },
]

/** Every hand-entered card: the emplacements and the infantry card MegaMek's catalog has no match for. */
export const HAND_ENTERED_UNITS: UnitListEntry[] = [
  ...EMPLACEMENTS,
  ...MISSILE_BATTERIES,
  {
    id: 'Clan Foot Point (Rifle, Energy) Advanced', chassis: 'Clan Foot Point', model: '(Rifle, Energy) Advanced', type: 'CI',
    pv: 11, size: 1, tmm: 0, move: { f: 2 }, armor: 3, structure: 1, damage: ['1', '1', '0'], ov: 0,
    specials: ['AM', 'CAR3'], role: 'Ambusher',
  },
]
