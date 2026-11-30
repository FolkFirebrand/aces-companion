// The ten AS350 scenarios, numbered as on the Random Scenario Roll Table. All wording is our own short reminder of
// each scenario; the rules book's scenario page (given as `page`) has the full text and its own map.

/** Where things go on the table, in inches: x across the 36" home edge from the left, y from the blue home edge. */
export const TABLE = { width: 36, depth: 42, deployment: 2 } as const

export type MapColor = 'blue' | 'red' | 'neutral' | 'orange' | 'purple' | 'green'
export type DoorFacing = 'up' | 'down' | 'left' | 'right'

export type MapFeature =
  /** An Objective Area Template (or token) of the given diameter; `name` reads better than the default in the placement list. */
  | { kind: 'oat'; x: number; y: number; diameter: number; color: MapColor; label?: string; name?: string }
  /**
   * A 3" bunker template: a 1" tall round with a 0" wedge cut into one side, the door at the wedge's flat inner end.
   * `door` is the way the wedge opens; `los` marks scenarios using the Bunker line-of-sight zone (the wedge's sides
   * carried on outward).
   */
  | { kind: 'bunker'; x: number; y: number; color: 'blue' | 'red'; door: DoorFacing; los?: true }
  /** A line across the table at y, e.g. a zone border. */
  | { kind: 'line'; y: number }
  /** A zone's name, written across the table at y. */
  | { kind: 'zone'; y: number; text: string }

/**
 * A chain of measurements drawn on the map: along x (across the table) or y (down it), through `stops`, at the given
 * distance in on the other axis. Each gap between stops is labelled with its length.
 */
export interface MapDimension {
  axis: 'x' | 'y'
  stops: number[]
  at: number
}

export interface Scenario {
  number: number
  name: string
  page: number
  /** Open beta in AS350 3.0; tournaments may leave it out of the roll. */
  beta?: true
  objective: string
  components: string[]
  /** Placing the templates and anything else done before deployment. */
  setup: string[]
  rules: string[]
  scoring: string[]
  /** How the game is won, outright and at time. */
  win: string[]
  map: MapFeature[]
  dimensions: MapDimension[]
}

/** True for every scenario: the table, deployment and the pre-game order. */
export const PRE_GAME: string[] = [
  'Table 42" × 36". Each player takes one of the 36" edges as their home edge.',
  'Swap force lists, then each player picks up to 250 PV and 10 units from their force in secret.',
  'Roll 2D6: the higher roll chooses to place the first terrain piece or to win Round 1 initiative.',
  'Place the scenario\'s templates, then take turns placing the 10 terrain pieces.',
  'Deploy within 2" of your home edge, alternating as for Front-Loaded Initiative. Announce Stealth, deliberate overheating and ECM/ECCM as you deploy.',
]

const LEFT = 8
const RIGHT = 28
const MID = 18
const CENTRE_LINE = 21
const BLUE_ROW = 8
const RED_ROW = 34

const ACROSS_BACK_ROWS: MapDimension = { axis: 'x', stops: [0, LEFT, MID, RIGHT, TABLE.width], at: 4.5 }
const DOWN_TO_BACK_ROWS: MapDimension = { axis: 'y', stops: [0, BLUE_ROW, CENTRE_LINE, RED_ROW, TABLE.depth], at: 1.3 }

/** A bunker template on each side's back row, 10" either side of the centre, doors facing the middle of the table. */
function backRowBunkers(door: 'sideways' | 'forward', los: boolean): MapFeature[] {
  const bunker = (x: number, y: number, color: 'blue' | 'red', facing: DoorFacing): MapFeature =>
    ({ kind: 'bunker', x, y, color, door: facing, ...(los ? { los: true } : {}) })
  return [
    bunker(LEFT, BLUE_ROW, 'blue', door === 'sideways' ? 'right' : 'down'),
    bunker(RIGHT, BLUE_ROW, 'blue', door === 'sideways' ? 'left' : 'down'),
    bunker(LEFT, RED_ROW, 'red', door === 'sideways' ? 'right' : 'up'),
    bunker(RIGHT, RED_ROW, 'red', door === 'sideways' ? 'left' : 'up'),
  ]
}

export const SCENARIOS: Scenario[] = [
  {
    number: 1, name: 'Bunkers', page: 16,
    dimensions: [ACROSS_BACK_ROWS, DOWN_TO_BACK_ROWS],
    objective: "Destroy the opponent's three bunkers (20 HP each), attacking only through the door's line-of-sight zone or by infiltrating with infantry.",
    components: ['3 blue and 3 red 3" bunker templates', '6 D20s, one per bunker, to track its damage'],
    setup: [
      'Each side has two bunkers 13" from the centre line toward its home edge, 10" either side of the middle, doors facing inward.',
      'The third pair sits back to back on the centre line in the middle, each door facing its own home edge.',
      'Set a D20 to 20 on each bunker.',
    ],
    rules: [
      'Bunkers are 1" tall; the wedge in front of the door is 0".',
      'A bunker only takes weapon or physical damage from attacks with a clear line to its door. HT, IF and ART can\'t damage it.',
      'Bunkers are immobile buildings, hold any size of unit, and can be infiltrated.',
      'You can\'t damage or infiltrate your own bunkers, but your units can block the wedge.',
    ],
    scoring: ['1 point for every 15 bunker damage dealt in total.', 'Track all bunker damage you deal: it breaks ties.'],
    win: ['Destroy all three enemy bunkers to win outright.', 'At time: most points, then most bunkers destroyed, then most bunker damage.'],
    map: [
      ...backRowBunkers('sideways', true),
      { kind: 'bunker', x: MID, y: CENTRE_LINE - 1.5, color: 'blue', door: 'up', los: true },
      { kind: 'bunker', x: MID, y: CENTRE_LINE + 1.5, color: 'red', door: 'down', los: true },
    ],
  },
  {
    number: 2, name: 'Capture the Flag', page: 17,
    dimensions: [{ axis: 'x', stops: [0, 6, MID, 30, TABLE.width], at: 17.5 }, { axis: 'y', stops: [0, CENTRE_LINE, TABLE.depth], at: 1.3 }],
    objective: 'Carry flags from the three centre objectives back to your team base.',
    components: ['Orange, purple and green 3" OATs, plus a blue and a red 3" team base', 'Three 1" flag tokens'],
    setup: [
      'The three coloured OATs go on the centre line: one in the middle, one 12" to each side.',
      'Each team base goes in the middle of its own home edge.',
      'Put each flag token on the OAT of its colour.',
    ],
    rules: [
      'Pick up a flag in End Phase step 1 with a grounded, uncontested, dismounted unit on the OAT or touching a dropped flag. The token then travels in base contact.',
      'If the carrier is destroyed, the flag drops where it stood (End Phase step 2).',
      'One flag per unit; a transport carrying BA or CI that hold a flag may carry a second.',
      'Pass a flag between two touching, grounded, dismounted friendly units that aren\'t touching an enemy (End Phase step 3).',
    ],
    scoring: [
      '1 point when a grounded, dismounted carrier overlaps your uncontested team base in End Phase step 2, even if it\'s destroyed that turn.',
      'A deposited flag goes back to its OAT in End Phase step 4.',
    ],
    win: ['First to 4 points wins.', 'At time: most points.'],
    map: [
      { kind: 'oat', x: 6, y: CENTRE_LINE, diameter: 3, color: 'orange' },
      { kind: 'oat', x: MID, y: CENTRE_LINE, diameter: 3, color: 'purple' },
      { kind: 'oat', x: 30, y: CENTRE_LINE, diameter: 3, color: 'green' },
      { kind: 'oat', x: MID, y: 1.5, diameter: 3, color: 'blue', label: 'Base', name: 'Blue team base' },
      { kind: 'oat', x: MID, y: TABLE.depth - 1.5, diameter: 3, color: 'red', label: 'Base', name: 'Red team base' },
    ],
  },
  {
    number: 3, name: 'Domination', page: 18,
    dimensions: [ACROSS_BACK_ROWS, DOWN_TO_BACK_ROWS],
    objective: 'Hold objectives with grounded, uncontested, dismounted units in the End Phase.',
    components: ['Five plain 3" OATs', '4 blue and 4 red tokens to mark control'],
    setup: ['One OAT in the middle of the table.', 'Two more on each side, 13" from the centre line toward its home edge and 10" either side of the middle.'],
    rules: [
      'Claim an OAT in End Phase step 4 with a grounded, uncontested, dismounted unit on it; swap any enemy token for yours.',
      'If an OAT is contested in the End Phase, take every token off it.',
    ],
    scoring: ['1 point per OAT with your token on it, counted fresh each End Phase. Not cumulative.'],
    win: ['Hold 4 of the 5 OATs in one End Phase to win outright.', 'At time: most OATs held.'],
    map: [
      { kind: 'oat', x: LEFT, y: BLUE_ROW, diameter: 3, color: 'neutral' },
      { kind: 'oat', x: RIGHT, y: BLUE_ROW, diameter: 3, color: 'neutral' },
      { kind: 'oat', x: MID, y: CENTRE_LINE, diameter: 3, color: 'neutral' },
      { kind: 'oat', x: LEFT, y: RED_ROW, diameter: 3, color: 'neutral' },
      { kind: 'oat', x: RIGHT, y: RED_ROW, diameter: 3, color: 'neutral' },
    ],
  },
  {
    number: 4, name: 'King of the Hill', page: 19,
    dimensions: [{ axis: 'x', stops: [0, MID, TABLE.width], at: 16.5 }, { axis: 'y', stops: [0, CENTRE_LINE, TABLE.depth], at: 1.3 }],
    objective: 'Have the greater combined size of grounded units on the 5" objective in the End Phase.',
    components: ['One 5" OAT'],
    setup: ['The 5" OAT goes in the middle of the table.'],
    rules: [
      'A unit counts if its base is on the OAT, it\'s grounded, and it survives to End Phase step 4.',
      'ProtoMechs, Conventional Infantry and Battle Armor don\'t count toward size.',
    ],
    scoring: ['1 point each End Phase to the side with the greater combined size on the OAT; a tie scores nothing.'],
    win: ['First to 4 points wins.', 'At time: most points.'],
    map: [{ kind: 'oat', x: MID, y: CENTRE_LINE, diameter: 5, color: 'neutral' }],
  },
  {
    number: 5, name: 'Stand Up Fight', page: 20,
    dimensions: [],
    objective: "Destroy the opponent's units.",
    components: ['None'],
    setup: ['No templates. Place terrain and deploy as usual.'],
    rules: ['Crippled units count half their PV toward PV destroyed.'],
    scoring: ['65 PV destroyed: 1 point · 130 PV: 2 · 195 PV: 3 · every unit: 4.'],
    win: ['Destroy every enemy unit by End Phase step 4 to win outright.', 'At time: most points.'],
    map: [],
  },
  {
    number: 6, name: 'Overrun', page: 21,
    dimensions: [DOWN_TO_BACK_ROWS],
    objective: "Control zones A and B and the opponent's home zone by combined unit size.",
    components: ['3 blue and 3 red tokens to mark zone control'],
    setup: [
      'Each home zone is the 8" nearest that player\'s home edge.',
      'The middle of the table splits at the centre line into zones A and B.',
    ],
    rules: [
      'In End Phase step 4, the greater combined size of grounded, dismounted units controls a zone. A tie contests it and clears control.',
      'A base across a border counts where most of it sits; if split evenly, declare the zone when it ends its move.',
      'You must have a unit in a zone to keep it.',
    ],
    scoring: ['Zones A and B: 1 point each. The opponent\'s home zone: 2 points.', 'Points are counted at the end of the game.'],
    win: ['Control A, B and the enemy home zone in one End Phase to win outright.', 'At time: most points, then whoever holds the enemy home zone.'],
    map: [
      { kind: 'zone', y: 4, text: 'Blue home zone' },
      { kind: 'line', y: BLUE_ROW },
      { kind: 'zone', y: 14.5, text: 'A' },
      { kind: 'line', y: CENTRE_LINE },
      { kind: 'zone', y: 27.5, text: 'B' },
      { kind: 'line', y: RED_ROW },
      { kind: 'zone', y: 38, text: 'Red home zone' },
    ],
  },
  {
    number: 7, name: 'Headhunter', page: 22,
    dimensions: [],
    objective: 'Destroy the two enemy Command Units, then capture the tokens they leave.',
    components: ['2 blue and 2 red 1" tokens'],
    setup: [
      'No templates on the table at the start.',
      'As you deploy, name two Command Units. One must be your highest-PV deployed unit (your choice on a tie); neither may be CI or BA.',
    ],
    rules: [
      'A destroyed Command Unit is replaced by a 1" token of its side\'s colour.',
      'Capture an enemy token with a grounded, uncontested, dismounted unit in End Phase step 1.',
      'Friendly units can contest their own side\'s tokens but not capture them.',
    ],
    scoring: ['1 point per Command Unit destroyed, 1 more per token captured.'],
    win: ['Destroy both enemy Command Units and capture both tokens to win outright.', 'At time: most points.'],
    map: [],
  },
  {
    number: 8, name: 'Hold the Line', page: 23,
    dimensions: [{ ...ACROSS_BACK_ROWS, at: 5 }, DOWN_TO_BACK_ROWS],
    objective: "Capture all three of the opponent's 1\" objectives near their home edge.",
    components: ['3 blue and 3 red 1" OATs'],
    setup: ['Each player places their three OATs on the home-edge side of the line 8" in: one in the middle, one 10" to each side.'],
    rules: [
      'Overlap an enemy OAT with a grounded or dismounted unit in End Phase step 4 to capture it; then take it off the table.',
      'You may stand on your own OATs. OATs can\'t be contested.',
    ],
    scoring: ['Left and right objectives: 1 point each. Centre: 2 points.'],
    win: ['Capture all three enemy OATs to win outright.', 'At time: most OATs captured.'],
    map: [
      { kind: 'line', y: BLUE_ROW },
      { kind: 'line', y: RED_ROW },
      ...[LEFT, MID, RIGHT].flatMap((x): MapFeature[] => [
        { kind: 'oat', x, y: BLUE_ROW - 0.5, diameter: 1, color: 'blue' },
        { kind: 'oat', x, y: RED_ROW + 0.5, diameter: 1, color: 'red' },
      ]),
    ],
  },
  {
    number: 9, name: 'Under Pressure', page: 24, beta: true,
    dimensions: [ACROSS_BACK_ROWS, { axis: 'x', stops: [0, 6, MID, 30, TABLE.width], at: 17.5 }, DOWN_TO_BACK_ROWS],
    objective: "Hold the pressure plates to open the opponent's bunker doors, then damage the bunkers (20 HP each).",
    components: ['Three plain 3" OATs (the pressure plates)', '2 blue and 2 red 3" bunker templates'],
    setup: [
      'The plates go on the centre line: one in the middle, one 12" to each side.',
      'Each side\'s bunkers go 13" from the centre line toward its home edge, 10" either side of the middle, doors facing the centre.',
    ],
    rules: [
      'At the end of the Movement Phase, combined size on a plate opens enemy doors: size 1 on a side plate opens the bunker on that side; size 4 on the middle plate opens both.',
      'Doors close in End Phase step 2. A closed bunker takes no damage and can\'t be infiltrated.',
      'Bunkers: immobile, size 4, 20 HP, Bunker line of sight, any damage while open. CI and BA may infiltrate open enemy bunkers.',
      'You can\'t open your own doors. Plates can\'t be contested.',
    ],
    scoring: ['1 point for every 10 damage to a single bunker.', 'Listed as Pressure Plate on the roll table.'],
    win: ['First to 4 points wins.', 'At time: most points, then most bunkers destroyed, then most bunker damage.'],
    map: [
      { kind: 'oat', x: 6, y: CENTRE_LINE, diameter: 3, color: 'neutral', label: '1', name: 'Side pressure plate (size 1)' },
      { kind: 'oat', x: MID, y: CENTRE_LINE, diameter: 3, color: 'neutral', label: '4', name: 'Middle pressure plate (size 4)' },
      { kind: 'oat', x: 30, y: CENTRE_LINE, diameter: 3, color: 'neutral', label: '1', name: 'Side pressure plate (size 1)' },
      ...backRowBunkers('forward', true),
    ],
  },
  {
    number: 10, name: 'Stranglehold', page: 25, beta: true,
    dimensions: [ACROSS_BACK_ROWS, DOWN_TO_BACK_ROWS],
    objective: "Destroy the opponent's encampments with aimed shots and outnumber them in their half.",
    components: ['2 blue and 2 red 3" bunker templates (the encampments)'],
    setup: [
      'Each side\'s encampments go 13" from the centre line toward its home edge, 10" either side of the middle, doors facing the centre.',
      'The centre line splits the table into each player\'s zone of control.',
    ],
    rules: [
      'A unit on the centre line declares its zone when it ends its move; if it doesn\'t, it\'s in its own.',
      'Destroy an encampment with an aimed shot: a unit with at least 1 short-range damage, touching the door, rolls 2D6 against Skill + 2 + its movement modifier in place of its attack.',
      'A destroyed encampment is removed; units on it, outside the wedge, take 3 damage.',
      'Encampments can\'t be infiltrated or physically attacked.',
    ],
    scoring: ['1 point per encampment destroyed.', "1 point each End Phase you have the greater combined size in the opponent's half."],
    win: ['First to 4 points wins.', 'At time: most points, then most encampments destroyed.'],
    map: [
      ...backRowBunkers('forward', false),
      { kind: 'line', y: CENTRE_LINE },
      { kind: 'zone', y: 14.5, text: 'Blue zone of control' },
      { kind: 'zone', y: 27.5, text: 'Red zone of control' },
    ],
  },
]

const COLOR_NAMES: Record<MapColor, string> = { blue: 'Blue', red: 'Red', neutral: '', orange: 'Orange', purple: 'Purple', green: 'Green' }
const DOOR_NAMES: Record<DoorFacing, string> = { up: 'door faces the blue edge', down: 'door faces the red edge', left: 'door faces left', right: 'door faces right' }

const inches = (n: number) => `${n}"`

function across(x: number): string {
  if (x === TABLE.width / 2) return 'centred side to side'
  return x < TABLE.width / 2 ? `${inches(x)} from the left edge` : `${inches(TABLE.width - x)} from the right edge`
}

function down(y: number): string {
  if (y === TABLE.depth / 2) return 'on the centre line'
  return y < TABLE.depth / 2 ? `${inches(y)} from the blue edge` : `${inches(TABLE.depth - y)} from the red edge`
}

/** Where each template goes, measured from the table edges to its centre, one line each, for setting up the table. */
export function placements(scenario: Scenario): string[] {
  return scenario.map.flatMap(f => {
    switch (f.kind) {
      case 'oat': {
        const name = f.name ?? `${COLOR_NAMES[f.color]} ${f.diameter}" OAT`.trim()
        return [`${name}: ${across(f.x)}, ${down(f.y)}.`]
      }
      case 'bunker':
        return [`${COLOR_NAMES[f.color]} bunker: ${across(f.x)}, ${down(f.y)}, ${DOOR_NAMES[f.door]}.`]
      case 'line':
        return [`Line across the table ${down(f.y)}.`]
      case 'zone':
        return []
    }
  })
}

export function scenarioByNumber(number: number | null): Scenario | undefined {
  return SCENARIOS.find(s => s.number === number)
}

/** Rolls a scenario: a D10 on the roll table, rerolling beta scenarios when they're left out. */
export function rollScenario(includeBeta: boolean, random: () => number = Math.random): number {
  const pool = SCENARIOS.filter(s => includeBeta || !s.beta)
  return pool[Math.floor(random() * pool.length)].number
}

/** Stand Up Fight's points for the PV destroyed: 65, 130 and 195 PV, or 4 when every unit is destroyed. */
export function standUpFightPoints(destroyedPv: number, allDestroyed: boolean): number {
  if (allDestroyed) return 4
  return destroyedPv >= 195 ? 3 : destroyedPv >= 130 ? 2 : destroyedPv >= 65 ? 1 : 0
}
