// Core of the "jokr-fair-1" scheme. No dependency: Web Crypto only, so the same file runs in Node.js (>= 20) and in a browser.
//
// Per-player games (every game except Crash):
//   - the server holds a 32-byte server seed and publishes only serverSeedHash = SHA-256(serverSeed) before any bet;
//   - the player holds a client seed, which they can change;
//   - nonce = index of the bet made with this pair of seeds (0, 1, 2, ...);
//   - when the player rotates their seeds, the server seed is revealed and every past bet can be recomputed.
//
// Random words:  block_c = HMAC-SHA256(key = serverSeed, message = `${clientSeed}:${nonce}:${tag}:${c}`) for c = 0, 1, 2, ...
//                each 32-byte block is read as eight 32-bit big-endian words. `tag` separates the uses within one bet
//                ('dice', 'dice:round', 'mines', 'duel:3', ...).
// Uniform integer in [0, n): a word u is accepted when u < floor(2^32 / n) * n (rejection sampling, no modulo bias); result u mod n.
// Float in [0, 1): u / 2^32.

const enc = new TextEncoder();
const subtle = globalThis.crypto?.subtle;
if (!subtle) throw new Error('Web Crypto (crypto.subtle) is required: use Node.js >= 20 or a browser over HTTPS / localhost.');

export const SCHEME = 'jokr-fair-1';
/** Return to player of Dice, Wheel, Coinflip and Hilo as an exact ratio: payout = stake x multiplier x RTP_NUM / RTP_DEN. */
export const RTP_NUM = 99001;
export const RTP_DEN = 100000;

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

export async function sha256Hex(text) { return hex(await subtle.digest('SHA-256', enc.encode(String(text)))); }

async function hmacBytes(key, message) {
  const k = await subtle.importKey('raw', enc.encode(String(key)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await subtle.sign('HMAC', k, enc.encode(String(message))));
}
export async function hmacSha256Hex(key, message) { return hex(await hmacBytes(key, message)); }

/** Validates and normalises the { serverSeed, clientSeed, nonce } of a bet. */
export function seedsOf(p) {
  if (!p || typeof p.serverSeed !== 'string' || !p.serverSeed) throw new Error('serverSeed is required (the revealed server seed)');
  if (typeof p.clientSeed !== 'string' || !p.clientSeed) throw new Error('clientSeed is required');
  const nonce = Number(p.nonce);
  if (!Number.isInteger(nonce) || nonce < 0) throw new Error('nonce must be an integer >= 0');
  return { serverSeed: p.serverSeed, clientSeed: p.clientSeed, nonce };
}

/** Checks the commitment: SHA-256(serverSeed) must equal the hash that was shown before the bet. */
export async function commitment(p) {
  const serverSeedHash = await sha256Hex(p.serverSeed);
  const out = { serverSeedHash };
  if (p.serverSeedHash != null && p.serverSeedHash !== '') out.hashMatches = serverSeedHash === String(p.serverSeedHash).toLowerCase();
  return out;
}

/** Stream of 32-bit words bound to one bet and one tag: int(n) without bias, float() in [0, 1), word() raw. */
export function drawer(serverSeed, clientSeed, nonce, tag) {
  let c = 0, buf = null, o = 32;
  const next = async () => {
    if (o + 4 > 32) { buf = await hmacBytes(serverSeed, `${clientSeed}:${nonce}:${tag}:${c++}`); o = 0; }
    const v = (buf[o] * 0x1000000) + (buf[o + 1] << 16) + (buf[o + 2] << 8) + buf[o + 3];
    o += 4;
    return v >>> 0;
  };
  return {
    word: next,
    async int(n) {
      if (!Number.isInteger(n) || n < 1 || n > 0x1_0000_0000) throw new Error('int(n): n must be an integer in [1, 2^32]');
      const max = Math.floor(0x1_0000_0000 / n) * n;
      for (;;) { const u = await next(); if (u < max) return u % n; }
    },
    async float() { return (await next()) / 0x1_0000_0000; },
  };
}

/** Fisher-Yates shuffle (returns a copy) driven by a drawer. */
export async function shuffle(arr, d) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = await d.int(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/**
 * Provable stochastic rounding of an exact payout num / den (plain integers).
 * The integer part q is always paid. When there is a remainder r, one more unit is paid when draw < r, where draw is a
 * uniform integer in [0, den) taken from the tag `${game}:round`. The extra unit is therefore paid with probability
 * exactly r / den: the expected payout equals the exact payout, whatever the stake.
 */
export async function roundStochastic(seeds, game, num, den) {
  if (!Number.isSafeInteger(num) || !Number.isSafeInteger(den) || num < 0 || den <= 0) throw new Error('roundStochastic: safe integers expected (num >= 0, den > 0)');
  const q = Math.floor(num / den), r = num - q * den;
  if (r === 0) return { payout: q, q, r, den, draw: null, up: false };
  const draw = await drawer(seeds.serverSeed, seeds.clientSeed, seeds.nonce, `${game}:round`).int(den);
  const up = draw < r;
  return { payout: q + (up ? 1 : 0), q, r, den, draw, up };
}

/**
 * Same rounding for any fraction (BigInt), used by the chained games whose cumulative multipliers exceed 2^32.
 * k = bit length of den; u = k bits read from the tag `${game}:round` (32-bit words concatenated, truncated to k bits);
 * u is accepted when u < floor(2^k / den) * den, otherwise the next words are read; one more unit is paid when (u mod den) < r.
 */
export async function roundStochasticBig(seeds, game, num, den) {
  num = BigInt(num); den = BigInt(den);
  if (den <= 0n || num < 0n) throw new Error('roundStochasticBig: num >= 0 and den > 0 expected');
  const q = num / den, r = num - q * den;
  if (r === 0n) return { payout: Number(q), q: Number(q), r: '0', den: den.toString(), u: null, up: false };
  const k = BigInt(den.toString(2).length);
  const words = Number((k + 31n) / 32n);
  const limit = ((1n << k) / den) * den;
  const d = drawer(seeds.serverSeed, seeds.clientSeed, seeds.nonce, `${game}:round`);
  let u;
  for (;;) {
    let v = 0n;
    for (let i = 0; i < words; i++) v = (v << 32n) | BigInt(await d.word());
    v &= (1n << k) - 1n;
    if (v < limit) { u = v; break; }
  }
  const up = (u % den) < r;
  return { payout: Number(q + (up ? 1n : 0n)), q: Number(q), r: r.toString(), den: den.toString(), u: u.toString(), up };
}

export const gcd = (a, b) => { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) { [a, b] = [b, a % b]; } return a; };

/** Optional stake: undefined / null / '' means "do not compute the payout". */
export function stakeOf(p) {
  if (p.stake === undefined || p.stake === null || p.stake === '') return null;
  const s = Number(p.stake);
  if (!Number.isInteger(s) || s <= 0) throw new Error('stake must be a whole number of units > 0');
  return s;
}
