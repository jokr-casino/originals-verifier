// Duel against the house. Round r (numbered from 1; drawn rounds count, so a match can last more than 5 rounds):
// house card = uniform integer in [0, 3) from the tag `duel:${r}` -> 0 red, 1 blue, 2 orange.
// Commission on the pot = pot x 0.999 %. The whole part is always taken; the fraction of a unit is taken when
// float < fraction, where float comes from the tag 'duel:fee'. The commission is therefore exact on average.
import { seedsOf, commitment, drawer } from '../core.mjs';

export const DUEL_COLORS = ['red', 'blue', 'orange'], DUEL_FEE_PCT = 0.999;
export async function duelHouseCard(s, round) { return DUEL_COLORS[await drawer(s.serverSeed, s.clientSeed, s.nonce, `duel:${round}`).int(3)]; }
export async function duelFee(s, pot, pct = DUEL_FEE_PCT) {
  const x = (Number(pot) * pct) / 100; const base = Math.floor(x + 1e-9); const frac = x - base;
  if (frac <= 1e-9) return { fee: base, base, fraction: 0, float: null, up: false };
  const float = await drawer(s.serverSeed, s.clientSeed, s.nonce, 'duel:fee').float(); const up = float < frac;
  return { fee: base + (up ? 1 : 0), base, fraction: frac, float, up };
}

/** p: { serverSeed, clientSeed, nonce, serverSeedHash?, rounds? (default 5), pot? (total pot, to recompute the commission) } */
export async function verifyDuel(p) {
  const s = seedsOf(p); const out = { game: 'duel', ...(await commitment(p)) };
  const rounds = Math.min(100, Math.max(1, Number(p.rounds ?? 5)));
  if (!Number.isInteger(rounds)) throw new Error('rounds must be an integer');
  out.houseCards = []; for (let r = 1; r <= rounds; r++) out.houseCards.push(await duelHouseCard(s, r));
  if (p.pot != null && p.pot !== '') { const pot = Number(p.pot); if (!Number.isInteger(pot) || pot <= 0) throw new Error('pot must be a whole number of units > 0'); out.commission = await duelFee(s, pot); }
  return out;
}
