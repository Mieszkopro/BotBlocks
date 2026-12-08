import test from 'node:test';
import assert from 'node:assert/strict';
import { repliesFor } from './blocks.mjs';

test('matches an exact trigger and returns the following reply', () => {
  const blocks = [
    { id: 1, kind: 'trigger', value: '!hello' },
    { id: 2, kind: 'reply', value: 'Cześć!' },
  ];
  assert.equal(repliesFor(blocks, { content: '!hello' }), 'Cześć!');
});

test('does not match partial or different messages', () => {
  const blocks = [
    { id: 1, kind: 'trigger', value: '!hello' },
    { id: 2, kind: 'reply', value: 'Cześć!' },
  ];
  assert.equal(repliesFor(blocks, { content: '!hello world' }), null);
  assert.equal(repliesFor(blocks, { content: '!bye' }), null);
});

test('supports multiple trigger and reply pairs in block order', () => {
  const blocks = [
    { id: 1, kind: 'trigger', value: '!hello' },
    { id: 2, kind: 'reply', value: 'Hej!' },
    { id: 3, kind: 'trigger', value: '!bye' },
    { id: 4, kind: 'reply', value: 'Pa!' },
  ];
  assert.equal(repliesFor(blocks, { content: '!hello' }), 'Hej!');
  assert.equal(repliesFor(blocks, { content: '!bye' }), 'Pa!');
});

test('uses the first reply when a trigger has no following reply', () => {
  const blocks = [
    { id: 1, kind: 'reply', value: 'Odpowiedź' },
    { id: 2, kind: 'trigger', value: '!go' },
  ];
  assert.equal(repliesFor(blocks, { content: '!go' }), 'Odpowiedź');
});

test('ignores malformed and unsupported blocks', () => {
  const blocks = [
    null,
    { id: 1, kind: 'trigger', value: '!ok' },
    { id: 2, kind: 'unknown', value: 'ignored' },
    { id: 3, kind: 'reply', value: 'OK' },
  ];
  assert.equal(repliesFor(blocks, { content: '!ok' }), 'OK');
  assert.equal(repliesFor(null, { content: '!ok' }), null);
});

test('respects the order of blocks after drag reordering', () => {
  const blocks = [
    { id: 8, kind: 'trigger', value: '!first' },
    { id: 3, kind: 'reply', value: 'First reply' },
    { id: 1, kind: 'trigger', value: '!second' },
    { id: 2, kind: 'reply', value: 'Second reply' },
  ];
  assert.equal(repliesFor(blocks, { content: '!first' }), 'First reply');
  assert.equal(repliesFor(blocks, { content: '!second' }), 'Second reply');
});
