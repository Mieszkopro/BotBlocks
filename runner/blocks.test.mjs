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


test('does not execute removed legacy extra block types', () => {
  const blocks = [
    { id: 1, kind: 'trigger', value: '!old', nextId: 2 },
    { id: 2, kind: 'extra_001', value: 'old hidden action', nextId: 3 },
    { id: 3, kind: 'reply', value: 'current action', nextId: null },
  ];
  assert.deepEqual(commandBlocks(blocks, '!old').map((b) => b.id), [3]);
});

test('does not let an unconnected linear edge leak into a condition branch', () => {
  const blocks = [
    { id: 1, kind: 'trigger', value: '!branch', nextId: 2 },
    { id: 2, kind: 'condition', value: 'contains:yes', nextId: 5, nextTrueId: 3, nextFalseId: 4 },
    { id: 3, kind: 'reply', value: 'TAK', nextId: null },
    { id: 4, kind: 'reply', value: 'NIE', nextId: null },
    { id: 5, kind: 'reply', value: 'STAŁA ŚCIEŻKA NIE MOŻE SIĘ WYKONAĆ', nextId: null },
  ];
  assert.deepEqual(commandBlocks(blocks, '!branch yes', { content: '!branch yes' }).map((b) => b.id), [2, 3]);
  assert.deepEqual(commandBlocks(blocks, '!branch no', { content: '!branch no' }).map((b) => b.id), [2, 4]);
});

test('keeps YouTube upload notification automation as a supported block', () => {
  const block = { id: 8, kind: 'youtube_new_video', value: 'UC1234567890123456789012 | 123456789012345678' };
  assert.deepEqual(normalizeBlocks([block]), [block]);
});

test('supports the new channel management blocks', () => {
  const blocks = [
    { id: 9, kind: 'set_slowmode', value: '10' },
    { id: 10, kind: 'set_channel_topic', value: 'Ważne informacje' },
  ];
  assert.deepEqual(normalizeBlocks(blocks), blocks);
});


test('isolates anti-spam windows by guild, channel, and user', async () => {
  const { spamWindowKey, updateSpamWindow } = await import('./blocks.mjs');
  const windows = new Map();
  const a = spamWindowKey('guild-a', 'channel-a', 'user-a');
  const b = spamWindowKey('guild-a', 'channel-b', 'user-a');
  assert.equal(updateSpamWindow(windows, a, 1000, 5000), 1);
  assert.equal(updateSpamWindow(windows, a, 2000, 5000), 2);
  assert.equal(updateSpamWindow(windows, b, 2000, 5000), 1);
  assert.equal(updateSpamWindow(windows, a, 7000, 5000), 1);
  assert.equal(windows.get(b).length, 1);
});
