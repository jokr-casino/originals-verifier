// Coinflip (chained game: one round = one nonce). Flip k = k-th uniform integer in [0, 2) from the tag 'coinflip' (0 = heads, 1 = tails).
// The player calls a side before each flip; a wrong call loses the stake and ends the round. Up to 20 flips.
// After n correct calls the exact multiplier is 0.99001 x 2^n; cashing out pays stake x 99001 x 2^n / 100000,
// with provable stochastic rounding (tag 'coinflip:round', BigInt variant).
import { seedsOf, commitment, drawer, roundStochasticBig, stakeOf, RTP_NUM, RTP_DEN } from '../core.mjs';

export const COINFLIP_SIDES = ['heads', 'tails'], COINFLIP_MAX_STEPS = 20;
export async function coinflipFlips(s, n) { const d = drawer(s.serverSeed, s.clientSeed, s.nonce, 'coinflip'); const a = []; for (let i = 0; i < n; i++) a.push(await d.int(2)); return a; }

const listOf = (v) => (Array.isArray(v) ? v : typeof v === 'string' && v.trim() ? v.split(',').map((x) => x.trim()) : null);

/** p: { serverSeed, clientSeed, nonce, serverSeedHash?, picks? (array or "heads,tails"), flips? (count, when no picks), stake? } */
export async function verifyCoinflip(p) {
  const s = seedsOf(p); const out = { game: 'coinflip', ...(await commitment(p)) };
  const picks = listOf(p.picks);
  if (!picks) { const n = Math.min(COINFLIP_MAX_STEPS, Math.max(1, Number(p.flips ?? COINFLIP_MAX_STEPS))); out.flips = await coinflipFlips(s, n); out.sides = out.flips.map((f) => COINFLIP_SIDES[f]); return out; }
  if (picks.length < 1 || picks.length > COINFLIP_MAX_STEPS || !picks.every((x) => COINFLIP_SIDES.includes(x))) throw new Error('picks must be 1 to 20 values, each heads or tails');
  out.flips = await coinflipFlips(s, picks.length); out.sides = out.flips.map((f) => COINFLIP_SIDES[f]); out.picks = picks;
  let wins = 0; out.lostAt = null;
  for (let i = 0; i < picks.length; i++) { if (COINFLIP_SIDES[out.flips[i]] === picks[i]) wins++; else { out.lostAt = i + 1; break; } }
  if (out.lostAt !== null && out.lostAt !== picks.length) throw new Error(`call ${out.lostAt} is wrong: the round ended there, so later picks cannot exist`);
  out.wins = wins; out.outcome = out.lostAt !== null ? 'lost' : 'cashout';
  out.multiplierM100 = out.outcome === 'lost' ? 0 : Number((BigInt(RTP_NUM) * (1n << BigInt(wins))) / 1000n); // displayed multiplier, truncated
  const stake = stakeOf(p);
  if (stake !== null) { out.round = out.outcome === 'cashout' ? await roundStochasticBig(s, 'coinflip', BigInt(stake) * BigInt(RTP_NUM) * (1n << BigInt(wins)), BigInt(RTP_DEN)) : null; out.payout = out.round ? out.round.payout : 0; }
  return out;
}
