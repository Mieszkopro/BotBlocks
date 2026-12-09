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
