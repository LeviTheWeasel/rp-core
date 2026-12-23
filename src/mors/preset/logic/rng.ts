// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 the rp-core authors
//
// The draw stream of MORS Logic (MORS Preset v0 spec §7.7; lead's note D-272). Draw k of a generation is
// u = (x_k >> 11) / 2^53, where x_k is the k-th output (0-based) of SplitMix64 seeded with the generation's
// 64-bit seed: the state seed + (k + 1) * 0x9E3779B97F4A7C15 (wrapping) passed through the SplitMix64 mixing
// function, which §7.7 (rev 4) spells out: z ← (z ⊕ (z >> 30)) × 0xBF58476D1CE4E5B9; z ← (z ⊕ (z >> 27)) ×
// 0x94D049BB133111EB; the result z ⊕ (z >> 31), modulo 2^64 with logical shifts (the constants below). Everything
// is BigInt so the 64-bit arithmetic is exact; a draw is a pure function of (seed, k), so a draw index fixes its value
// whatever else happened in the assembly.

const MASK = (1n << 64n) - 1n;
const GOLDEN = 0x9e3779b97f4a7c15n;
const TWO_53 = 2 ** 53;

/** The k-th output (0-based) of SplitMix64 seeded with `seed` (taken modulo 2^64). */
export function splitmix64(seed: bigint, k: number): bigint {
  let z = (BigInt.asUintN(64, seed) + BigInt(k + 1) * GOLDEN) & MASK;
  z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & MASK;
  z = ((z ^ (z >> 27n)) * 0x94d049bb133111ebn) & MASK;
  return z ^ (z >> 31n);
}

/** Draw `k` as a number in [0, 1): the top 53 bits of x_k over 2^53. */
export function drawU(seed: bigint, k: number): number {
  return Number(splitmix64(seed, k) >> 11n) / TWO_53;
}

/**
 * A seed from a decimal string, a `0x…` hex string, a non-negative safe integer or a bigint; reduced modulo
 * 2^64. Returns undefined for anything else (a seed above 2^53 must be given as a string to survive JSON).
 */
export function parseSeed(seed: unknown): bigint | undefined {
  if (typeof seed === 'bigint') return BigInt.asUintN(64, seed);
  if (typeof seed === 'number') {
    return Number.isSafeInteger(seed) && seed >= 0 ? BigInt(seed) : undefined;
  }
  if (typeof seed !== 'string') return undefined;
  if (/^0x[0-9a-fA-F]{1,16}$/.test(seed)) return BigInt(seed);
  if (/^[0-9]{1,20}$/.test(seed)) {
    const v = BigInt(seed);
    return v <= MASK ? v : undefined;
  }
  return undefined;
}

/** The seed as `0x` + 16 lowercase hex digits (for traces). */
export function seedHex(seed: bigint): string {
  return '0x' + BigInt.asUintN(64, seed).toString(16).padStart(16, '0');
}
