/** Lets the keyboard go on from another place, when the one it was at disappears. */
export const goTo = (id: string) => document.getElementById(id)?.focus()
