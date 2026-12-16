# PV, eras and faction availability come from the Master Unit List

The new Master Unit List (masterunitlist.battletech.com, launched 31 August 2026) publishes its whole catalog as static data files: every unit's PV, which factions could field it in each era, and its eras and factions. It doesn't publish Alpha Strike card stats as data, only on each unit's page. mm-data's PV is calculated by MegaMek and is off for about 7% of units. MekBay's faction file (ADR 0008) copies the old MUL, with factions, eras and lists the new one has dropped. So the unit list now takes PV, eras and faction availability from the MUL, and keeps mm-data for everything else on the card. This replaces ADR 0008 and narrows ADR 0005's "no Master Unit List data".

We take numbers and names only: PV, the era and faction lists, and which faction fields which unit in which era. These are close to plain fact, and this stays a free, non-commercial fan tool. We take no card images, art, unit text or logos.

## Consequences

- The MUL sits behind a Cloudflare check, so builds can't download from it. `npm run refresh:mul` opens it in a real browser and saves its data files to `data/mul/`, which is committed. `npm run build:unit-list` reads only that copy.
- Units are matched by chassis and model, since the MUL has new ids and MegaMek has none of them. Matching ignores case, accents and punctuation, and has a few fallbacks plus an alias list (`MUL_ALIASES`). It never guesses between two candidates. The build lists every unit it couldn't match in `data/mul/unmatched.txt`.
- A unit the MUL doesn't list keeps MegaMek's PV and has no faction availability. That's about a quarter of the list: mostly MegaMek's generated infantry and non-canon designs, plus Shrapnel and Force Manual variants the MUL leaves out. The MUL also has no availability for some of the units it does list.
- Eras are the MUL's 12, named and dated as there; the Republic Age is now Early and Late Republic. Forces save an era by its MUL id, and the build stops if the MUL's eras change. Saved Wolfnet forces move over: a force saved in the Republic Age has its era cleared for the player to choose again.
- Factions are the MUL's 71, grouped as on its factions page (Inner Sphere, Clan, Periphery, Mercenary, Other). The data files have no groups, so `data/mul/faction-groups.json` is kept by hand, and the build stops if a faction is missing from it. Saved Wolfnet forces with a renamed faction get its new name.
- Wolfnet 350 goes by the MUL as it is now. The AS350 rules (v3.2) still mention General Lists and a Unique unit allowance, but the new MUL has neither, so a force is checked against its one faction in its era. Extinct units need no rule of their own: the MUL lists no faction for them in that era.
- The MUL dropped Rules and Technology Levels. The Experimental and Unofficial bans keep MegaMek's rules level.
- Units already on a roster or in a saved Wolfnet force keep the PV they were added with.
