const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('default artwork is pinned to a release tag', () => {
  const source = fs.readFileSync('src/core/xpeng-vehicle-card.runtime.js', 'utf8');
  assert.match(source, /const XP_ARTWORK_REF = 'v\d+\.\d+\.\d+';/);
  assert.ok(!source.includes('xpeng-vehicle-card/main/assets/'));
  assert.ok(source.includes('${XP_ARTWORK_REF}/assets/'));
});
