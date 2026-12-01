// Unit tests of the scheme itself, against values that anyone can recompute with standard tools.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { sha256Hex, hmacSha256Hex, drawer, shuffle, roundStochastic, roundStochasticBig, seedsOf } from '../src/core.mjs';
import { verify } from '../src/index.mjs';
import { PLINKO_TABLES_M100 } from '../src/tables/plinko.mjs';
import { WHEEL_TABLES_M100 } from '../src/tables/wheel.mjs';
import { KENO_TABLES_M100 } from '../src/tables/keno.mjs';
import { minesMultiplier } from '../src/games/mines.mjs';
import { ROULETTE_ODDS, rouletteWins } from '../src/games/roulette.mjs';

const S = { serverSeed: 'f'.repeat(64), clientSeed: 'client', nonce: 7 };

test('SHA-256 and HMAC-SHA256 match the standard test vectors', async () => {
  assert.strictEqual(await sha256Hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.strictEqual(await hmacSha256Hex('key', 'The quick brown fox jumps over the lazy dog'), 'f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8');
});

test('the word stream is HMAC-SHA256(serverSeed, clientSeed:nonce:tag:counter) read as 32-bit big-endian words', async () => {
  const d = drawer(S.serverSeed, S.clientSeed, S.nonce, 'dice');
  const got = []; for (let i = 0; i < 10; i++) got.push(await d.word());
  const want = [];
  for (let c = 0; c < 2; c++) { const h = createHmac('sha256', S.serverSeed).update(`${S.clientSeed}:${S.nonce}:dice:${c}`).digest(); for (let o = 0; o < 32; o += 4) want.push(h.readUInt32BE(o)); }
  assert.deepStrictEqual(got, want.slice(0, 10));
});

test('int(n) rejects the words that would bias the result', async () => {
  // n = 3 x 2^30: only words below 3 x 2^30 are accepted, the top quarter is rejected.
  const n = 3 * 2 ** 30; const d = drawer(S.serverSeed, S.clientSeed, S.nonce, 'bias'); const raw = drawer(S.serverSeed, S.clientSeed, S.nonce, 'bias');
  for (let i = 0; i < 50; i++) { let u; do { u = await raw.word(); } while (u >= n); assert.strictEqual(await d.int(n), u % n); }
});

test('shuffle returns a permutation', async () => {
  const a = await shuffle([...Array(52).keys()], drawer(S.serverSeed, S.clientSeed, S.nonce, 'x'));
  assert.deepStrictEqual([...a].sort((x, y) => x - y), [...Array(52).keys()]);
});

test('stochastic rounding pays the whole part, plus one unit with probability remainder / denominator', async () => {
  assert.deepStrictEqual(await roundStochastic(S, 'dice', 200, 100), { payout: 2, q: 2, r: 0, den: 100, draw: null, up: false });
  let ups = 0; const N = 4000;
  for (let nonce = 0; nonce < N; nonce++) { const r = await roundStochastic({ ...S, nonce }, 'dice', 130, 100); assert.ok(r.payout === 1 || r.payout === 2); assert.strictEqual(r.up, r.draw < 30); if (r.up) ups++; }
  assert.ok(Math.abs(ups / N - 0.30) < 0.04, `observed ${ups / N}`);
  let big = 0;
  for (let nonce = 0; nonce < N; nonce++) { const r = await roundStochasticBig({ ...S, nonce }, 'hilo', 10n ** 30n + 3n * 10n ** 29n, 10n ** 30n); if (r.up) big++; }
  assert.ok(Math.abs(big / N - 0.30) < 0.04, `observed ${big / N}`);
});

test('the commitment check compares SHA-256(serverSeed) with the published hash', async () => {
  const hash = createHash('sha256').update(S.serverSeed).digest('hex');
  assert.strictEqual((await verify('dice', { ...S, serverSeedHash: hash })).hashMatches, true);
  assert.strictEqual((await verify('dice', { ...S, serverSeedHash: '0'.repeat(64) })).hashMatches, false);
  assert.throws(() => seedsOf({ serverSeed: 'a', clientSeed: 'b', nonce: -1 }));
  await assert.rejects(() => verify('poker', S));
});

test('paytables: exact return of every table', () => {
  const binom = (n, k) => { let r = 1n; for (let i = 0n; i < BigInt(k); i++) r = (r * (BigInt(n) - i)) / (i + 1n); return r; };
  for (const risk of Object.keys(PLINKO_TABLES_M100)) for (const [rows, t] of Object.entries(PLINKO_TABLES_M100[risk])) {
    assert.strictEqual(t.length, Number(rows) + 1);
    const rtp = Number(t.reduce((a, m, k) => a + BigInt(m) * binom(rows, k), 0n)) / 2 ** Number(rows) / 100;
    assert.ok(rtp >= 0.99 - 1e-12 && rtp <= 0.991, `plinko ${risk} ${rows}: ${rtp}`);
  }
  for (const risk of Object.keys(WHEEL_TABLES_M100)) for (const [n, t] of Object.entries(WHEEL_TABLES_M100[risk])) {
    assert.strictEqual(t.length, Number(n)); assert.strictEqual(t.reduce((a, b) => a + b, 0), 99 * Number(n), `wheel ${risk} ${n}`);
  }
  for (const risk of Object.keys(KENO_TABLES_M100)) for (const [k, t] of Object.entries(KENO_TABLES_M100[risk])) {
    const total = binom(40, 10); let sum = 0n;
    for (let h = 0; h <= Number(k); h++) sum += BigInt(t[h]) * binom(Number(k), h) * binom(40 - Number(k), 10 - h);
    const rtp = Number(sum) / Number(total) / 100;
    assert.ok(rtp >= 0.99 - 1e-12 && rtp <= 0.9911, `keno ${risk} ${k}: ${rtp}`);
  }
});

test('mines multiplier and roulette odds', () => {
  assert.strictEqual(minesMultiplier(0, 3), 1);
  assert.strictEqual(minesMultiplier(1, 1), Math.floor((25 / 24) * 0.9901 * 1e4 + 1e-9) / 1e4);
  // every roulette bet type covers 36 / (odds + 1) pockets
  const cover = { straight: [[7]], dozen1: [null], column2: [null], red: [null], low: [null], odd: [null] };
  for (const [type, values] of Object.entries(cover)) { let n = 0; for (let p = 0; p <= 36; p++) if (rouletteWins(type, type === 'straight' ? values[0][0] : values[0], p)) n++; assert.strictEqual(n * (ROULETTE_ODDS[type] + 1), 36, type); }
});

test('docs/lib (used by the web page) is an exact copy of src/ - run "npm run build:pages" after a change', () => {
  const list = (base, sub = '') => readdirSync(new URL(sub, base), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? list(base, `${sub}${e.name}/`) : [`${sub}${e.name}`])).sort();
  const src = new URL('../src/', import.meta.url), lib = new URL('../docs/lib/', import.meta.url);
  assert.deepStrictEqual(list(lib), list(src));
  for (const f of list(src)) assert.strictEqual(readFileSync(new URL(f, lib), 'utf8'), readFileSync(new URL(f, src), 'utf8'), f);
});
