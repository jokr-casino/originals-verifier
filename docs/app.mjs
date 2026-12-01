// "Verify a round" page. Imports the same files as the command line (docs/lib is a copy of src/, checked by the test suite).
// No network request is made: every computation uses the Web Crypto API of the browser.
import { verify, GAMES, VERSION } from './lib/index.mjs';

const F = {
  serverSeed: { label: 'Server seed (revealed)', hint: 'Shown on your past bets after you press "New seed".', required: true },
  clientSeed: { label: 'Client seed', required: true },
  nonce: { label: 'Nonce', hint: 'Number of the bet with this pair of seeds: 0, 1, 2, ...', type: 'number', required: true },
  serverSeedHash: { label: 'Server seed hash (shown before the bet)', hint: 'Optional. Checked against SHA-256 of the server seed.' },
  stake: { label: 'Stake (units)', hint: 'Optional. Whole number, as printed on the bet record. Needed to recompute the payout.', type: 'number' },
  chanceBp: { label: 'Win chance, in hundredths of a percent', hint: '5000 = 50.00 %. From 1 to 9800.', type: 'number' },
  mode: { label: 'Mode', options: ['under', 'over'] },
  targetCents: { label: 'Target multiplier, in hundredths', hint: '200 = 2.00x. From 101 to 1000000.', type: 'number' },
  rows: { label: 'Rows', hint: 'From 8 to 16.', type: 'number' },
  segments: { label: 'Segments', options: ['10', '20', '30', '40', '50'] },
  grid: { label: 'Tiles on the grid', hint: 'Default 25.', type: 'number' },
  mines: { label: 'Number of mines', type: 'number' },
  revealed: { label: 'Tiles opened, in order', hint: 'Optional. Comma-separated tile numbers, from 0 (top-left), row by row.' },
  rounds: { label: 'Number of rounds', hint: 'Default 5. Drawn rounds count.', type: 'number' },
  pot: { label: 'Total pot (units)', hint: 'Optional. Recomputes the commission.', type: 'number' },
  cards: { label: 'Number of cards to list', hint: 'Default 12. Ignored when hands and dealer are given.', type: 'number' },
  hands: { label: 'Player hands (JSON)', hint: 'Optional. Example: [[{"rank":"8","suit":"hearts"},{"rank":"K","suit":"clubs"}]]', area: true },
  dealer: { label: 'Dealer cards (JSON)', hint: 'Optional. Example: [{"rank":"K","suit":"clubs"},{"rank":"7","suit":"diamonds"}]', area: true },
  bets: { label: 'Bets (JSON)', hint: 'Optional. Example: [{"type":"straight","value":7,"amount":10},{"type":"red","amount":20}]', area: true },
  seed: { label: 'Round seed (revealed after the crash)', required: true },
  salt: { label: 'Salt of the chain', required: true },
  hash: { label: 'Round hash (shown before the round)', hint: 'Optional. Checked against SHA-256(seed + salt).' },
  terminalHash: { label: 'Terminal hash of the chain', hint: 'Optional. Checks that the seed belongs to the published chain. Can take a few seconds.' },
  chainIndex: { label: 'Round number in the chain', hint: 'Optional.', type: 'number' },
  playerId: { label: 'Player identifier', hint: 'Optional. With stake and cash-out multiplier, recomputes the rounding of a cash-out.' },
  m100: { label: 'Cash-out multiplier x 100', hint: 'Optional. 250 = cashed out at 2.50x.', type: 'number' },
};
const PER_GAME = {
  plinko: { risk: { label: 'Risk', options: ['low', 'medium', 'high'] } },
  wheel: { risk: { label: 'Risk', options: ['low', 'medium', 'high'] } },
  keno: { risk: { label: 'Risk', options: ['classic', 'low', 'medium', 'high'] }, picks: { label: 'Numbers picked', hint: 'Comma-separated, 0-based: board number minus 1 (cell "1" is 0).' } },
  coinflip: { picks: { label: 'Calls, in order', hint: 'Optional. Comma-separated: heads,tails,heads. Empty lists the first 20 flips.' } },
  hilo: { picks: { label: 'Picks, in order', hint: 'Optional. Comma-separated: hi,lo,skip. Empty lists the first 20 cards.' } },
};
const RULES = {
  crash: 'Crash point = floor(99001 x 2^52 / (1000 x (2^52 - h))) / 100, with h = first 52 bits of HMAC-SHA256(seed, salt). The seed is a link of a hash chain committed in advance.',
  dice: 'Roll = integer in [0, 10000) from HMAC-SHA256(server seed, "client seed:nonce:dice:counter"). Under wins when roll < chance, over when roll >= 10000 - chance.',
  limbo: 'Result = min(10000.00, floor(99 x 2^32 / h) / 100), with h = first 32-bit word of the tag "limbo". Wins when result >= target.',
  plinko: 'One left / right decision per row (tag "plinko"). Bucket = number of moves to the right. Multiplier from the fixed table.',
  wheel: 'Segment = integer in [0, segments) (tag "wheel"). Multiplier from the fixed table.',
  coinflip: 'Flip k = k-th integer in [0, 2) of the tag "coinflip" (0 heads, 1 tails). After n correct calls the multiplier is 0.99001 x 2^n.',
  hilo: 'Card i = i-th integer in [0, 52) of the tag "hilo", with replacement. Rank = card % 13 + 1 (1 Ace, 13 King).',
  keno: '10 numbers = first 10 entries of a Fisher-Yates shuffle of 0..39 (tag "keno").',
  mines: 'Mines = first entries of a Fisher-Yates shuffle of the tiles (tag "mines").',
  roulette: 'Pocket = integer in [0, 37) (tag "roulette"). 70 % of the total stake is refunded on 0.',
  blackjack: 'Six decks shuffled with Fisher-Yates (tag "bj"), dealt from the end of the shoe: player, dealer, player, dealer, then one card per action.',
  duel: 'House card of round r = integer in [0, 3) of the tag "duel:r" (red, blue, orange).',
};
const EXAMPLES = {
  dice: { serverSeed: '294dc764a6b5bfdbade1be51f036d25a6285069cd74a9dbbb74e5125973ab026', clientSeed: '180bc20729db1ff8', nonce: 23, serverSeedHash: '044e57beb54bb6fd90c15c34e2e29f69e6cf2c9ed93f8b420ca110511e30f0b2', chanceBp: 9800, mode: 'under', stake: 17 },
  crash: { seed: '90364970caf83a2314fc22ba5b0f2c8ab538e94b5d091b5c9c5c1274bf63a4f9', salt: 'v4-19b88754db1ca0db67e94850c3a3e62ecc7ff849833b7f7a5430f25ee4065b7e', hash: '2407baad98d03d26983d79a4dbeb63cb4c321ffabf1eaea50d08c7f8140094b8', terminalHash: 'd159ed9c5b02b723ff3d3ecb8cc35eca5b90fdaca75a966b2f35e8e189b5d4dd', chainIndex: 6 },
};
const LABELS = { crashPoint: 'Crash point', chainIndex: 'Round number in the chain', rollDisplay: 'Roll', win: 'Win', result: 'Result', resultCents: 'Result (hundredths)', path: 'Path (0 left, 1 right)', bucket: 'Bucket', segment: 'Segment', m100: 'Multiplier x 100', drawn: 'Numbers drawn (0-based)', hits: 'Hits', sides: 'Flips', wins: 'Correct picks', outcome: 'Outcome', ranks: 'Card ranks', minePositions: 'Mine positions', hitMine: 'Mine hit', multiplier: 'Multiplier', pocket: 'Pocket', color: 'Colour', zeroRefund: 'Refund on zero', houseCards: 'House cards', payout: 'Payout (units)', serverSeedHash: 'SHA-256 of the server seed', hash: 'SHA-256(seed + salt)' };

const $ = (id) => document.getElementById(id);
const el = (tag, attrs = {}, text) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); if (text !== undefined) n.textContent = text; return n; };
const defOf = (game, name) => PER_GAME[game]?.[name] || F[name] || { label: name };

function renderFields(game) {
  const box = $('fields'); box.replaceChildren(); $('rule').textContent = RULES[game] || '';
  for (const name of GAMES[game].inputs) {
    const d = defOf(game, name); const wrap = el('div', { class: 'field' }); const id = 'f-' + name;
    wrap.append(el('label', { for: id }, d.label + (d.required ? '' : '')));
    let input;
    if (d.options) { input = el('select', { id, name }); input.append(el('option', { value: '' }, '-')); for (const o of d.options) input.append(el('option', { value: o }, o)); }
    else if (d.area) input = el('textarea', { id, name, spellcheck: 'false' });
    else input = el('input', { id, name, type: 'text', inputmode: d.type === 'number' ? 'numeric' : 'text', spellcheck: 'false', autocapitalize: 'off' });
    if (d.required) input.required = true;
    if (d.hint) { const hid = id + '-hint'; input.setAttribute('aria-describedby', hid); wrap.append(input, el('span', { class: 'hint', id: hid }, d.hint)); } else wrap.append(input);
    box.append(wrap);
  }
  $('example').hidden = !EXAMPLES[game];
}
function readParams(game) {
  const p = {};
  for (const name of GAMES[game].inputs) { const v = $('f-' + name).value.trim(); if (v !== '') p[name] = v; }
  return p;
}
function show(out) {
  const checks = $('checks'); checks.replaceChildren();
  const add = (ok, yes, no) => checks.append(el('li', { class: ok ? 'ok' : 'ko' }, (ok ? '✓ ' : '✗ ') + (ok ? yes : no)));
  if ('hashMatches' in out) add(out.hashMatches, 'The hash shown before the bet matches the revealed seed.', 'The hash does NOT match the revealed seed.');
  if ('linkedToTerminalHash' in out) add(out.linkedToTerminalHash, `The seed belongs to the published chain (round ${out.chainIndex}).`, 'The seed is NOT linked to this terminal hash.');
  if ('chainIndexMatches' in out) add(out.chainIndexMatches, 'The round number matches.', `The round number does NOT match (computed ${out.chainIndex}).`);
  if ('matches' in out) add(out.matches, 'The cards on the table are the cards of the shuffled shoe, in dealing order.', 'The cards do NOT match the shuffled shoe.');
  const sum = $('summary'); sum.replaceChildren();
  for (const [k, label] of Object.entries(LABELS)) {
    if (!(k in out) || out[k] === null) continue;
    const v = out[k]; sum.append(el('dt', {}, label), el('dd', {}, Array.isArray(v) ? v.join(', ') : typeof v === 'boolean' ? (v ? 'yes' : 'no') : String(v)));
  }
  if (Array.isArray(out.cards) && out.game === 'blackjack') sum.append(el('dt', {}, 'Dealing order'), el('dd', {}, out.cards.map((c) => `${c.rank} ${c.suit}`).join(', ')));
  $('json').textContent = JSON.stringify(out, null, 2);
  $('result').hidden = false;
}

const select = $('game');
for (const [id, g] of Object.entries(GAMES)) select.append(el('option', { value: id }, g.name));
const fromHash = location.hash.replace('#', '');
if (GAMES[fromHash]) select.value = fromHash;
renderFields(select.value);
$('version').textContent = VERSION;
select.addEventListener('change', () => { renderFields(select.value); $('result').hidden = true; $('error').hidden = true; history.replaceState(null, '', '#' + select.value); });
$('clear').addEventListener('click', () => { renderFields(select.value); $('result').hidden = true; $('error').hidden = true; });
$('example').addEventListener('click', () => { const ex = EXAMPLES[select.value]; if (!ex) return; for (const [k, v] of Object.entries(ex)) { const f = $('f-' + k); if (f) f.value = String(v); } });
$('form').addEventListener('submit', async (e) => {
  e.preventDefault(); $('error').hidden = true; $('result').hidden = true;
  const btn = $('go'); btn.disabled = true; btn.textContent = 'Verifying...';
  try { show(await verify(select.value, readParams(select.value))); }
  catch (err) { $('error').textContent = err.message; $('error').hidden = false; }
  finally { btn.disabled = false; btn.textContent = 'Verify'; }
});
