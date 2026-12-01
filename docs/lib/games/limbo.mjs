// Limbo. h = first 32-bit word of the tag 'limbo'. Result in hundredths = min(1 000 000, floor(99 x 2^32 / h)); h = 0 gives the cap (10 000.00x).
// The bet wins when result >= target, i.e. h x target <= 99 x 2^32 (compared as big integers). Target in hundredths: 101 .. 1 000 000.
// Payout = stake x target / 100, with provable stochastic rounding (tag 'limbo:round').
import { seedsOf, commitment, drawer, roundStochastic, stakeOf } from '../core.mjs';

export const LIMBO_TARGET_MIN_CENTS = 101, LIMBO_TARGET_MAX_CENTS = 1_000_000, LIMBO_RESULT_CAP_CENTS = 1_000_000;
export async function limboWord(s) { return drawer(s.serverSeed, s.clientSeed, s.nonce, 'limbo').word(); }
export function limboResultCents(h) { if (h === 0) return LIMBO_RESULT_CAP_CENTS; return Math.min(LIMBO_RESULT_CAP_CENTS, Number((99n << 32n) / BigInt(h))); }
export const limboWins = (h, targetCents) => BigInt(h) * BigInt(targetCents) <= (99n << 32n);

/** p: { serverSeed, clientSeed, nonce, serverSeedHash?, targetCents?, stake? } */
export async function verifyLimbo(p) {
  const s = seedsOf(p); const out = { game: 'limbo', ...(await commitment(p)) };
  out.h = await limboWord(s); out.resultCents = limboResultCents(out.h); out.result = (out.resultCents / 100).toFixed(2);
  if (p.targetCents == null || p.targetCents === '') return out;
  const targetCents = Number(p.targetCents);
  if (!Number.isInteger(targetCents) || targetCents < LIMBO_TARGET_MIN_CENTS || targetCents > LIMBO_TARGET_MAX_CENTS) throw new Error('targetCents must be an integer from 101 to 1000000 (hundredths)');
  out.win = limboWins(out.h, targetCents);
  const stake = stakeOf(p);
  if (stake !== null) { out.round = out.win ? await roundStochastic(s, 'limbo', stake * targetCents, 100) : null; out.payout = out.round ? out.round.payout : 0; }
  return out;
}
