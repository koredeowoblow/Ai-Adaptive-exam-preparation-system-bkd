/**
 * Seedable Pseudo-Random Number Generator (Mulberry32)
 *
 * Ensures deterministic, reproducible simulations and automated testing
 * when a seed is provided, falling back to standard Math.random otherwise.
 */
export function createPRNG(seed?: number | string): () => number {
  if (seed === undefined || seed === null) {
    return Math.random;
  }

  let numericSeed: number;
  if (typeof seed === 'string') {
    let hash = 0;
    for (let i = 0; i < seed.length; i++) {
      hash = (Math.imul(31, hash) + seed.charCodeAt(i)) | 0;
    }
    numericSeed = hash;
  } else {
    numericSeed = Math.floor(seed);
  }

  return function mulberry32() {
    numericSeed |= 0;
    numericSeed = (numericSeed + 0x6d2b79f5) | 0;
    let t = Math.imul(numericSeed ^ (numericSeed >>> 15), 1 | numericSeed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

