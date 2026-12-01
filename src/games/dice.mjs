// Dice. roll = uniform integer in [0, 10000) from the tag 'dice', shown as roll / 100 (0.00 .. 99.99).
// The win chance is given in hundredths of a percent (chanceBp, 1 .. 9800 = 0.01 % .. 98 %).
//   under wins when roll < chanceBp;  over wins when roll >= 10000 - chanceBp  (exactly chanceBp winning values out of 10 000 both ways).
// Payout = stake x 99.001 / chance % = stake x 99001 / (10 x chanceBp), with provable stochastic rounding (tag 'dice:round').
import { seedsOf, commitment, drawer, roundStochastic, stakeOf, RTP_NUM } from '../core.mjs';

export const DICE_CHANCE_MIN_BP = 1, DICE_CHANCE_MAX_BP = 9800, DICE_MODES = ['under', 'over'];
export async function diceRoll(s) { return drawer(s.serverSeed, s.clientSeed, s.nonce, 'dice').int(10000); }
export const diceWins = (roll, chanceBp, mode) => (mode === 'under' ? roll < chanceBp : roll >= 10000 - chanceBp);

/** p: { serverSeed, clientSeed, nonce, serverSeedHash?, chanceBp?, mode?, stake? } */
export async function verifyDice(p) {
  const s = seedsOf(p); const out = { game: 'dice', ...(await commitment(p)) };
  out.roll = await diceRoll(s); out.rollDisplay = (out.roll / 100).toFixed(2);
  if (p.chanceBp == null || p.chanceBp === '' || !p.mode) return out;
  const chanceBp = Number(p.chanceBp);
  if (!Number.isInteger(chanceBp) || chanceBp < DICE_CHANCE_MIN_BP || chanceBp > DICE_CHANCE_MAX_BP) throw new Error('chanceBp must be an integer from 1 to 9800 (hundredths of a percent)');
  if (!DICE_MODES.includes(p.mode)) throw new Error('mode must be under or over');
  out.win = diceWins(out.roll, chanceBp, p.mode);
  out.multiplierBp = Math.round((RTP_NUM * 1000) / chanceBp); // displayed multiplier x 10 000
  const stake = stakeOf(p);
  if (stake !== null) { out.round = out.win ? await roundStochastic(s, 'dice', stake * RTP_NUM, 10 * chanceBp) : null; out.payout = out.round ? out.round.payout : 0; }
  return out;
}
