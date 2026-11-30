/**
 * Subscriber password gate (the ONE line to change is SUBSCRIBER_PASSWORD_SHA256).
 * Store only the SHA-256 hex of the password, never the password itself:
 *   npm run hash-password -- "the subscriber password"
 * PREVIEW PLACEHOLDER below: replace before going live.
 * This is a light gate in the browser, not real security.
 */
export const SUBSCRIBER_PASSWORD_SHA256 = '59e2c16b6fca496f734c746302045c9f37d891b65ba5f8831fc4925372cc554c'
