import test from 'node:test';
import assert from 'node:assert/strict';
import { createBeamPuzzle, beamAction, beamTorque } from '../src/game/ruinsBeams.ts';

// 规则层是纯函数：UI 每步都读新状态、播放对应动画，所以旧状态不能被就地修改。
function act(state, action) {
  const snapshot = structuredClone(state);
  const step = beamAction(state, action);
  assert.deepEqual(state, snapshot, `${action.type} 不应修改传入状态`);
  assert.equal(typeof step.changed, 'boolean');
  assert.equal(typeof step.solved, 'boolean');
  assert.ok(step.feedback.length > 0, `${action.type} 应给出可读反馈`);
  return step;
}

function run(state, actions) {
  return actions.reduce((current, action) => act(current, action).state, state);
}

/** 拂雪两次后露出支点、凹槽与铁销。 */
function cleared() {
  const first = act(createBeamPuzzle(), { type: 'clear-snow' });
  assert.equal(first.state.phase, 'inspect');
  assert.equal(first.state.snowCleared, 1);
  const second = act(first.state, { type: 'clear-snow' });
  assert.equal(second.state.phase, 'pin');
  return second.state;
}

/** 用中石块垫撬棍拔出铁销，进入第一段配重。 */
function unpinned() {
  const chosen = act(cleared(), { type: 'choose-fulcrum', stone: 2 });
  assert.equal(chosen.state.fulcrum, 2);
  const lever = act(chosen.state, { type: 'lever-pin' });
  assert.equal(lever.state.phase, 'balance');
  return lever.state;
}

/** 1@近 + 2@远 = 力矩 5，落入第一段窗口。 */
function firstBalance() {
  const state = run(unpinned(), [
    { type: 'place-stone', stone: 1, slot: 'near' },
    { type: 'place-stone', stone: 2, slot: 'far' },
  ]);
  assert.equal(beamTorque(state), 5);
  const support = act(state, { type: 'insert-support' });
  assert.equal(support.state.phase, 'propped');
  return support.state;
}

test('完整成功路径：拂雪两次→拔销→第一段配重→支撑梁→第二段配重→木楔→取戒指', () => {
  let step = act(createBeamPuzzle(), { type: 'clear-snow' });
  assert.deepEqual([step.state.phase, step.state.snowCleared, step.changed, step.solved], ['inspect', 1, true, false]);

  step = act(step.state, { type: 'clear-snow' });
  assert.deepEqual([step.state.phase, step.state.snowCleared], ['pin', 2]);
  assert.equal(step.state.pinRemoved, false);

  step = act(step.state, { type: 'choose-fulcrum', stone: 2 });
  assert.equal(step.state.fulcrum, 2);
  assert.equal(step.state.phase, 'pin');

  step = act(step.state, { type: 'lever-pin' });
  assert.deepEqual([step.state.phase, step.state.pinRemoved, step.state.fulcrum], ['balance', true, null]);
  assert.equal(step.changed, true);

  step = act(step.state, { type: 'place-stone', stone: 1, slot: 'near' });
  assert.deepEqual([step.state.nearSlot, step.state.farSlot], [1, null]);
  assert.equal(step.changed, true);

  step = act(step.state, { type: 'place-stone', stone: 2, slot: 'far' });
  assert.deepEqual([step.state.nearSlot, step.state.farSlot], [1, 2]);
  assert.equal(beamTorque(step.state), 5);
  assert.equal(step.state.phase, 'balance', '配重本身不推进阶段，需要再架支撑梁');

  step = act(step.state, { type: 'insert-support' });
  assert.deepEqual([step.state.phase, step.state.supportInserted], ['propped', true]);
  assert.equal(step.solved, false);

  // 后半段必须重新配重：第一段的力矩 5 塞不进木楔。
  step = act(step.state, { type: 'insert-wedge' });
  assert.equal(step.changed, false);
  assert.equal(step.state.phase, 'propped');

  step = act(step.state, { type: 'place-stone', stone: 5, slot: 'near' });
  assert.deepEqual([step.state.nearSlot, step.state.farSlot], [5, 2]);
  assert.equal(beamTorque(step.state), 9);

  step = act(step.state, { type: 'insert-wedge' });
  assert.deepEqual([step.state.phase, step.state.wedgeInserted], ['wedged', true]);
  assert.equal(step.solved, false, '木楔只完成机关，戒指还要玩家拾取');

  step = act(step.state, { type: 'take-ring' });
  assert.deepEqual([step.state.phase, step.solved, step.changed], ['taken', true, true]);
  assert.equal(step.state.wedgeInserted, true);
});

test('垫石过小或过大都会打滑，铁销复位但仍可换中石块重试', () => {
  for (const stone of [1, 5]) {
    const chosen = act(cleared(), { type: 'choose-fulcrum', stone });
    assert.equal(chosen.state.fulcrum, stone);
    const failed = act(chosen.state, { type: 'lever-pin' });
    assert.equal(failed.changed, true);
    assert.deepEqual([failed.state.phase, failed.state.pinRemoved, failed.state.fulcrum], ['pin', false, null]);
  }
  // 失败不消耗清雪进度，也不留死局：换中石块即可继续。
  let state = cleared();
  state = act(state, { type: 'choose-fulcrum', stone: 1 }).state;
  state = act(state, { type: 'lever-pin' }).state;
  assert.equal(state.snowCleared, 2);
  state = act(state, { type: 'choose-fulcrum', stone: 2 }).state;
  state = act(state, { type: 'lever-pin' }).state;
  assert.deepEqual([state.phase, state.pinRemoved], ['balance', true]);
});

test('配重太轻或过重都架不起支撑梁；超载清空两槽但保留清雪与拔销', () => {
  // 2@近 + 1@远 = 4：低于第一段窗口。
  const tooLight = run(unpinned(), [
    { type: 'place-stone', stone: 2, slot: 'near' },
    { type: 'place-stone', stone: 1, slot: 'far' },
  ]);
  assert.equal(beamTorque(tooLight), 4);
  let step = act(tooLight, { type: 'insert-support' });
  assert.equal(step.changed, false);
  assert.deepEqual([step.state.phase, step.state.supportInserted], ['balance', false]);

  // 5@近 + 1@远 = 7：高于第一段窗口。
  const tooHeavy = run(unpinned(), [
    { type: 'place-stone', stone: 5, slot: 'near' },
    { type: 'place-stone', stone: 1, slot: 'far' },
  ]);
  assert.equal(beamTorque(tooHeavy), 7);
  step = act(tooHeavy, { type: 'insert-support' });
  assert.equal(step.changed, false);
  assert.deepEqual([step.state.phase, step.state.supportInserted], ['balance', false]);

  // 两个凹槽都空着或只放了一块时，同样不能架支撑梁。
  const partial = run(unpinned(), [{ type: 'place-stone', stone: 1, slot: 'near' }]);
  step = act(partial, { type: 'insert-support' });
  assert.equal(step.changed, false);
  assert.equal(step.state.phase, 'balance');

  // 近 1 + 远 5 = 11，超过过载力矩，配重复位到本段开头。
  const overloaded = run(unpinned(), [
    { type: 'place-stone', stone: 1, slot: 'near' },
    { type: 'place-stone', stone: 5, slot: 'far' },
  ]);
  assert.equal(beamTorque(overloaded), 0);
  assert.deepEqual([overloaded.phase, overloaded.nearSlot, overloaded.farSlot], ['balance', null, null]);
  assert.deepEqual([overloaded.snowCleared, overloaded.pinRemoved], [2, true], '清雪与拔销保留，只重配配重');
});

test('第二段必须重新配重：第一段的力矩 5 塞不进木楔，调成力矩 9 才锁定', () => {
  const propped = firstBalance();
  assert.equal(beamTorque(propped), 5);
  const wedge = act(propped, { type: 'insert-wedge' });
  assert.equal(wedge.changed, false);
  assert.deepEqual([wedge.state.phase, wedge.state.wedgeInserted], ['propped', false]);

  const rebalanced = run(propped, [{ type: 'place-stone', stone: 5, slot: 'near' }]);
  assert.equal(beamTorque(rebalanced), 9);
  const locked = act(rebalanced, { type: 'insert-wedge' });
  assert.deepEqual([locked.state.phase, locked.state.wedgeInserted], ['wedged', true]);

  const taken = act(locked.state, { type: 'take-ring' });
  assert.deepEqual([taken.state.phase, taken.solved], ['taken', true]);
});

test('重复操作与阶段外操作不推进，戒指只能取一次', () => {
  // 已拂雪后重复拂雪无效。
  const atPin = cleared();
  const snowAgain = act(atPin, { type: 'clear-snow' });
  assert.equal(snowAgain.changed, false);
  assert.deepEqual(snowAgain.state, atPin);

  // 铁销已拔出后重复撬销无效，进度保留。
  const balance = unpinned();
  const leverAgain = act(balance, { type: 'lever-pin' });
  assert.equal(leverAgain.changed, false);
  assert.deepEqual(leverAgain.state, balance);
  assert.equal(leverAgain.state.pinRemoved, true);

  // 拔销前不能架支撑梁、塞木楔或取戒指。
  for (const action of [{ type: 'insert-support' }, { type: 'insert-wedge' }, { type: 'take-ring' }]) {
    const step = act(atPin, action);
    assert.equal(step.changed, false, `${action.type} 提前操作不应改变状态`);
    assert.deepEqual(step.state, atPin);
  }

  // 同一块石头放在同一凹槽里重复放置不重复推进。
  const placed = run(balance, [
    { type: 'place-stone', stone: 1, slot: 'near' },
    { type: 'place-stone', stone: 2, slot: 'far' },
  ]);
  const placeAgain = act(placed, { type: 'place-stone', stone: 1, slot: 'near' });
  assert.equal(placeAgain.changed, false);
  assert.deepEqual(placeAgain.state, placed);

  // 半抬后重复架支撑梁无效。
  const propped = act(placed, { type: 'insert-support' }).state;
  const supportAgain = act(propped, { type: 'insert-support' });
  assert.equal(supportAgain.changed, false);
  assert.equal(supportAgain.state.phase, 'propped');

  // 木楔锁定后不能再搬石头、再架支撑或再塞木楔。
  const wedged = run(propped, [
    { type: 'place-stone', stone: 5, slot: 'near' },
    { type: 'insert-wedge' },
  ]);
  assert.equal(wedged.phase, 'wedged');
  for (const action of [
    { type: 'remove-stone', slot: 'near' },
    { type: 'place-stone', stone: 1, slot: 'far' },
    { type: 'insert-support' },
    { type: 'insert-wedge' },
  ]) {
    const step = act(wedged, action);
    assert.equal(step.changed, false, `锁定后 ${action.type} 不应改变状态`);
    assert.deepEqual(step.state, wedged);
  }

  // 戒指只成功取一次；重复取只会收到提示，已解状态不丢。
  const firstTake = act(wedged, { type: 'take-ring' });
  assert.deepEqual([firstTake.changed, firstTake.solved, firstTake.state.phase], [true, true, 'taken']);
  const secondTake = act(firstTake.state, { type: 'take-ring' });
  assert.deepEqual([secondTake.changed, secondTake.solved], [false, true]);
  assert.deepEqual(secondTake.state, firstTake.state);

  // 已取戒指后所有操作都不再推进或回退。
  for (const action of [
    { type: 'clear-snow' },
    { type: 'choose-fulcrum', stone: 2 },
    { type: 'lever-pin' },
    { type: 'place-stone', stone: 1, slot: 'near' },
    { type: 'remove-stone', slot: 'near' },
    { type: 'insert-support' },
    { type: 'insert-wedge' },
  ]) {
    const step = act(firstTake.state, action);
    assert.equal(step.changed, false, `已取戒指后 ${action.type} 不应改变状态`);
    assert.equal(step.solved, true);
    assert.deepEqual(step.state, firstTake.state);
  }
});

test('两个力矩窗口之外的支撑梁与木楔都不生效，窗口内的可生效', () => {
  // 第一段窗口 [4.5, 5.5]：可达力矩只有 4（太低）、5（窗口内）、7（太高）。
  for (const config of [
    { torque: 4, near: 2, far: 1, allowed: false },
    { torque: 7, near: 5, far: 1, allowed: false },
    { torque: 5, near: 1, far: 2, allowed: true },
  ]) {
    const state = run(unpinned(), [
      { type: 'place-stone', stone: config.near, slot: 'near' },
      { type: 'place-stone', stone: config.far, slot: 'far' },
    ]);
    assert.equal(beamTorque(state), config.torque);
    const step = act(state, { type: 'insert-support' });
    assert.equal(step.changed, config.allowed, `力矩 ${config.torque} 的支撑梁`);
    assert.equal(step.state.phase, config.allowed ? 'propped' : 'balance');
  }

  // 第二段窗口 [8.5, 9.5]：可达力矩只有 7（太低）、9（窗口内）。
  for (const config of [
    { torque: 7, near: 5, far: 1, allowed: false },
    { torque: 9, near: 5, far: 2, allowed: true },
  ]) {
    const state = run(firstBalance(), [
      { type: 'remove-stone', slot: 'near' },
      { type: 'remove-stone', slot: 'far' },
      { type: 'place-stone', stone: config.near, slot: 'near' },
      { type: 'place-stone', stone: config.far, slot: 'far' },
    ]);
    assert.equal(beamTorque(state), config.torque);
    const step = act(state, { type: 'insert-wedge' });
    assert.equal(step.changed, config.allowed, `力矩 ${config.torque} 的木楔`);
    assert.equal(step.state.phase, config.allowed ? 'wedged' : 'propped');
  }
});
