// Blackjack. A six-deck shoe (312 cards) is built in a fixed order (deck by deck, suits hearts, diamonds, clubs, spades,
// ranks A 2 3 ... 10 J Q K) and shuffled with Fisher-Yates (tag 'bj'). Cards are dealt from the END of the shuffled shoe:
// player, dealer, player, dealer (hole card), then one card per action (hit, double, split) in the order the actions were
// taken, then the dealer's draws. This module recomputes that dealing order; it does not replay the decisions of a hand.
import { seedsOf, commitment, drawer, shuffle } from '../core.mjs';

export const BJ_RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const BJ_SUITS = ['hearts', 'diamonds', 'clubs', 'spades'];
export const BJ_DECKS = 6;
export async function blackjackShoe(s, decks = BJ_DECKS) {
  const base = [];
  for (let d = 0; d < decks; d++) for (const suit of BJ_SUITS) for (const rank of BJ_RANKS) base.push({ suit, rank });
  return shuffle(base, drawer(s.serverSeed, s.clientSeed, s.nonce, 'bj'));
}
/** The first n cards in dealing order (the end of the shoe comes first). */
export async function blackjackDeal(s, n = 12) { return (await blackjackShoe(s)).slice(-n).reverse(); }

const key = (c) => `${c.rank}:${c.suit}`;
const parse = (v) => (typeof v === 'string' && v.trim() ? JSON.parse(v) : v);

/**
 * p: { serverSeed, clientSeed, nonce, serverSeedHash?, cards? (how many to list, default 12),
 *      hands? [[{ rank, suit }, ...], ...] (the player's hands as shown on the bet record), dealer? [{ rank, suit }, ...] }
 * With hands and dealer, the check is: the first four cards dealt are player, dealer, player, dealer, and the cards on the
 * table are exactly the first N cards of the dealing order (N = number of cards on the table).
 */
export async function verifyBlackjack(p) {
  const s = seedsOf(p); const out = { game: 'blackjack', ...(await commitment(p)) };
  const hands = parse(p.hands), dealer = parse(p.dealer);
  if (!Array.isArray(hands) || !Array.isArray(dealer)) { out.cards = await blackjackDeal(s, Math.min(312, Math.max(4, Number(p.cards ?? 12)))); return out; }
  const table = [...hands.flat(), ...dealer]; const n = table.length;
  if (n < 4 || n > 312) throw new Error('a blackjack round shows at least 4 cards');
  out.cards = await blackjackDeal(s, n);
  const want = out.cards.map(key).sort(), got = table.map(key).sort();
  out.sameCards = want.length === got.length && want.every((k, i) => k === got[i]);
  const split = hands.length > 1;
  // Without a split, the opening order is fully visible. After a split the two opening player cards sit in different hands.
  const p1 = hands[0][0], p2 = split ? hands[1][0] : hands[0][1];
  out.openingOrder = key(out.cards[0]) === key(p1) && key(out.cards[1]) === key(dealer[0]) && key(out.cards[2]) === key(p2) && key(out.cards[3]) === key(dealer[1]);
  out.matches = out.sameCards && out.openingOrder;
  return out;
}
