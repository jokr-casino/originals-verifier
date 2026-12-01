// Wheel. Segment = uniform integer in [0, segments) from the tag 'wheel'. Multiplier = fixed table[risk][segments][segment] (hundredths).
// The tables average exactly 99.000 %; each payout is scaled by 99001 / 99000 so that the return is 99.001 %:
// payout = stake x m100 x 99001 / 9 900 000, with provable stochastic rounding (tag 'wheel:round').
import { seedsOf, commitment, drawer, roundStochastic, stakeOf, RTP_NUM } from '../core.mjs';
import { wheelTable, WHEEL_SEGMENTS, WHEEL_RISKS } from '../tables/wheel.mjs';

export async function wheelSegment(s, segments) { return drawer(s.serverSeed, s.clientSeed, s.nonce, 'wheel').int(segments); }

/** p: { serverSeed, clientSeed, nonce, serverSeedHash?, segments, risk?, stake? } */
export async function verifyWheel(p) {
  const s = seedsOf(p); const out = { game: 'wheel', ...(await commitment(p)) };
  const segments = Number(p.segments ?? 10);
  if (!WHEEL_SEGMENTS.includes(segments)) throw new Error('segments must be 10, 20, 30, 40 or 50');
  out.segments = segments; out.segment = await wheelSegment(s, segments);
  if (!p.risk) return out;
  if (!WHEEL_RISKS.includes(p.risk)) throw new Error('risk must be low, medium or high');
  out.m100 = wheelTable(segments, p.risk)[out.segment];
  const stake = stakeOf(p);
  if (stake !== null) { out.round = await roundStochastic(s, 'wheel', stake * out.m100 * RTP_NUM, 100 * 99000); out.payout = out.round.payout; }
  return out;
}
