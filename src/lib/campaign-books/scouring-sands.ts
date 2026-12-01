// The Scouring Sands Opposing Forces, sortie by sortie: units, Skill, AI deck and deployment only. Unit ids are the unit
// list's (MegaMek's catalog) or a hand-entered card's (src/lib/unit-list/emplacements.ts).
// Book quirks kept as fixed: 14 prints no unit 3 (six units), 03 says "5-9" for its four reserve units, and 04 numbers its
// emplacements 5, 7, 9, 11.
import type { BookDeployment, BookUnit, CampaignBook } from '@/lib/book-forces'

const THUNDERBOLT = 'BMThunderboltIIC'
const THUNDERBOLT_2 = 'BMThunderboltIIC_2'
const RIFLEMAN_C2 = 'BMRifleman_C2'
const RIFLEMAN_C3 = 'BMRifleman_C3'
const SUMMONER_A = 'BMThor_A'
const SUMMONER_H = 'BMThor_H'
const MARAUDER_6 = 'BMMarauderIIC_6'
const MARAUDER_10 = 'BMMarauderIIC_10'
const HOWLER = 'BMBaboon'
const HOWLER_6 = 'BMBaboon_6'
const BANE_3 = 'BMKraken_3'
const BANE_5 = 'BMKraken_5'
const LOCUST = 'BMLocustIIC'
const LOCUST_4 = 'BMLocustIIC_4'
const ELEMENTAL = 'BAElementalBattleArmor_APGaussSqd5'
const FULCRUM = 'CVFulcrumHeavyHovertank'
const FULCRUM_II = 'CVFulcrumHeavyHovertank_II'
const HOVER_APC = 'CVHeavyHoverAPC_MG'
const FOOT_POINT = 'Clan Foot Point (Rifle, Energy) Advanced'
const MEDIUM_EMPLACEMENT = 'Medium Emplacement (2x AC/5)'
const HEAVY_EMPLACEMENT = 'Heavy Emplacement (AC/20)'

function unit(unitId: string, skill: number, deck?: string, deploy?: BookDeployment): BookUnit {
  return { unitId, skill, ...(deck ? { deck } : {}), ...(deploy && deploy !== 'shown' ? { deploy } : {}) }
}

function commander(unitId: string, skill: number, deck: string, deploy?: BookDeployment): BookUnit {
  return { ...unit(unitId, skill, deck, deploy), commander: true }
}

function copies(count: number, unitId: string, skill: number, deck?: string, deploy?: BookDeployment): BookUnit[] {
  return Array.from({ length: count }, () => unit(unitId, skill, deck, deploy))
}

export const SCOURING_SANDS: CampaignBook = {
  id: 'scouring-sands',
  name: 'Scouring Sands',
  faction: 'Clan Jade Falcon',
  sorties: [
    {
      number: 1, force: 'Probe', bookPv: 213, commandDeck: 'MechWarrior', startingCard: 'A',
      units: [
        commander(RIFLEMAN_C2, 3, 'Skirmisher[JMPS]'), unit(LOCUST_4, 3, 'Scout'), unit(HOWLER_6, 3, 'Striker'),
        ...copies(2, FULCRUM, 3, 'Striker[Hover]'),
      ],
    },
    {
      number: 2, force: 'Probe', bookPv: 159, commandDeck: 'MechWarrior', startingCard: 'C',
      units: [
        commander(LOCUST_4, 3, 'Striker', 'enters'), unit(HOWLER_6, 3, 'Scout', 'enters'),
        ...copies(2, FULCRUM, 3, 'Striker[Hover]', 'enters'),
      ],
    },
    {
      number: 3, force: 'Garrison', bookPv: 233, commandDeck: 'MechWarrior', startingCard: 'A',
      units: [
        ...copies(2, HEAVY_EMPLACEMENT, 4), unit(HOWLER_6, 3, 'Scout'), unit(BANE_5, 3, 'Juggernaut'),
        unit(LOCUST_4, 3, 'Striker', 'reserve'), commander(SUMMONER_H, 3, 'Skirmisher', 'reserve'),
        ...copies(2, FOOT_POINT, 3, 'Ambusher[Infantry]', 'reserve'),
      ],
    },
    {
      number: 4, force: 'Garrison', bookPv: 184, commandDeck: 'MechWarrior', startingCard: 'A',
      units: [
        ...copies(2, ELEMENTAL, 3, 'Ambusher[Infantry]'), unit(RIFLEMAN_C3, 3, 'Sniper'), commander(SUMMONER_A, 3, 'Sniper'),
        ...copies(4, MEDIUM_EMPLACEMENT, 4),
      ],
    },
    {
      number: 5, force: 'Assault Star', bookPv: 237, commandDeck: 'MechWarrior', startingCard: 'A',
      units: [
        commander(THUNDERBOLT_2, 3, 'Brawler', 'enters'), unit(RIFLEMAN_C3, 3, 'Sniper', 'enters'), unit(SUMMONER_H, 3, 'Skirmisher', 'enters'),
        unit(MARAUDER_6, 3, 'Skirmisher[JMPS]', 'enters'), unit(HOWLER_6, 3, 'Striker', 'enters'),
        unit(ELEMENTAL, 3, 'Ambusher[Infantry]', 'special'),
      ],
      keyword: { name: 'EARLY WARNING', addsUnitsIf: 'have', units: copies(2, FULCRUM, 3, 'Striker[Hover]', 'enters') },
    },
    {
      number: 6, force: 'Observation Force', bookPv: 225, commandDeck: 'MechWarrior', startingCard: 'A',
      units: [
        commander(MARAUDER_10, 2, 'Skirmisher[JMPS]'), unit(HOWLER_6, 3, 'Striker'), ...copies(2, ELEMENTAL, 3, 'Ambusher[Infantry]'),
        ...copies(3, ELEMENTAL, 3, 'Ambusher[Infantry]', 'reserve'),
      ],
    },
    {
      number: 7, force: 'Convoy Escort', bookPv: 230, commandDeck: 'Star Captain', startingCard: 'A',
      units: [
        ...copies(2, HOVER_APC, 3, 'Scout[Hover]'), ...copies(2, FULCRUM, 3, 'Striker[Hover]'), unit(MARAUDER_6, 3, 'Skirmisher'),
        commander(SUMMONER_A, 3, 'Brawler'), unit(HOWLER, 3, 'Scout'),
      ],
    },
    {
      number: 8, force: 'Garrison', bookPv: 213, commandDeck: 'MechWarrior', startingCard: 'A',
      units: [
        ...copies(2, MEDIUM_EMPLACEMENT, 4), commander(ELEMENTAL, 3, 'Ambusher[Infantry]'), ...copies(2, ELEMENTAL, 3, 'Ambusher[Infantry]'),
        unit(SUMMONER_A, 3, 'Sniper', 'reserve'), unit(RIFLEMAN_C3, 3, 'Sniper', 'reserve'), unit(HOWLER, 3, 'Striker', 'reserve'),
      ],
    },
    {
      number: 9, force: 'Assault Star', bookPv: 321, commandDeck: 'Star Captain', startingCard: 'B',
      units: [
        ...copies(2, HEAVY_EMPLACEMENT, 4), ...copies(2, MEDIUM_EMPLACEMENT, 4), unit(THUNDERBOLT, 3, 'Brawler'),
        commander(BANE_3, 3, 'Missile Boat'), unit(MARAUDER_6, 3, 'Skirmisher'), unit(RIFLEMAN_C3, 3, 'Sniper'), unit(HOWLER, 3, 'Scout'),
      ],
    },
    {
      number: 10, force: 'Command Star', bookPv: 315, commandDeck: 'Star Captain', startingCard: 'B',
      units: [
        commander(THUNDERBOLT, 2, 'Brawler'), unit(BANE_3, 3, 'Missile Boat'), unit(SUMMONER_H, 3, 'Skirmisher'),
        unit(HOWLER_6, 3, 'Scout', 'reserve'), unit(LOCUST, 3, 'Striker', 'reserve'),
      ],
    },
    {
      number: 11, force: 'Main Garrison', bookPv: 323, commandDeck: 'Star Captain', startingCard: 'A',
      units: [
        ...copies(4, MEDIUM_EMPLACEMENT, 4), commander(SUMMONER_A, 3, 'Brawler'), unit(MARAUDER_6, 3, 'Skirmisher[JMPS]'),
        unit(RIFLEMAN_C3, 3, 'Sniper'), unit(LOCUST, 3, 'Striker'),
      ],
      keyword: { name: 'HIDDEN RAID', addsUnitsIf: 'lack', units: [unit(BANE_3, 3, 'Missile Boat')] },
    },
    {
      number: 12, force: 'Pursuit Star', bookPv: 286, commandDeck: 'Star Captain', startingCard: 'A',
      units: [
        commander(THUNDERBOLT, 2, 'Brawler', 'enters'), unit(RIFLEMAN_C2, 3, 'Skirmisher[JMPS]', 'enters'), unit(SUMMONER_A, 3, 'Sniper', 'enters'),
        ...copies(2, FULCRUM_II, 3, 'Striker[Hover]', 'reserve'),
      ],
    },
    {
      number: 13, force: 'Harasser Star', bookPv: 229, commandDeck: 'Star Captain', startingCard: 'A',
      units: [
        commander(RIFLEMAN_C2, 3, 'Skirmisher[JMPS]', 'enters'), unit(LOCUST_4, 3, 'Striker', 'enters'), unit(HOWLER_6, 3, 'Scout', 'enters'),
        ...copies(2, FULCRUM_II, 3, 'Striker[Hover]', 'enters'),
      ],
    },
    {
      number: 14, force: 'Assault Star', bookPv: 256, commandDeck: 'Star Captain', startingCard: 'A',
      units: [
        commander(THUNDERBOLT, 2, 'Brawler'), unit(MARAUDER_6, 3, 'Skirmisher[JMPS]'), unit(RIFLEMAN_C2, 3, 'Skirmisher[JMPS]'),
        unit(HOWLER_6, 3, 'Striker'), ...copies(2, ELEMENTAL, 3, 'Ambusher[Infantry]', 'reserve'),
      ],
    },
    {
      number: 15, force: 'Sabotage Star', bookPv: 305, commandDeck: 'MechWarrior', startingCard: 'A',
      units: [
        unit(RIFLEMAN_C2, 3, 'Skirmisher[JMPS]'), unit(MARAUDER_6, 3, 'Skirmisher[JMPS]'), commander(SUMMONER_H, 3, 'Skirmisher'),
        unit(LOCUST, 3, 'Striker'), unit(HOWLER_6, 3, 'Scout'), ...copies(5, FOOT_POINT, 3, 'Ambusher[Infantry]', 'reserve'),
      ],
    },
    {
      number: 16, force: 'Rescue Force', bookPv: 243, commandDeck: 'Star Captain', startingCard: 'A',
      units: [commander(THUNDERBOLT, 2, 'Brawler'), unit(BANE_5, 3, 'Juggernaut'), ...copies(2, FULCRUM_II, 3, 'Striker[Hover]')],
    },
    {
      number: 17, force: 'Main Garrison', bookPv: 253, commandDeck: 'Star Captain', startingCard: 'A',
      units: [
        ...copies(4, MEDIUM_EMPLACEMENT, 4), commander(THUNDERBOLT, 2, 'Brawler', 'reserve'), unit(SUMMONER_H, 3, 'Skirmisher', 'reserve'),
        ...copies(4, ELEMENTAL, 3, 'Ambusher[Infantry]', 'reserve'),
      ],
    },
    {
      number: 18, force: 'Survivors', bookPv: 492, commandDeck: 'Star Captain', startingCard: 'B',
      units: [
        commander(THUNDERBOLT, 2, 'Brawler', 'enters'), unit(MARAUDER_6, 3, 'Skirmisher[JMPS]', 'enters'), unit(BANE_3, 3, 'Juggernaut', 'enters'),
        unit(RIFLEMAN_C3, 3, 'Sniper', 'enters'), unit(SUMMONER_H, 3, 'Skirmisher', 'enters'), unit(LOCUST, 3, 'Striker', 'enters'),
        unit(HOWLER_6, 3, 'Scout', 'enters'), ...copies(2, FULCRUM_II, 3, 'Striker[Hover]', 'reserve'),
      ],
    },
    {
      number: 19, force: 'Survivors', bookPv: 403, commandDeck: 'Star Captain', startingCard: 'A',
      units: [
        ...copies(2, FULCRUM, 3, 'Striker[Hover]', 'enters'), unit(SUMMONER_H, 3, 'Brawler', 'enters'), unit(RIFLEMAN_C3, 3, 'Sniper', 'enters'),
        ...copies(2, ELEMENTAL, 3, 'Ambusher[Infantry]', 'reserve'), commander(BANE_3, 3, 'Juggernaut', 'reserve'),
        unit(MARAUDER_6, 3, 'Skirmisher[JMPS]', 'reserve'),
      ],
      keyword: {
        name: 'SENDOFF', addsUnitsIf: 'lack', takesCommand: true,
        units: [commander(THUNDERBOLT, 2, 'Skirmisher', 'reserve')],
      },
    },
    {
      number: 20, force: 'Survivors', bookPv: 340, commandDeck: 'MechWarrior', startingCard: 'C',
      units: [
        commander(MARAUDER_6, 3, 'Skirmisher[JMPS]'), unit(BANE_5, 3, 'Sniper'), unit(SUMMONER_H, 3, 'Skirmisher'), unit(LOCUST, 3, 'Striker'),
        ...copies(2, FULCRUM_II, 3, 'Striker[Hover]'),
      ],
    },
    {
      number: 21, force: 'Survivors', bookPv: 252, commandDeck: 'MechWarrior', startingCard: 'A',
      units: [
        commander(BANE_5, 3, 'Juggernaut'), unit(MARAUDER_6, 3, 'Brawler'), unit(RIFLEMAN_C2, 3, 'Skirmisher[JMPS]'),
        unit(SUMMONER_A, 3, 'Skirmisher'), unit(HOWLER_6, 3, 'Striker'),
      ],
    },
  ],
}
