// Plinko. One decision per row = uniform integer in [0, 2) from the tag 'plinko' (0 = left, 1 = right). Bucket = number of 1s.
// Multiplier = fixed table[risk][rows][bucket] (hundredths). Payout = stake x m100 / 100, with provable stochastic rounding (tag 'plinko:round').
import { seedsOf, commitment, drawer, roundStochastic, stakeOf } from '../core.mjs';
import { plinkoTable, PLINKO_ROWS_MIN, PLINKO_ROWS_MAX, PLINKO_RISKS } from '../tables/plinko.mjs';

export async function plinkoPath(s, rows) { const d = drawer(s.serverSeed, s.clientSeed, s.nonce, 'plinko'); const path = []; for (let i = 0; i < rows; i++) path.push(await d.int(2)); return path; }

/** p: { serverSeed, clientSeed, nonce, serverSeedHash?, rows, risk?, stake? } */
export async function verifyPlinko(p) {
  const s = seedsOf(p); const out = { game: 'plinko', ...(await commitment(p)) };
  const rows = Number(p.rows ?? 16);
  if (!Number.isInteger(rows) || rows < PLINKO_ROWS_MIN || rows > PLINKO_ROWS_MAX) throw new Error('rows must be an integer from 8 to 16');
  out.rows = rows; out.path = await plinkoPath(s, rows); out.bucket = out.path.reduce((a, b) => a + b, 0);
  if (!p.risk) return out;
  if (!PLINKO_RISKS.includes(p.risk)) throw new Error('risk must be low, medium or high');
  out.m100 = plinkoTable(rows, p.risk)[out.bucket];
  const stake = stakeOf(p);
  if (stake !== null) { out.round = await roundStochastic(s, 'plinko', stake * out.m100, 100); out.payout = out.round.payout; }
  return out;
}
