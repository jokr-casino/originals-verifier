// Hilo (chained game: one round = one nonce). Card i = i-th uniform integer in [0, 52) from the tag 'hilo', drawn WITH replacement:
// every card comes from a full deck. rank = card % 13 + 1 (1 = Ace ... 13 = King), suit = floor(card / 13).
// The first card is dealt at the start. At each step the player picks hi, lo, or skip (a new card, no bet).
//   Ace: hi = strictly higher (12 winning ranks), lo = another Ace (1).   King: hi = another King (1), lo = strictly lower (12).
//   Other ranks: hi = higher or equal (14 - rank winning ranks), lo = lower or equal (rank winning ranks).
// A winning pick multiplies the exact multiplier by 13 / w (w = number of winning ranks); a losing pick ends the round.
// Cashing out pays stake x 99001 x 13^n / (100000 x w1 x ... x wn), with provable stochastic rounding (tag 'hilo:round', BigInt variant).
import { seedsOf, commitment, drawer, roundStochasticBig, stakeOf, gcd, RTP_NUM, RTP_DEN } from '../core.mjs';

export const HILO_CHOICES = ['hi', 'lo', 'skip'], HILO_MAX_CARDS = 52;
export async function hiloCards(s, n) { const d = drawer(s.serverSeed, s.clientSeed, s.nonce, 'hilo'); const a = []; for (let i = 0; i < n; i++) a.push(await d.int(52)); return a; }
export const hiloRank = (card) => (card % 13) + 1;
export const hiloSuit = (card) => Math.floor(card / 13);
export function hiloWinRanks(rank, choice) { if (rank === 1) return choice === 'hi' ? 12 : 1; if (rank === 13) return choice === 'hi' ? 1 : 12; return choice === 'hi' ? 14 - rank : rank; }
export function hiloWins(rank, nextRank, choice) { if (rank === 1) return choice === 'hi' ? nextRank > 1 : nextRank === 1; if (rank === 13) return choice === 'hi' ? nextRank === 13 : nextRank < 13; return choice === 'hi' ? nextRank >= rank : nextRank <= rank; }

const listOf = (v) => (Array.isArray(v) ? v : typeof v === 'string' && v.trim() ? v.split(',').map((x) => x.trim()) : null);

/** p: { serverSeed, clientSeed, nonce, serverSeedHash?, picks? (array or "hi,skip,lo"), cards? (count, when no picks), stake? } */
export async function verifyHilo(p) {
  const s = seedsOf(p); const out = { game: 'hilo', ...(await commitment(p)) };
  const picks = listOf(p.picks);
  if (!picks) { const n = Math.min(HILO_MAX_CARDS, Math.max(1, Number(p.cards ?? 20))); out.cards = await hiloCards(s, n); out.ranks = out.cards.map(hiloRank); return out; }
  if (picks.length > HILO_MAX_CARDS - 1 || !picks.every((x) => HILO_CHOICES.includes(x))) throw new Error('picks must be at most 51 values, each hi, lo or skip');
  out.cards = await hiloCards(s, picks.length + 1); out.ranks = out.cards.map(hiloRank); out.picks = picks;
  let num = 1n, den = 1n, wins = 0; out.lostAt = null; out.steps = [];
  for (let i = 0; i < picks.length; i++) {
    const choice = picks[i]; const rank = out.ranks[i], next = out.ranks[i + 1];
    if (choice === 'skip') { out.steps.push({ choice, from: rank, to: next }); continue; }
    const w = hiloWinRanks(rank, choice); const win = hiloWins(rank, next, choice);
    out.steps.push({ choice, from: rank, to: next, winningRanks: w, win });
    if (!win) { out.lostAt = i + 1; break; }
    num *= 13n; den *= BigInt(w); const g = gcd(num, den); num /= g; den /= g; wins++;
  }
  if (out.lostAt !== null && out.lostAt !== picks.length) throw new Error(`pick ${out.lostAt} loses: the round ended there, so later picks cannot exist`);
  out.wins = wins; out.outcome = out.lostAt !== null ? 'lost' : wins >= 1 ? 'cashout' : 'open';
  out.multNum = num.toString(); out.multDen = den.toString();
  out.multiplierBp = out.outcome === 'cashout' ? Number((BigInt(RTP_NUM) * num) / (10n * den)) : 0; // displayed multiplier x 10 000, truncated
  const stake = stakeOf(p);
  if (stake !== null) {
    if (out.outcome === 'cashout') { let n2 = BigInt(stake) * BigInt(RTP_NUM) * num, d2 = BigInt(RTP_DEN) * den; const g = gcd(n2, d2); out.round = await roundStochasticBig(s, 'hilo', n2 / g, d2 / g); out.payout = out.round.payout; }
    else { out.round = null; out.payout = 0; }
  }
  return out;
}
