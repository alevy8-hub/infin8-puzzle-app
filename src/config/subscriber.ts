/**
 * Subscriber password gate (the ONE line to change is SUBSCRIBER_PASSWORD_SHA256).
 * Store only the SHA-256 hex of the password, never the password itself:
 *   npm run hash-password -- "the subscriber password"
 * Set from the real subscriber password (hash only).
 * This is a light gate in the browser, not real security.
 */
export const SUBSCRIBER_PASSWORD_SHA256 = 'd899f8c8cf31bcd3d9b7693685e174e1d0db332dee776819a0777037f63ecac5'
