/**
 * The secret of a private link. The browser makes it, so that a booking can be sent again
 * after a lost answer without booking twice. 32 random bytes as base64url: 43 characters.
 */
export function newToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace('=', '')
}

/** Whether a link can be right at all. Some apps cut long links off, or add signs. */
export const isToken = (text: string) => /^[\w-]{43}$/.test(text)
