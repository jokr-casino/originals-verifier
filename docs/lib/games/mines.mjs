// Mines. The mine positions are the first `mines` entries of a Fisher-Yates shuffle of [0..grid-1] (tag 'mines'), sorted.
// Tiles are numbered 0 .. grid-1, row by row from the top-left corner.
// Multiplier after k safe tiles (rules v3) = 0.9901 x product over i < k of (grid - i) / (grid - mines - i), truncated to 4 decimals.
// Cash-out = floor(stake x multiplier). The server also applies a maximum win, which is an account limit and is not recomputed here.
import { seedsOf, commitment, drawer, shuffle, stakeOf } from '../core.mjs';

export const MINES_EDGE = 0.0099, MINES_DECIMALS = 4;
export async function minesLayout(s, grid = 25, mines = 3) { return (await shuffle([...Array(grid).keys()], drawer(s.serverSeed, s.clientSeed, s.nonce, 'mines'))).slice(0, mines).sort((a, b) => a - b); }
export function minesMultiplier(revealed, mines, grid = 25, edge = MINES_EDGE, decimals = MINES_DECIMALS) {
  if (revealed === 0) return 1;
  const safe = grid - mines; if (safe <= 0) return 0;
  let m = 1;
  for (let i = 0; i < revealed; i++) { const safeLeft = safe - i; if (safeLeft <= 0) break; m *= (grid - i) / safeLeft; }
  m *= 1 - edge;
  const f = 10 ** decimals;
  return Math.floor(m * f + 1e-9) / f;
}

const listOf = (v) => (Array.isArray(v) ? v.map(Number) : typeof v === 'string' && v.trim() ? v.split(',').map((x) => Number(x.trim())) : null);

/** p: { serverSeed, clientSeed, nonce, serverSeedHash?, grid? (25), mines, revealed? (tiles opened, in order; array or "8,7"), stake? } */
export async function verifyMines(p) {
  const s = seedsOf(p); const out = { game: 'mines', ...(await commitment(p)) };
  const grid = Number(p.grid ?? 25), mines = Number(p.mines ?? 3);
  if (!Number.isInteger(grid) || grid < 2 || grid > 100) throw new Error('grid must be an integer from 2 to 100');
  if (!Number.isInteger(mines) || mines < 1 || mines >= grid) throw new Error('mines must be an integer from 1 to grid - 1');
  out.grid = grid; out.mines = mines; out.minePositions = await minesLayout(s, grid, mines);
  const revealed = listOf(p.revealed); if (!revealed) return out;
  if (!revealed.every((n) => Number.isInteger(n) && n >= 0 && n < grid) || new Set(revealed).size !== revealed.length) throw new Error('revealed must be distinct tile numbers from 0 to grid - 1');
  out.revealed = revealed;
  const hit = revealed.findIndex((t) => out.minePositions.includes(t));
  out.hitMine = hit >= 0 ? revealed[hit] : null;
  out.safeTiles = hit >= 0 ? hit : revealed.length;
  out.outcome = hit >= 0 ? 'lost' : 'safe';
  out.multiplier = hit >= 0 ? 0 : minesMultiplier(out.safeTiles, mines, grid);
  const stake = stakeOf(p);
  if (stake !== null) out.payout = hit >= 0 || out.safeTiles === 0 ? 0 : Math.floor(stake * out.multiplier + 1e-9); // if cashed out at this point
  return out;
}
