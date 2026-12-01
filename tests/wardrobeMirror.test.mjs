import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SYMBOL_COUNT, INITIAL_WARDROBE_DIALS, TARGET_WARDROBE_DIALS,
  isWardrobeDials, isWardrobeMirrorSolved, normalizeWardrobeDials, turnWardrobeDial,
} from '../src/game/wardrobeMirror.ts';

test('四枚刻轮按双向相邻关系同步步进，正反向均按六个符号回绕', () => {
  const cases = [
    { forward: [0, 0, 5, 5], backward: [5, 5, 0, 0] },
    { forward: [0, 0, 0, 5], backward: [5, 5, 5, 0] },
    { forward: [5, 0, 0, 0], backward: [0, 5, 5, 5] },
    { forward: [5, 5, 0, 0], backward: [0, 0, 5, 5] },
  ];
  cases.forEach(({ forward, backward }, index) => {
    assert.deepEqual(turnWardrobeDial([5, 5, 5, 5], index, 1), forward);
    assert.deepEqual(turnWardrobeDial([0, 0, 0, 0], index, -1), backward);
  });
});

test('双向相邻联动对任意初态均可按精确逆解还原到目标态', () => {
  assert.ok(INITIAL_WARDROBE_DIALS.every((value, i) => value !== TARGET_WARDROBE_DIALS[i]));
  for (let encoded = 0; encoded < SYMBOL_COUNT ** TARGET_WARDROBE_DIALS.length; encoded++) {
    let dials = Array.from({ length: TARGET_WARDROBE_DIALS.length }, (_, i) =>
      Math.floor(encoded / SYMBOL_COUNT ** i) % SYMBOL_COUNT);
    const b = TARGET_WARDROBE_DIALS.map((target, i) => (target - dials[i] + SYMBOL_COUNT) % SYMBOL_COUNT);
    const turns = [b[0] - b[2] + b[3], b[2] - b[3], b[1] - b[0], b[0] - b[1] + b[3]]
      .map(value => (value % SYMBOL_COUNT + SYMBOL_COUNT) % SYMBOL_COUNT);
    turns.forEach((count, i) => {
      for (let step = 0; step < count; step++) dials = turnWardrobeDial(dials, i, 1);
    });
    assert.deepEqual(dials, TARGET_WARDROBE_DIALS, `初态 ${encoded} 的精确逆解`);
    assert.equal(isWardrobeMirrorSolved(dials), true);
  }
});

test('刻轮存档校验拒绝错误类型、长度、越界符号和非整数', () => {
  assert.equal(isWardrobeDials([0, 1, 2, 3]), true);
  for (const value of [null, {}, '0123', [0, 1, 2], [0, 1, 2, 3, 4], [-1, 1, 2, 3], [0, 1, 2, 6], [0, 1, 2, 1.5]]) {
    assert.equal(isWardrobeDials(value), false);
  }
});

test('旧版四十端、二十位绳阵及已持钥匙存档迁移到对应刻轮状态', () => {
  const legacyTwenty = Array.from({ length: 20 }, (_, cord) => cord);
  const solvedForty = legacyTwenty.flatMap(cord => [cord, cord]);
  const tangledForty = [...legacyTwenty, ...legacyTwenty];
  assert.deepEqual(normalizeWardrobeDials({ cordOrder: solvedForty }), TARGET_WARDROBE_DIALS);
  assert.deepEqual(normalizeWardrobeDials({ cordOrder: tangledForty }), INITIAL_WARDROBE_DIALS);
  assert.deepEqual(normalizeWardrobeDials({ cordOrder: legacyTwenty }), TARGET_WARDROBE_DIALS);
  assert.deepEqual(normalizeWardrobeDials({ inventory: ['bronzeKey'] }), TARGET_WARDROBE_DIALS);
});
