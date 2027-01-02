// The Snowblind Opposing Forces, sortie by sortie: units, Skill, AI deck and deployment only, plus the Player Force PV
// each sortie allows. Unit ids are the unit list's (MegaMek's catalog) or a hand-entered card's
// (src/lib/unit-list/emplacements.ts). 00 is the training simulator sortie.
// Each force names its own faction (Pirate, Joiner, Denier). 04 adds an allied force the Aces deck runs, and 05 and 18
// field two opposing forces, each with its own command deck. 01 and 08 name no Commander, and neither does 04's allies.
import type { BookDeployment, BookUnit, CampaignBook } from '@/lib/book-forces'

const RIME_OTTER = 'BMRimeOtter_Prime'
const RIME_OTTER_D = 'BMRimeOtter_D'
const ARCTIC_CHEETAH_A = 'BMHankyu_A'
const ARCTIC_CHEETAH_T = 'BMHankyu_T'
const FIRE_MOTH = 'BMDasher_Prime'
const FIRE_MOTH_G = 'BMDasher_G'
const WARHAWK_T = 'BMMasakari_T'
const TIMBER_WOLF_T = 'BMMadCat_T'
const NOVA_T = 'BMBlackHawk_T'
const POUNCER = 'BMPouncer_Prime'
const GRENDEL_A = 'BMGrendel_A'
const GRENDEL_I = 'BMGrendel_I'
const GRIZZLY = 'BMGrizzly'
const GRIZZLY_3 = 'BMGrizzly_3'
const NOVA_CAT = 'BMNovaCat_Prime'
const NOVA_CAT_B = 'BMNovaCat_B'
const KINGFISHER_C = 'BMKingfisher_C'
const KINGFISHER_D = 'BMKingfisher_D'
const VIKING = 'BMVikingIIC'
const MANTICORE = 'CVManticoreHeavyTank'
const VEDETTE = 'CVVedetteMediumTank_Armor'
const SRM_CARRIER = 'CVSRMCarrier'
const LRM_CARRIER = 'CVLRMCarrier'
const LONG_TOM = 'CVMobileLongTomArtillery_LTMOB95'
const ELEMENTAL = 'BAElementalIIIBattleArmor_APGaussSqd5'
const PIRATE = 'CIPirate_LadyDeathsPacificationSquads'
const MEDIUM_EMPLACEMENT = 'Medium Emplacement (2x AC/5)'
const MEDIUM_MISSILE_EMPLACEMENT = 'Medium Missile Emplacement (2x SRM-6)'
const HEAVY_MISSILE_EMPLACEMENT = 'Heavy Missile Emplacement (LRM-20)'

const MECHWARRIOR = 'MechWarrior, Rasalhague Dominion'
const STAR_CAPTAIN = 'Star Captain, Rasalhague Dominion'
const STAR_COMMANDER = 'Star Commander, Rasalhague Dominion'
const PIRATE_DECK = 'Pirate'
const CROWD_CONTROL = 'Before deploying, choose which units carry non-lethal weapons (Crowd Control, p. 19).'

function unit(unitId: string, skill: number, deck?: string, deploy?: BookDeployment): BookUnit {
  return { unitId, skill, ...(deck ? { deck } : {}), ...(deploy && deploy !== 'shown' ? { deploy } : {}) }
}

function commander(unitId: string, skill: number, deck: string, deploy?: BookDeployment): BookUnit {
  return { ...unit(unitId, skill, deck, deploy), commander: true }
}

function copies(count: number, unitId: string, skill: number, deck?: string, deploy?: BookDeployment): BookUnit[] {
  return Array.from({ length: count }, () => unit(unitId, skill, deck, deploy))
}

export const SNOWBLIND: CampaignBook = {
  id: 'snowblind',
  name: 'Snowblind',
  faction: '',
  sorties: [
    {
      // The training simulator sortie: the book's two ready-made lances (308 PV), or your own force of up to 300 PV.
      number: 0, faction: 'Clan Ghost Bear', force: 'Simulated Battle Star', bookPv: 309, commandDeck: STAR_CAPTAIN, startingCard: 'A',
      playerForce: {
        pv: 300, minUnits: 5, maxUnits: 8,
        lances: [
          {
            name: 'Command Lance', bookPv: 193,
            units: [
              { unitId: 'BMAtlas_AS7S4', skill: 3, commander: true }, { unitId: 'BMArcher_ARC7C', skill: 3, edgeTokens: 2, edgeAbility: 'Finisher' },
              { unitId: 'BMWarhammer_WHM8R', skill: 4 }, { unitId: 'BMBlackjack_BJ5', skill: 4 },
            ],
          },
          {
            name: 'Recon Lance', bookPv: 115,
            units: [
              { unitId: 'BMWraith_TR5', skill: 4, edgeTokens: 2, edgeAbility: 'High Flyer' }, { unitId: 'BMPhoenixHawk_PXH4M', skill: 4 },
              { unitId: 'BMWasp_WSP5A', skill: 4 }, { unitId: 'BMLocust_LCT7V', skill: 4 },
            ],
          },
        ],
      },
      units: [
        commander(WARHAWK_T, 2, 'Juggernaut[Slow]'), unit(TIMBER_WOLF_T, 2, 'Brawler'), unit(NOVA_T, 2, 'Skirmisher'),
        unit(POUNCER, 2, 'Sniper', 'reserve'), unit(FIRE_MOTH_G, 2, 'Striker', 'reserve'),
      ],
    },
    {
      number: 1, playerForce: { pv: 240 }, force: 'Trial of Refusal', bookPv: 191, commandDeck: MECHWARRIOR, startingCard: 'A',
      units: [
        unit(RIME_OTTER, 3, 'Brawler'), unit(ARCTIC_CHEETAH_A, 3, 'Scout'), unit(GRIZZLY_3, 3, 'Skirmisher'), unit(GRENDEL_I, 3, 'Striker'),
      ],
    },
    {
      number: 2, playerForce: { pv: 240 }, faction: 'Pirate', force: 'Remnant', bookPv: 190, commandDeck: PIRATE_DECK, startingCard: 'A',
      units: [
        commander(KINGFISHER_D, 4, 'Sniper'), unit(ARCTIC_CHEETAH_T, 4, 'Scout'), ...copies(2, MANTICORE, 4, 'Brawler'),
        ...copies(2, VEDETTE, 4, 'Skirmisher'),
      ],
    },
    {
      number: 3, playerForce: { pv: 180 }, faction: 'Pirate', force: 'Recon Lance', bookPv: 141, commandDeck: PIRATE_DECK, startingCard: 'A',
      units: [
        commander(GRENDEL_I, 4, 'Striker', 'reserve'), unit(ARCTIC_CHEETAH_A, 4, 'Striker', 'reserve'),
        ...copies(2, VEDETTE, 4, 'Brawler', 'reserve'), ...copies(2, PIRATE, 4, 'Ambusher[Infantry]', 'reserve'),
      ],
    },
    {
      number: 4, playerForce: { pv: 180 }, faction: 'Denier', force: 'Strike Team', bookPv: 220, commandDeck: STAR_CAPTAIN, startingCard: 'A',
      units: [
        commander(RIME_OTTER_D, 3, 'Scout'), unit(ARCTIC_CHEETAH_T, 3, 'Scout'), unit(FIRE_MOTH, 3, 'Striker'),
        ...copies(3, ELEMENTAL, 3, 'Ambusher[Infantry]', 'special'),
      ],
      otherForces: [{
        faction: 'Joiner', force: 'Convoy', bookPv: 99, commandDeck: MECHWARRIOR, startingCard: 'E', allied: true, forcedWithdrawal: true,
        units: [unit(VEDETTE, 3, 'Brawler'), ...copies(2, MANTICORE, 3, 'Brawler')],
      }],
    },
    {
      number: 5, playerForce: { pv: 220 }, force: 'Joiners', bookPv: 174, commandDeck: STAR_COMMANDER, startingCard: 'A',
      units: [commander(KINGFISHER_C, 3, 'Juggernaut[Slow]'), unit(GRIZZLY, 3, 'Skirmisher'), unit(GRENDEL_A, 3, 'Missile Boat')],
      otherForces: [{
        force: 'Deniers', bookPv: 175, commandDeck: MECHWARRIOR, startingCard: 'A',
        units: [commander(NOVA_CAT, 3, 'Sniper'), unit(RIME_OTTER, 3, 'Scout'), ...copies(2, MANTICORE, 3, 'Brawler')],
      }],
    },
    {
      number: 6, playerForce: { pv: 200 }, faction: 'Pirate', force: 'Raiding Party', bookPv: 173, commandDeck: PIRATE_DECK, startingCard: 'A',
      units: [
        commander(MANTICORE, 4, 'Brawler'), unit(SRM_CARRIER, 4, 'Ambusher[Vehicle]'), unit(LRM_CARRIER, 4, 'Missile Boat'),
        ...copies(2, VEDETTE, 4, 'Brawler'), ...copies(5, PIRATE, 4, 'Ambusher[Infantry]'),
      ],
    },
    {
      number: 7, playerForce: { pv: 300 }, faction: 'Denier', force: 'Garrison', bookPv: 335, commandDeck: STAR_CAPTAIN, startingCard: 'A',
      units: [
        commander(VIKING, 3, 'Juggernaut[Slow]'), unit(RIME_OTTER, 3, 'Brawler'), unit(GRIZZLY_3, 3, 'Skirmisher'),
        ...copies(3, ELEMENTAL, 3, 'Ambusher[Infantry]'), ...copies(2, HEAVY_MISSILE_EMPLACEMENT, 4), ...copies(2, MEDIUM_EMPLACEMENT, 4),
      ],
    },
    {
      number: 8, faction: 'Joiner', force: 'Strike Team', bookPv: 149, commandDeck: STAR_CAPTAIN, startingCard: 'A',
      playerForce: { pv: 240, note: CROWD_CONTROL },
      units: [unit(RIME_OTTER_D, 3, 'Striker', 'reserve'), unit(ARCTIC_CHEETAH_T, 3, 'Scout', 'reserve'), unit(GRENDEL_I, 3, 'Missile Boat', 'reserve')],
    },
    {
      number: 9, playerForce: { pv: 300 }, faction: 'Pirate', force: 'Garrison', bookPv: 263, commandDeck: PIRATE_DECK, startingCard: 'A',
      units: [
        commander(KINGFISHER_D, 4, 'Sniper'), unit(GRENDEL_I, 4, 'Striker'), ...copies(2, SRM_CARRIER, 4, 'Ambusher[Vehicle]'),
        ...copies(2, LRM_CARRIER, 4, 'Missile Boat'), ...copies(2, PIRATE, 4, 'Ambusher[Infantry]'), ...copies(2, MEDIUM_EMPLACEMENT, 4),
      ],
    },
    {
      number: 10, playerForce: { pv: 250 }, faction: 'Joiner', force: 'Garrison', bookPv: 285, commandDeck: MECHWARRIOR, startingCard: 'A',
      units: [
        commander(NOVA_CAT_B, 3, 'Missile Boat'), unit(GRENDEL_A, 3, 'Missile Boat'), unit(ARCTIC_CHEETAH_T, 3, 'Scout'), unit(FIRE_MOTH_G, 3, 'Striker'),
        ...copies(2, MEDIUM_MISSILE_EMPLACEMENT, 4), ...copies(2, HEAVY_MISSILE_EMPLACEMENT, 4), ...copies(2, MEDIUM_EMPLACEMENT, 4),
      ],
    },
    {
      number: 11, playerForce: { pv: 300 }, faction: 'Denier', force: 'Battle Star', bookPv: 280, commandDeck: MECHWARRIOR, startingCard: 'A',
      units: [
        commander(GRIZZLY, 3, 'Skirmisher', 'enters'), unit(NOVA_CAT_B, 3, 'Sniper', 'enters'), unit(KINGFISHER_C, 3, 'Brawler', 'enters'),
        unit(GRENDEL_A, 3, 'Missile Boat', 'enters'), unit(FIRE_MOTH_G, 3, 'Striker', 'enters'),
      ],
    },
    {
      number: 12, playerForce: { pv: 240 }, faction: 'Pirate', force: 'Squatters', bookPv: 186, commandDeck: PIRATE_DECK, startingCard: 'A',
      units: [
        commander(ARCTIC_CHEETAH_A, 4, 'Striker', 'reserve'), unit(GRENDEL_I, 4, 'Scout', 'reserve'),
        ...copies(2, SRM_CARRIER, 4, 'Ambusher[Vehicle]', 'reserve'), unit(LRM_CARRIER, 4, 'Missile Boat', 'reserve'),
        ...copies(5, PIRATE, 4, 'Ambusher[Infantry]', 'reserve'),
      ],
    },
    {
      number: 13, playerForce: { pv: 360 }, faction: 'Joiner', force: 'Heavy Star', bookPv: 326, commandDeck: MECHWARRIOR, startingCard: 'B',
      units: [
        commander(KINGFISHER_C, 2, 'Brawler'), unit(NOVA_CAT_B, 3, 'Missile Boat'), unit(FIRE_MOTH_G, 3, 'Striker'),
        unit(RIME_OTTER_D, 3, 'Scout'), unit(VIKING, 3, 'Juggernaut[Slow]'),
      ],
    },
    {
      number: 14, playerForce: { pv: 300 }, faction: 'Denier', force: 'Artillery Team', bookPv: 278, commandDeck: MECHWARRIOR, startingCard: 'A',
      units: [
        commander(GRIZZLY, 3, 'Skirmisher'), unit(RIME_OTTER, 3, 'Brawler'), ...copies(2, LONG_TOM, 3, 'Missile Boat[Artillery]'),
        ...copies(3, ELEMENTAL, 3, 'Ambusher[Infantry]'),
      ],
    },
    {
      number: 15, playerForce: { pv: 360 }, faction: 'Joiner', force: 'Command Star', bookPv: 346, commandDeck: STAR_CAPTAIN, startingCard: 'A',
      units: [
        commander(VIKING, 2, 'Juggernaut[Slow]'), unit(FIRE_MOTH_G, 2, 'Striker'), unit(NOVA_CAT, 2, 'Sniper'),
        unit(RIME_OTTER, 2, 'Brawler'), unit(GRENDEL_A, 2, 'Skirmisher'),
      ],
    },
    {
      number: 16, faction: 'Denier', force: 'Recon Team', bookPv: 295, commandDeck: MECHWARRIOR, startingCard: 'A',
      playerForce: { pv: 360, note: CROWD_CONTROL },
      units: [
        commander(RIME_OTTER_D, 3, 'Scout', 'reserve'), unit(ARCTIC_CHEETAH_T, 3, 'Scout', 'reserve'), unit(GRENDEL_I, 3, 'Striker', 'reserve'),
        unit(FIRE_MOTH, 3, 'Striker', 'reserve'), ...copies(4, ELEMENTAL, 3, 'Ambusher[Infantry]', 'reserve'),
      ],
    },
    {
      number: 17, playerForce: { pv: 360 }, faction: 'Pirate', force: 'Command', bookPv: 270, commandDeck: PIRATE_DECK, startingCard: 'A',
      units: [
        commander(GRIZZLY_3, 4, 'Skirmisher'), ...copies(2, LRM_CARRIER, 4, 'Missile Boat'), unit(SRM_CARRIER, 4, 'Ambusher[Vehicle]'),
        ...copies(2, VEDETTE, 4, 'Brawler'), unit(ARCTIC_CHEETAH_A, 4, 'Striker'),
        ...copies(2, LONG_TOM, 4, 'Missile Boat[Artillery]', 'reserve'),
      ],
    },
    {
      number: 18, playerForce: { pv: 400 }, faction: 'Pirate', force: 'Occupation Force', bookPv: 188, commandDeck: PIRATE_DECK, startingCard: 'A',
      units: [
        commander(KINGFISHER_D, 3, 'Juggernaut[Slow]'), ...copies(2, MANTICORE, 4, 'Brawler'), unit(SRM_CARRIER, 4, 'Ambusher[Vehicle]'),
        unit(LRM_CARRIER, 4, 'Missile Boat'), unit(VEDETTE, 4, 'Brawler'),
      ],
      otherForces: [{
        faction: 'Joiner', force: 'Cavalry Star', bookPv: 257, commandDeck: MECHWARRIOR, startingCard: 'A',
        units: [
          commander(NOVA_CAT, 2, 'Sniper'), unit(GRIZZLY, 3, 'Skirmisher'), unit(GRENDEL_A, 3, 'Missile Boat'),
          unit(ARCTIC_CHEETAH_T, 3, 'Scout'), unit(FIRE_MOTH_G, 3, 'Striker'),
        ],
      }],
    },
    {
      number: 19, playerForce: { pv: 350 }, faction: 'Pirate', force: 'Occupation Force', bookPv: 283, commandDeck: PIRATE_DECK, startingCard: 'A',
      units: [
        commander(KINGFISHER_D, 3, 'Sniper'), ...copies(2, MANTICORE, 4, 'Brawler'), ...copies(2, SRM_CARRIER, 4, 'Ambusher[Vehicle]'),
        unit(GRIZZLY_3, 4, 'Skirmisher'), unit(VIKING, 4, 'Juggernaut[Slow]'),
      ],
    },
    {
      number: 20, playerForce: { pv: 400 }, faction: 'Pirate', force: 'Raiding Force', bookPv: 337, commandDeck: PIRATE_DECK, startingCard: 'A',
      units: [
        commander(KINGFISHER_D, 3, 'Juggernaut[Slow]'), unit(GRIZZLY_3, 4, 'Skirmisher'), unit(ARCTIC_CHEETAH_A, 4, 'Scout'),
        ...copies(2, LRM_CARRIER, 4, 'Missile Boat'), ...copies(2, SRM_CARRIER, 4, 'Ambusher[Vehicle]'),
        ...copies(2, MANTICORE, 4, 'Brawler'), ...copies(2, VEDETTE, 4, 'Brawler'),
      ],
    },
  ],
}
