// Crash (multiplayer: one round is shared by every player, so there is no client seed).
// A chain of hashes is committed in advance: h_N is a secret, h_(i-1) = SHA-256(h_i), and the terminal hash h_0 is published
// together with a public salt before the first round. Round i uses h_i as its seed and reveals it after the crash.
//   - Round commitment: hash = SHA-256(seed + salt) (plain concatenation) is shown while bets are open; the seed is revealed after the crash.
//   - Chain check: applying SHA-256 i times to h_i gives h_0. Nobody can pick a link after h_0 is published.
//   - Crash point: h = first 13 hex digits (52 bits) of HMAC-SHA256(key = h_i, message = salt).
//       rules v4 (salt 'v4-...'): floor(99001 x 2^52 / (1000 x (2^52 - h))) / 100, computed in integers, at least 1.00.
//       rules v1-v3 (older salts): floor(100 x (1 - edge) x 2^52 / (2^52 - h)) / 100 in floating point, edge 10 % / 3.6 % / 1 %.
//     The result is capped at the maximum multiplier served by the game.
//   - Cash-out rounding (v4): exact payout = stake x m100 / 100 (m100 = cash-out multiplier in hundredths). The whole part is
//     always paid; one more unit is paid when u < r / 100, with r the remainder and
//     u = first 32 bits of HMAC-SHA256(key = h_i, message = `${salt}:cashout:${playerId}:${m100}`) / 2^32.
import { sha256Hex, hmacSha256Hex } from '../core.mjs';

export const CRASH_EDGE_BY_VERSION = { 1: 0.10, 2: 0.036, 3: 0.01, 4: 0.00999 };
export const CRASH_MAX_MULTIPLIER = 1000;
export const crashRulesVersion = (salt) => Number((/^v(\d+)-/.exec(String(salt)) || [])[1] || 1);

export async function crashPoint(seed, salt, maxMultiplier = CRASH_MAX_MULTIPLIER) {
  const v = crashRulesVersion(salt); const edge = CRASH_EDGE_BY_VERSION[v];
  if (typeof edge !== 'number') throw new Error('unknown rules version in salt');
  const hBig = BigInt('0x' + (await hmacSha256Hex(seed, salt)).slice(0, 13));
  if (v >= 4) return Math.min(Math.max(1, Number((BigInt(Math.round((1 - edge) * 100000)) * (1n << 52n)) / (1000n * ((1n << 52n) - hBig))) / 100), maxMultiplier);
  const h = Number(hBig), e = 2 ** 52;
  return Math.min(Math.max(1, Math.floor((100 * (1 - edge) * e) / (e - h)) / 100), maxMultiplier);
}
/** Number of SHA-256 applications that lead from a revealed link to the published terminal hash (0 = not linked within maxSteps). */
export async function crashChainLinks(hash, terminalHash, maxSteps = 200_000) {
  let h = String(hash); const target = String(terminalHash).toLowerCase();
  for (let i = 1; i <= maxSteps; i++) { h = await sha256Hex(h); if (h === target) return i; }
  return 0;
}
export async function crashCashoutRound(seed, salt, playerId, stake, m100) {
  const exact = Number(stake) * Number(m100); const q = Math.floor(exact / 100), r = exact - q * 100;
  if (r === 0) return { payout: q, q, r, m100: Number(m100), u: null, up: false };
  const u = parseInt((await hmacSha256Hex(seed, `${salt}:cashout:${playerId}:${m100}`)).slice(0, 8), 16) / 0x1_0000_0000; const up = u < r / 100;
  return { payout: q + (up ? 1 : 0), q, r, m100: Number(m100), u, up };
}

/** p: { seed (revealed after the crash), salt, hash? (shown before the round), terminalHash?, chainIndex?, maxMultiplier?, playerId?, stake?, m100? } */
export async function verifyCrash(p) {
  if (typeof p.seed !== 'string' || !p.seed) throw new Error('seed is required (the seed revealed after the crash)');
  if (typeof p.salt !== 'string' || !p.salt) throw new Error('salt is required (the public salt of the chain)');
  const out = { game: 'crash', rulesVersion: crashRulesVersion(p.salt) };
  out.hash = await sha256Hex(p.seed + p.salt);
  if (p.hash != null && p.hash !== '') out.hashMatches = out.hash === String(p.hash).toLowerCase();
  out.crashPoint = await crashPoint(p.seed, p.salt, p.maxMultiplier == null || p.maxMultiplier === '' ? CRASH_MAX_MULTIPLIER : Number(p.maxMultiplier));
  if (p.terminalHash) {
    out.chainIndex = await crashChainLinks(p.seed, p.terminalHash); out.linkedToTerminalHash = out.chainIndex > 0;
    if (p.chainIndex != null && p.chainIndex !== '') out.chainIndexMatches = out.chainIndex === Number(p.chainIndex);
  }
  if (p.playerId != null && p.playerId !== '' && p.stake != null && p.stake !== '' && p.m100 != null && p.m100 !== '') {
    const stake = Number(p.stake), m100 = Number(p.m100);
    if (!Number.isInteger(stake) || stake <= 0 || !Number.isInteger(m100) || m100 < 100) throw new Error('stake and m100 must be whole numbers (m100 = cash-out multiplier x 100)');
    out.cashedOut = m100 / 100 <= out.crashPoint;
    out.round = out.cashedOut ? await crashCashoutRound(p.seed, p.salt, String(p.playerId), stake, m100) : null; out.payout = out.round ? out.round.payout : 0;
  }
  return out;
}
