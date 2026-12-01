# An OMNI reconfiguration changes the roster when it is made

Reconfiguring an OMNI happens in Sortie Setup step 5, before the battle, so the player plays the sortie with the new configuration. Waiting for completion to change the roster (ADR 0002) left the player paying for a configuration they couldn't see or use. So reconfiguring is the one exception to ADR 0002: the roster's unit changes right away, and the sortie records the unit as it was before (`fromUnit` on the purchase).

## Consequences

- Undoing the reconfiguration, or deleting its draft sortie, puts the old configuration back. The unit keeps the pilot, SP and photo it has at that point.
- Completing the sortie doesn't change the unit again, and reopening it doesn't undo the reconfiguration; it is part of the setup, not the results.
- A Failed Sortie still changes nothing else (ADR 0001), but its reconfigured OMNIs stay, and their SP is charged on the Campaign Log.
- While the force is being set up (ADR 0009), the Starting Warchest uses the PV from before the reconfiguration, so the change is paid for once, as a purchase.
- Saves from before this change have no `fromUnit`. Their reconfigurations are applied on completion as before, and the sortie shows the new configuration in the meantime.
