import test from 'node:test';
import assert from 'node:assert/strict';
import { commandBlocks, matchesCondition, normalizeBlocks } from './blocks.mjs';

test('selects only actions after a matching trigger and before the next trigger', () => {
  const blocks = [
    { id: 1, kind: 'trigger', value: '!hello' },
    { id: 2, kind: 'reply', value: 'Cześć!' },
    { id: 3, kind: 'reaction', value: '👋' },
    { id: 4, kind: 'trigger', value: '!bye' },
    { id: 5, kind: 'reply', value: 'Pa!' },
  ];
  assert.deepEqual(commandBlocks(blocks, '!hello').map((b) => b.kind), ['reply', 'reaction']);
  assert.deepEqual(commandBlocks(blocks, '!bye').map((b) => b.kind), ['reply']);
  assert.deepEqual(commandBlocks(blocks, '!missing'), []);
});

test('supports text conditions', () => {
  const message = { content: '!hello there' };
  assert.equal(matchesCondition('contains:hello', message), true);
  assert.equal(matchesCondition('starts:!hello', message), true);
  assert.equal(matchesCondition('equals:!hello there', message), true);
  assert.equal(matchesCondition('equals:!hello', message), false);
  assert.equal(matchesCondition('unknown:x', message), false);
});

test('normalizes malformed blocks safely', () => {
  assert.deepEqual(normalizeBlocks([null, { kind: 'reply', value: 'ok' }, { kind: 'x' }, 'bad']), [
    { kind: 'reply', value: 'ok' },
  ]);
});


test('matches commands with arguments without matching longer command names', () => {
  const blocks = [
    { id: 1, kind: 'trigger', value: '!ban' },
    { id: 2, kind: 'ban_member', value: 'reason' },
    { id: 3, kind: 'trigger', value: '!banana' },
    { id: 4, kind: 'reply', value: 'other' },
  ];
  assert.deepEqual(commandBlocks(blocks, '!ban @member').map((b) => b.kind), ['ban_member']);
  assert.deepEqual(commandBlocks(blocks, '!banana').map((b) => b.kind), ['reply']);
  assert.deepEqual(commandBlocks(blocks, '!bananas').map((b) => b.kind), []);
});

test('follows explicitly connected blocks in visual graph order', () => {
  const blocks = [
    { id: 1, kind: 'trigger', value: '!hello', x: 900, y: 40, nextId: 3 },
    { id: 2, kind: 'reply', value: 'not connected', x: 100, y: 200, nextId: null },
    { id: 3, kind: 'reaction', value: '👋', x: 400, y: 400, nextId: 4 },
    { id: 4, kind: 'reply', value: 'Connected!', x: 50, y: 600, nextId: null },
  ];
  assert.deepEqual(commandBlocks(blocks, '!hello').map((b) => b.id), [3, 4]);
});

test('stops safely when a stored graph contains a cycle', () => {
  const blocks = [
    { id: 1, kind: 'trigger', value: '!loop', nextId: 2 },
    { id: 2, kind: 'reply', value: 'one', nextId: 3 },
    { id: 3, kind: 'reply', value: 'two', nextId: 2 },
  ];
  assert.deepEqual(commandBlocks(blocks, '!loop').map((b) => b.id), [2, 3]);
});


test('routes condition blocks into true and false branches', () => {
  const blocks = [
    { id: 1, kind: 'trigger', value: '!route', nextId: 2 },
    { id: 2, kind: 'condition', value: 'contains:yes', nextTrueId: 3, nextFalseId: 4 },
    { id: 3, kind: 'reply', value: 'YES', nextId: null },
    { id: 4, kind: 'reply', value: 'NO', nextId: null },
  ];
  assert.deepEqual(commandBlocks(blocks, '!route yes', { content: '!route yes' }).map((b) => b.id), [2, 3]);
  assert.deepEqual(commandBlocks(blocks, '!route no', { content: '!route no' }).map((b) => b.id), [2, 4]);
});
