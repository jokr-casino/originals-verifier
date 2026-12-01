#!/usr/bin/env node
// Command line of the JOKR Originals verifier. Runs locally, makes no network call, reads no environment variable.
//   node bin/verify.mjs <game> --server-seed <seed> --client-seed <seed> --nonce <n> [game options]
//   node bin/verify.mjs --game crash --seed <seed> --salt <salt> [--hash <hash>] [--terminal-hash <h0>] [--chain-index <i>]
//   node bin/verify.mjs <game> --json '{"serverSeed":"...","clientSeed":"...","nonce":0}'
import { verify, GAMES, VERSION } from '../src/index.mjs';

const HELP = `JOKR Originals verifier ${VERSION}

Usage
  node bin/verify.mjs <game> [options]
  node bin/verify.mjs --game <game> [options]

Games
  ${Object.keys(GAMES).join(', ')}

Options shared by every game except crash
  --server-seed <seed>       the server seed, revealed after you rotate your seeds
  --client-seed <seed>       your client seed
  --nonce <n>                number of the bet with this pair of seeds (0, 1, 2, ...)
  --server-seed-hash <hash>  the hash shown before the bet (checked against SHA-256 of the server seed)

Options by game
  crash      --seed <seed> --salt <salt> [--hash <hash>] [--terminal-hash <h0>] [--chain-index <i>]
             [--player-id <id> --stake <units> --m100 <cash-out multiplier x 100>]
  dice       --chance-bp <1..9800> --mode under|over [--stake <units>]
  limbo      --target-cents <101..1000000> [--stake <units>]
  plinko     --rows <8..16> --risk low|medium|high [--stake <units>]
  wheel      --segments <10|20|30|40|50> --risk low|medium|high [--stake <units>]
  coinflip   --picks heads,tails,... [--stake <units>]        (or --flips <n> to list the flips)
  hilo       --picks hi,lo,skip,... [--stake <units>]         (or --cards <n> to list the cards)
  keno       --picks 0,5,12 --risk classic|low|medium|high [--stake <units>]   (numbers are 0-based: board number minus 1)
  mines      --mines <n> [--grid 25] [--revealed 8,7] [--stake <units>]
  roulette   [--bets '[{"type":"straight","value":7,"amount":10}]']
  blackjack  [--cards <n>] [--hands '[[{"rank":"8","suit":"hearts"}, ...]]' --dealer '[...]']
  duel       [--rounds <n>] [--pot <units>]

Other
  --json '<object>'          pass every parameter as one JSON object
  --help, --version

The result is printed as JSON. Exit code 1 when a commitment or a comparison does not match, 2 on a usage error.`;

const camel = (s) => s.replace(/^--/, '').replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());
const ALIAS = { server: 'serverSeed', client: 'clientSeed', terminal: 'terminalHash', target: 'targetCents', chance: 'chanceBp' };

function parse(argv) {
  const params = {}; let game = null;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') return { help: true };
    if (a === '--version' || a === '-v') return { version: true };
    if (!a.startsWith('--')) { if (game === null) { game = a; continue; } throw new Error(`unexpected argument "${a}"`); }
    const eq = a.indexOf('='); const name = camel(eq > 0 ? a.slice(0, eq) : a); const value = eq > 0 ? a.slice(eq + 1) : argv[++i];
    if (value === undefined) throw new Error(`missing value for ${a}`);
    if (name === 'game') game = value;
    else if (name === 'json') Object.assign(params, JSON.parse(value));
    else params[ALIAS[name] || name] = value;
  }
  return { game, params };
}

try {
  const { help, version, game, params } = parse(process.argv.slice(2));
  if (version) { console.log(VERSION); process.exit(0); }
  if (help || !game) { console.log(HELP); process.exit(help ? 0 : 2); }
  const out = await verify(game, params);
  console.log(JSON.stringify(out, null, 2));
  const failed = out.hashMatches === false || out.matches === false || out.chainIndexMatches === false || out.linkedToTerminalHash === false;
  process.exit(failed ? 1 : 0);
} catch (e) {
  console.error('Error: ' + e.message);
  process.exit(2);
}
