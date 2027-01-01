/** Warns that starting over throws away the new campaign still being set up. */
export function SetupDiscardWarning({ name }: { name: string }) {
  return <>This discards the setup in progress{name ? `: ${name}` : ''}.</>
}
