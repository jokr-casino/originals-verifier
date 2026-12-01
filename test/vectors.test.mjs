// Replays every published test vector: the recomputed round must contain every expected value.
// Vectors marked "production" are real rounds played on jokr.casino whose seeds have since been revealed.
// Vectors marked "server-code" were produced by the game server's own code on seeds that were never used in play.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { verify, GAMES } from '../src/index.mjs';

const dir = new URL('./vectors/', import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith('.json')).sort();

/** Every key of `want` must be present in `got` with the same value (objects are compared key by key, arrays in full). */
function assertContains(got, want, path) {
  if (want !== null && typeof want === 'object' && !Array.isArray(want)) {
    assert.ok(got !== null && typeof got === 'object', `${path}: expected an object`);
    for (const k of Object.keys(want)) assertContains(got[k], want[k], `${path}.${k}`);
  } else assert.deepStrictEqual(got, want, path);
}

test('there is a vector file for each of the 12 games', () => {
  assert.deepStrictEqual(files.map((f) => f.replace('.json', '')), Object.keys(GAMES).sort());
});

for (const f of files) {
  const vectors = JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
  for (const v of vectors) {
    test(`${v.id} (${v.source}${v.playedOn ? ', played ' + v.playedOn : ''}) - ${v.case}`, async () => {
      assert.ok(['production', 'server-code'].includes(v.source), 'source');
      const out = await verify(v.game, v.input);
      if ('serverSeedHash' in v.input) assert.strictEqual(out.hashMatches, true, 'SHA-256(serverSeed) must equal the published hash');
      assertContains(out, v.expected, v.id);
    });
  }
}
