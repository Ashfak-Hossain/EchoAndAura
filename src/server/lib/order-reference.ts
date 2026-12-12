import { randomInt } from 'node:crypto';

/**
 * Human-facing order reference, e.g. `RY-7K3M9Q`. The buyer types it into
 * the bKash "reference" field and reads it back over the phone, so the
 * alphabet drops the characters people confuse (0/O, 1/I/L). Six characters
 * of a 31-symbol alphabet is ~887 M values: collisions are rare, and the
 * UNIQUE constraint on orders.reference plus a retry in the service handle
 * the rest. It is NOT a secret — the order page URL uses the uuid.
 *
 * The prefix was `EA-` until the rename to Ryyvex (ADR-096). No order had
 * been placed, so an `EA-` reference is simply invalid now: nothing reads it.
 */
// Goes into a RegExp unescaped and must end in '-': keep it letters plus '-'.
export const ORDER_REFERENCE_PREFIX = 'RY-';
export const ORDER_REFERENCE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const ORDER_REFERENCE_LENGTH = 6;
export const ORDER_REFERENCE_PATTERN = new RegExp(
  `^${ORDER_REFERENCE_PREFIX}[${ORDER_REFERENCE_ALPHABET}]{${ORDER_REFERENCE_LENGTH}}$`,
);

/**
 * The stored form of what someone typed: "RY-7K3M9Q", "RY7K3M9Q" and
 * "7K3M9Q" all become "RY-7K3M9Q". Expects upper case. Anything else, spaces
 * included, comes back as a string ORDER_REFERENCE_PATTERN refuses.
 *
 * Six characters are always the body, even when they start with R and Y
 * (both are in the alphabet): "RY7K3M" is RY-RY7K3M, not RY-7K3M.
 */
export function withOrderReferencePrefix(upper: string): string {
  if (upper.length === ORDER_REFERENCE_LENGTH) return ORDER_REFERENCE_PREFIX + upper;
  const bare = ORDER_REFERENCE_PREFIX.slice(0, -1);
  const body = upper.startsWith(ORDER_REFERENCE_PREFIX)
    ? upper.slice(ORDER_REFERENCE_PREFIX.length)
    : upper.startsWith(bare)
      ? upper.slice(bare.length)
      : upper;
  return ORDER_REFERENCE_PREFIX + body;
}

/** `random(n)` returns an integer in [0, n); defaults to crypto. Injectable for tests. */
export function generateOrderReference(random: (max: number) => number = randomInt): string {
  let body = '';
  for (let i = 0; i < ORDER_REFERENCE_LENGTH; i++) {
    body += ORDER_REFERENCE_ALPHABET[random(ORDER_REFERENCE_ALPHABET.length)];
  }
  return ORDER_REFERENCE_PREFIX + body;
}
