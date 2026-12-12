import { describe, expect, it } from 'vitest';
import {
  ORDER_REFERENCE_ALPHABET,
  ORDER_REFERENCE_PATTERN,
  generateOrderReference,
  withOrderReferencePrefix,
} from '@/server/lib/order-reference';

describe('generateOrderReference', () => {
  it('is RY- plus six characters from the unambiguous alphabet', () => {
    for (let i = 0; i < 200; i++) {
      const ref = generateOrderReference();
      expect(ref).toMatch(ORDER_REFERENCE_PATTERN);
    }
    for (const c of '0O1IL') expect(ORDER_REFERENCE_ALPHABET).not.toContain(c);
  });

  it('builds an anchored pattern from the prefix and alphabet', () => {
    // A prefix with regex characters would change this; catch it on a rename.
    expect(ORDER_REFERENCE_PATTERN.source).toBe('^RY-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$');
  });

  it('is deterministic under an injected RNG', () => {
    expect(generateOrderReference(() => 0)).toBe('RY-AAAAAA');
    expect(generateOrderReference((n) => n - 1)).toBe('RY-999999');
  });
});

describe('withOrderReferencePrefix', () => {
  it('gives the stored form with, without or with half the prefix', () => {
    for (const raw of ['RY-7K3M9Q', 'RY7K3M9Q', '7K3M9Q']) {
      expect(withOrderReferencePrefix(raw)).toBe('RY-7K3M9Q');
    }
  });

  it('reads six characters as the body even when they start with RY', () => {
    // R and Y are both in the alphabet, so a bare body can begin with them.
    expect(withOrderReferencePrefix('RY7K3M')).toBe('RY-RY7K3M');
    expect(withOrderReferencePrefix('RY7K3M')).toMatch(ORDER_REFERENCE_PATTERN);
    expect(withOrderReferencePrefix('RYRY7K3M')).toBe('RY-RY7K3M');
  });

  it('refuses the old EA- prefix: no EA- order was ever placed', () => {
    for (const raw of ['EA-7K3M9Q', 'EA7K3M9Q']) {
      expect(withOrderReferencePrefix(raw)).not.toMatch(ORDER_REFERENCE_PATTERN);
    }
    expect(ORDER_REFERENCE_PATTERN.test('EA-7K3M9Q')).toBe(false);
  });

  it('leaves a malformed term malformed', () => {
    for (const raw of ['', 'RY-', '7K3M9', 'RY7K3M9', 'RY-7K3M9Q1', 'RY-0O1IL2', 'RY 7K3M9Q']) {
      expect(withOrderReferencePrefix(raw)).not.toMatch(ORDER_REFERENCE_PATTERN);
    }
  });
});
