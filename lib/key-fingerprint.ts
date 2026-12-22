// SHA-256 of the signing key's public half (SPKI, DER), the same as public-key/third-strike-signing.pem in the
// repository. The browser check compares the key the site serves with this value; tests/unit/signing.test.ts holds
// the two together.
export const KEY_FINGERPRINT = "20fcbbf75184b3bdc7e44bd38e5a52198673c1612ecd0346dc93692592b96373";
