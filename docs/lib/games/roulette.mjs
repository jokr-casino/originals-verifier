// Roulette (European wheel, 37 equally likely pockets). Pocket = uniform integer in [0, 37) from the tag 'roulette'.
// A winning bet returns amount x (odds + 1): straight 35, split 17, street 11, corner 8, six line 5, dozen / column 2, even-money bets 1.
// When the pocket is 0, 70 % of the total stake of the spin is refunded, rounded down to a whole unit.
import { seedsOf, commitment, drawer } from '../core.mjs';

export const ROULETTE_SLOTS = 37, ROULETTE_ZERO_REFUND_PCT = 70;
export const ROULETTE_RED = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
export const ROULETTE_ODDS = { straight: 35, split: 17, street: 11, corner: 8, sixline: 5, dozen1: 2, dozen2: 2, dozen3: 2, column1: 2, column2: 2, column3: 2, red: 1, black: 1, even: 1, odd: 1, low: 1, high: 1 };
export async function roulettePocket(s) { return drawer(s.serverSeed, s.clientSeed, s.nonce, 'roulette').int(ROULETTE_SLOTS); }
export function rouletteWins(type, value, pocket) {
  const red = ROULETTE_RED.includes(pocket);
  switch (type) {
    case 'straight': return pocket === value;
    case 'split': case 'street': case 'corner': case 'sixline': return Array.isArray(value) && value.includes(pocket);
    case 'dozen1': return pocket >= 1 && pocket <= 12;
    case 'dozen2': return pocket >= 13 && pocket <= 24;
    case 'dozen3': return pocket >= 25 && pocket <= 36;
    case 'column1': return pocket > 0 && pocket % 3 === 1;
    case 'column2': return pocket > 0 && pocket % 3 === 2;
    case 'column3': return pocket > 0 && pocket % 3 === 0;
    case 'red': return pocket > 0 && red;
    case 'black': return pocket > 0 && !red;
    case 'even': return pocket > 0 && pocket % 2 === 0;
    case 'odd': return pocket > 0 && pocket % 2 === 1;
    case 'low': return pocket >= 1 && pocket <= 18;
    case 'high': return pocket >= 19 && pocket <= 36;
    default: return false;
  }
}
export const rouletteZeroRefund = (totalStake) => Math.floor((totalStake * ROULETTE_ZERO_REFUND_PCT) / 100 + 1e-9);

/** p: { serverSeed, clientSeed, nonce, serverSeedHash?, bets? [{ type, value?, amount }] (array or JSON text) } */
export async function verifyRoulette(p) {
  const s = seedsOf(p); const out = { game: 'roulette', ...(await commitment(p)) };
  out.pocket = await roulettePocket(s);
  out.color = out.pocket === 0 ? 'green' : ROULETTE_RED.includes(out.pocket) ? 'red' : 'black';
  let bets = p.bets; if (typeof bets === 'string' && bets.trim()) bets = JSON.parse(bets);
  if (!Array.isArray(bets) || !bets.length) return out;
  let total = 0; out.bets = [];
  for (const b of bets) {
    const amount = Number(b.amount);
    if (!(b.type in ROULETTE_ODDS)) throw new Error('unknown bet type: ' + b.type);
    if (!Number.isInteger(amount) || amount <= 0) throw new Error('bet amount must be a whole number of units > 0');
    total += amount;
    const win = rouletteWins(b.type, b.value ?? null, out.pocket);
    out.bets.push({ type: b.type, value: b.value ?? null, amount, payout: win ? amount * (ROULETTE_ODDS[b.type] + 1) : 0 });
  }
  out.stake = total;
  out.zeroRefund = out.pocket === 0 ? rouletteZeroRefund(total) : 0;
  out.payout = out.bets.reduce((a, b) => a + b.payout, 0) + out.zeroRefund;
  return out;
}
