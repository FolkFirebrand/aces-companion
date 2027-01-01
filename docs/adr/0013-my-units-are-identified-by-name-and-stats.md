# My Units are identified by name and stats

MekBay's exports give no unit ID (the Classic BattleTech CSV's `group` column is shared by several units, and the Alpha Strike CSV has no ID at all), so a Custom Unit in My Units is identified by its name and stats together. An upload whose name and stats match an entry changes nothing; the same name with different stats is a new version, saved as "Name (2)", "(3)" and so on, and never replaces the old one. Stats are type, Size, PV and the card stats (move, TMM, armor, structure, damage, overheat, specials); a Classic BattleTech export has none of the card stats, so its BV and tonnage stand in for them. The same rule applies to every way in: force files, MekBay and MegaMek uploads, and Campaign Files.

## Consequences

- My Units live on the device, shared by every campaign, and travel in the Campaign File: downloading one carries all of them, and loading one adds them under the rule above, deleting nothing.
- A force picked from My Units holds its own copy, so a new version or a removal never changes a force already using it.
- Once the PV calculator exists, a calculated PV must not make a re-upload of the same design look like a new version.
