// Refreshes the copy of the Master Unit List's data in data/mul/ (ADR 0012).
//
//   npm run refresh:mul                    uses the installed Chrome
//   npm run refresh:mul -- --channel msedge uses Edge instead
//
// The MUL sits behind a Cloudflare check that plain downloads fail, so this opens the site in a real browser and
// saves the data files its search page loads. Faction groups aren't in those files: they're kept by hand in
// data/mul/faction-groups.json. Commit data/mul/, then run npm run build:unit-list.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

const MUL = 'https://masterunitlist.battletech.com'
const FILES = ['units', 'availability', 'eras', 'factions']
const outDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'data', 'mul')

const channelIndex = process.argv.indexOf('--channel')
const channel = channelIndex > -1 ? process.argv[channelIndex + 1] : 'chrome'

// Keeps the data files the search page loads for itself, once the browser has passed the site's Cloudflare check.
// If the check asks for it, solve it by hand in the browser window.
const browser = await chromium.launch({ channel, headless: false })
try {
  const page = await browser.newPage()
  const loaded = new Map()
  page.on('response', async response => {
    const file = /\/data\/([^/?]+\.json)$/.exec(new URL(response.url()).pathname)?.[1]
    if (!file || !response.ok() || !response.headers()['content-type']?.includes('json')) return
    try { loaded.set(file, await response.json()) } catch { /* the page navigated away before the body arrived */ }
  })
  console.log(`Opening ${MUL} …`)
  await page.goto(MUL)
  const has = () => loaded.has('manifest.json') && FILES.every(name => loaded.has(loaded.get('manifest.json').files[name]))
  for (let waited = 0; !has(); waited++) {
    if (waited === 120) throw new Error('The search page never loaded all its data files; the Cloudflare check may need solving by hand in the browser window.')
    await page.waitForTimeout(1000)
  }
  const manifest = loaded.get('manifest.json')
  const data = {}
  for (const name of FILES) {
    data[name] = loaded.get(manifest.files[name])
    console.log(`  ${manifest.files[name]}`)
  }

  mkdirSync(outDir, { recursive: true })
  // The manifest's hashed file names stand in for a version: the unit list's file name records it.
  const version = FILES.map(name => manifest.files[name].split('.')[1]).join('-')
  for (const name of FILES) writeFileSync(join(outDir, `${name}.json`), JSON.stringify(data[name]))
  writeFileSync(join(outDir, 'source.json'), JSON.stringify({ source: MUL, version, files: manifest.files, fetchedAt: new Date().toISOString() }, null, 2) + '\n')
  console.log(`Wrote data/mul/: ${data.units.length} units, ${data.factions.length} factions, ${data.eras.length} eras (version ${version}).`)

  // Groups aren't in the data files, only on the MUL's factions page, so faction-groups.json is kept by hand.
  const groups = JSON.parse(readFileSync(join(outDir, 'faction-groups.json'), 'utf8'))
  const ungrouped = data.factions.filter(f => !groups[f.name]).map(f => f.name)
  if (ungrouped.length) console.log(`Add these to data/mul/faction-groups.json, grouped as on ${MUL}/factions: ${ungrouped.join(', ')}`)
} finally {
  await browser.close()
}
