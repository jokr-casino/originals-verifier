// Keno. 10 numbers drawn without replacement out of 40 = the first 10 entries of a Fisher-Yates shuffle of [0..39] (tag 'keno'), sorted.
// Numbers are 0-based here, exactly as stored on a bet record: the board shows number + 1 (cell "1" is number 0).
// Hits = picks that were drawn. Multiplier = fixed table[risk][number of picks][hits] (hundredths).
// Payout = stake x m100 / 100, with provable stochastic rounding (tag 'keno:round').
import { seedsOf, commitment, drawer, shuffle, roundStochastic, stakeOf } from '../core.mjs';
import { kenoTable, KENO_NUMBERS, KENO_DRAWN, KENO_RISKS, KENO_PICKS_MIN, KENO_PICKS_MAX } from '../tables/keno.mjs';

export async function kenoDraw(s) { return (await shuffle([...Array(KENO_NUMBERS).keys()], drawer(s.serverSeed, s.clientSeed, s.nonce, 'keno'))).slice(0, KENO_DRAWN).sort((a, b) => a - b); }

const listOf = (v) => (Array.isArray(v) ? v.map(Number) : typeof v === 'string' && v.trim() ? v.split(',').map((x) => Number(x.trim())) : null);

/** p: { serverSeed, clientSeed, nonce, serverSeedHash?, picks? (0-based, array or "3,7,12"), risk?, stake? } */
export async function verifyKeno(p) {
  const s = seedsOf(p); const out = { game: 'keno', ...(await commitment(p)) };
  out.drawn = await kenoDraw(s);
  const picks = listOf(p.picks); if (!picks) return out;
  if (picks.length < KENO_PICKS_MIN || picks.length > KENO_PICKS_MAX || !picks.every((n) => Number.isInteger(n) && n >= 0 && n < KENO_NUMBERS) || new Set(picks).size !== picks.length) throw new Error('picks must be 1 to 10 distinct integers from 0 to 39 (board number minus 1)');
  out.picks = [...picks].sort((a, b) => a - b); out.hits = out.picks.filter((n) => out.drawn.includes(n)).length;
  if (!p.risk) return out;
  if (!KENO_RISKS.includes(p.risk)) throw new Error('risk must be classic, low, medium or high');
  out.m100 = kenoTable(out.picks.length, p.risk)[out.hits];
  const stake = stakeOf(p);
  if (stake !== null) { out.round = await roundStochastic(s, 'keno', stake * out.m100, 100); out.payout = out.round.payout; }
  return out;
}
