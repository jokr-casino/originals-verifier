// JOKR Originals verifier: recompute the result of a round from the values the game publishes.
import { verifyCrash } from './games/crash.mjs';
import { verifyDice } from './games/dice.mjs';
import { verifyLimbo } from './games/limbo.mjs';
import { verifyPlinko } from './games/plinko.mjs';
import { verifyWheel } from './games/wheel.mjs';
import { verifyCoinflip } from './games/coinflip.mjs';
import { verifyHilo } from './games/hilo.mjs';
import { verifyKeno } from './games/keno.mjs';
import { verifyMines } from './games/mines.mjs';
import { verifyRoulette } from './games/roulette.mjs';
import { verifyBlackjack } from './games/blackjack.mjs';
import { verifyDuel } from './games/duel.mjs';

export const VERSION = '0.1.1';
export { SCHEME } from './core.mjs';

/** The 12 games, with the inputs each one accepts (used by the command line and by the web page). */
export const GAMES = {
  crash: { name: 'Crash', verify: verifyCrash, inputs: ['seed', 'salt', 'hash', 'terminalHash', 'chainIndex', 'playerId', 'stake', 'm100'] },
  dice: { name: 'Dice', verify: verifyDice, inputs: ['serverSeed', 'clientSeed', 'nonce', 'serverSeedHash', 'chanceBp', 'mode', 'stake'] },
  limbo: { name: 'Limbo', verify: verifyLimbo, inputs: ['serverSeed', 'clientSeed', 'nonce', 'serverSeedHash', 'targetCents', 'stake'] },
  plinko: { name: 'Plinko', verify: verifyPlinko, inputs: ['serverSeed', 'clientSeed', 'nonce', 'serverSeedHash', 'rows', 'risk', 'stake'] },
  wheel: { name: 'Wheel', verify: verifyWheel, inputs: ['serverSeed', 'clientSeed', 'nonce', 'serverSeedHash', 'segments', 'risk', 'stake'] },
  coinflip: { name: 'Coinflip', verify: verifyCoinflip, inputs: ['serverSeed', 'clientSeed', 'nonce', 'serverSeedHash', 'picks', 'stake'] },
  hilo: { name: 'Hilo', verify: verifyHilo, inputs: ['serverSeed', 'clientSeed', 'nonce', 'serverSeedHash', 'picks', 'stake'] },
  keno: { name: 'Keno', verify: verifyKeno, inputs: ['serverSeed', 'clientSeed', 'nonce', 'serverSeedHash', 'picks', 'risk', 'stake'] },
  mines: { name: 'Mines', verify: verifyMines, inputs: ['serverSeed', 'clientSeed', 'nonce', 'serverSeedHash', 'grid', 'mines', 'revealed', 'stake'] },
  roulette: { name: 'Roulette', verify: verifyRoulette, inputs: ['serverSeed', 'clientSeed', 'nonce', 'serverSeedHash', 'bets'] },
  blackjack: { name: 'Blackjack', verify: verifyBlackjack, inputs: ['serverSeed', 'clientSeed', 'nonce', 'serverSeedHash', 'cards', 'hands', 'dealer'] },
  duel: { name: 'Duel', verify: verifyDuel, inputs: ['serverSeed', 'clientSeed', 'nonce', 'serverSeedHash', 'rounds', 'pot'] },
};

/** verify('dice', { serverSeed, clientSeed, nonce, ... }) -> the recomputed round. */
export async function verify(game, params = {}) {
  const g = GAMES[String(game || '').toLowerCase()];
  if (!g) throw new Error(`unknown game "${game}" (expected one of: ${Object.keys(GAMES).join(', ')})`);
  return g.verify(params);
}
