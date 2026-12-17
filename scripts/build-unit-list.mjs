// Builds the unit list from MegaMek's generated unit catalog (ADR 0005, #34), with PV, eras and faction
// availability from the copy of the Master Unit List's data in data/mul/ (ADR 0012; refresh it with npm run refresh:mul).
//
//   npm run build:unit-list                       downloads the catalog from MekBay
//   npm run build:unit-list -- --input units.json uses a catalog file already downloaded
//   add --mm-data-sha <commit> to pin the unit icons to a given mm-data commit (default: its latest)
//
// Writes public/unit-list/units-<catalog version>-<mm-data commit>-<MUL version>-<contents>.json (CC BY-NC-SA 4.0, with LICENSE.txt beside it),
// src/lib/unit-list/manifest.ts, which tells the app which file to load, and data/mul/unmatched.txt, the units not
// found on the MUL. Commit all of them.
import { createHash } from 'node:crypto'
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { convertCatalog, mulDataProblems, unitListFactions, unitListName } from '../src/lib/unit-list/convert.ts'

const CATALOG_URL = 'https://db.mekbay.com/units.json'
const MUL_URL = 'https://masterunitlist.battletech.com'
const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const outDir = join(root, 'public', 'unit-list')
const mulDir = join(root, 'data', 'mul')

const inputIndex = process.argv.indexOf('--input')
let catalog
if (inputIndex > -1) {
  catalog = JSON.parse(readFileSync(process.argv[inputIndex + 1], 'utf8'))
} else {
  console.log(`Downloading ${CATALOG_URL} …`)
  const response = await fetch(CATALOG_URL)
  if (!response.ok) throw new Error(`Download failed: HTTP ${response.status}`)
  catalog = await response.json()
}

// PV, eras and faction availability come from the MUL (ADR 0012).
const readMul = name => JSON.parse(readFileSync(join(mulDir, name), 'utf8'))
const mul = {
  version: readMul('source.json').version,
  units: readMul('units.json'),
  availability: readMul('availability.json'),
  eras: readMul('eras.json'),
  factions: readMul('factions.json'),
  groups: readMul('faction-groups.json'),
}
const problems = mulDataProblems(mul)
if (problems.length) throw new Error(`Can't build from data/mul/:\n${problems.join('\n')}`)

// Unit icons come from mm-data at one pinned commit (ADR 0006); icons it doesn't have are dropped.
const GITHUB_API = 'https://api.github.com/repos/MegaMek/mm-data'
async function github(path) {
  const response = await fetch(`${GITHUB_API}/${path}`, { headers: { Accept: 'application/vnd.github+json' } })
  if (!response.ok) throw new Error(`GitHub ${path}: HTTP ${response.status}`)
  return response.json()
}
const shaIndex = process.argv.indexOf('--mm-data-sha')
const iconsCommit = shaIndex > -1 ? process.argv[shaIndex + 1] : (await github('commits/main')).sha
const imagesDir = await github(`contents/data/images?ref=${iconsCommit}`)
const unitsTree = await github(`git/trees/${imagesDir.find(d => d.name === 'units').sha}?recursive=1`)
if (unitsTree.truncated) throw new Error('The mm-data icon tree was truncated; cannot check icon paths.')
const iconPaths = new Set(unitsTree.tree.filter(t => t.type === 'blob').map(t => t.path))

const catalogVersion = String(catalog.version)
// The MUL version is its data files' hashes; the first seven of the units file's stand in for it in the file name.
const mulVersion = mul.version
const units = convertCatalog(catalog.units, iconPaths, mul)
const file = {
  source: `MegaMek's generated unit catalog (from MegaMek Data, https://github.com/MegaMek/mm-data), as published by MekBay at ${CATALOG_URL}`,
  license: 'CC BY-NC-SA 4.0 (https://creativecommons.org/licenses/by-nc-sa/4.0/)',
  attribution: 'MegaMek Data (C) The MegaMek Team. Trimmed to Alpha Strike stats for Aces Campaign Log.',
  catalogVersion,
  iconsCommit,
  fetchedAt: new Date().toISOString(),
  mulSource: `PV, eras and faction availability per era from the Master Unit List (${MUL_URL}), for units found there`,
  mulVersion,
  factions: unitListFactions(mul),
  units,
}

mkdirSync(outDir, { recursive: true })
for (const old of readdirSync(outDir).filter(f => /^units-.*\.json$/.test(f))) rmSync(join(outDir, old))
// The app caches the list by file name, so the name changes whenever the units do, even from the same sources.
const contents = createHash('sha256').update(JSON.stringify([file.factions, units])).digest('hex').slice(0, 7)
const fileName = `units-${catalogVersion}-${iconsCommit.slice(0, 7)}-${mulVersion.slice(0, 7)}-${contents}.json`
writeFileSync(join(outDir, fileName), JSON.stringify(file))
writeFileSync(join(outDir, 'LICENSE.txt'), `The unit list in this folder is derived from MegaMek Data
(https://github.com/MegaMek/mm-data), (C) The MegaMek Team, via MegaMek's generated
unit catalog as published by MekBay (${CATALOG_URL}).

It is licensed under Creative Commons Attribution-NonCommercial-ShareAlike 4.0
International (CC BY-NC-SA 4.0): https://creativecommons.org/licenses/by-nc-sa/4.0/
For units found on the Master Unit List (${MUL_URL}), PV and faction availability
per era come from there, as do the era and faction names (see the app's ADR 0012). The MUL
publishes no license for this data; BattleTech is (C) Catalyst Game Labs / The Topps Company.

The unit data is not covered by the app's GPL license. Use it only non-commercially, credit the
MegaMek Team, and share anything derived from it under the same license.

MechWarrior Copyright Microsoft Corporation. MegaMek Data was created under Microsoft's
"Game Content Usage Rules" (https://www.xbox.com/en-US/developers/rules) and it is not
endorsed by or affiliated with Microsoft.
`)
writeFileSync(join(root, 'src', 'lib', 'unit-list', 'manifest.ts'), `// Generated by scripts/build-unit-list.mjs. Do not edit by hand.
export const UNIT_LIST = {
  file: '/unit-list/${fileName}',
  catalogVersion: '${catalogVersion}',
  iconsCommit: '${iconsCommit}',
  mulVersion: '${mulVersion}',
  fetchedAt: '${file.fetchedAt}',
  count: ${units.length},
} as const
`)

// The units not found on the MUL keep MegaMek's PV and have no availability; listed so aliases can be added.
const unmatched = units.filter(u => !u.mulId)
const byType = Object.entries(Object.groupBy(unmatched, u => u.type)).map(([type, list]) => `${type} ${list.length}`).join(', ')
writeFileSync(join(mulDir, 'unmatched.txt'), `# Units in the unit list not found on the MUL (${unmatched.length} of ${units.length}: ${byType}).
# They keep MegaMek's PV and have no faction availability. Add an alias to MUL_ALIASES in
# src/lib/unit-list/convert.ts when one is on the MUL under another name.
${unmatched.map(u => `${u.type}\t${unitListName(u)}`).join('\n')}
`)
console.log(`Wrote ${units.length} units (${units.filter(u => u.icon).length} with icons, mm-data ${iconsCommit.slice(0, 7)}) to public/unit-list/${fileName}`)
console.log(`${units.length - unmatched.length} found on the MUL (${units.filter(u => u.factions).length} with availability); ${unmatched.length} not (${byType}), listed in data/mul/unmatched.txt`)
