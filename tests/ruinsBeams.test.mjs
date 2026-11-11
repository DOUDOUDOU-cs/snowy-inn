import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BEAM_REST_ANGLE, BEAM_STAGE_ONE_ANGLE, BEAM_STAGE_TWO_ANGLE,
  beamAction, beamAngle, beamTorque, createBeamPuzzle, stoneInSlot,
} from '../src/game/ruinsBeams.ts';

function run(state, ...actions) {
  let current = state;
  const steps = [];
  for (const action of actions) {
    const step = beamAction(current, action);
    current = step.state;
    steps.push(step);
  }
  return { state: current, steps };
}

const snow = () => ({ type: 'clear-snow' });
const pin = () => ({ type: 'pull-pin' });
const place = (stone, slot) => ({ type: 'place-stone', stone, slot });
const remove = slot => ({ type: 'remove-stone', slot });
const support = () => ({ type: 'insert-support' });
const wedge = () => ({ type: 'insert-wedge' });
const ring = () => ({ type: 'take-ring' });

test('完整机关链：拂雪→拔销→第一段配重→支撑→换配重→木楔→取戒指', () => {
  let state = createBeamPuzzle();
  assert.equal(state.phase, 'inspect');

  state = run(state, snow(), snow()).state;
  assert.equal(state.phase, 'pin');
  assert.equal(state.snowCleared, 2);
  assert.equal(beamAction(state, snow()).changed, false);

  const pulled = beamAction(state, pin());
  state = pulled.state;
  assert.equal(pulled.changed, true);
  assert.equal(state.phase, 'balance');
  assert.equal(state.pinRemoved, true);
  assert.equal(beamAction(state, pin()).changed, false);

  const first = run(state, place(1, 'near'), place(2, 'far'));
  state = first.state;
  assert.equal(beamTorque(state), 5);
  assert.equal(beamAngle(state), BEAM_STAGE_ONE_ANGLE);
  assert.equal(first.steps.at(-1).feedback.includes('第一道'), true);

  const propped = beamAction(state, support());
  state = propped.state;
  assert.equal(propped.changed, true);
  assert.equal(state.phase, 'propped');
  assert.equal(state.supportInserted, true);
  assert.equal(beamAngle(state), BEAM_STAGE_ONE_ANGLE);

  // 第一段的配重在第二段窗口之外，木楔塞不进
  assert.equal(beamAction(state, wedge()).changed, false);

  // 换成 5@near + 2@far，力矩 9，正好在第二段窗口
  state = run(state, place(5, 'near')).state;
  assert.equal(beamTorque(state), 9);
  assert.equal(beamAngle(state), BEAM_STAGE_TWO_ANGLE);
  state = run(state, place(2, 'far')).state;
  assert.equal(beamTorque(state), 9);

  const wedged = beamAction(state, wedge());
  state = wedged.state;
  assert.equal(wedged.changed, true);
  assert.equal(state.phase, 'wedged');
  assert.equal(state.wedgeInserted, true);

  const taken = beamAction(state, ring());
  assert.equal(taken.solved, true);
  assert.equal(taken.state.phase, 'taken');
  assert.equal(beamAction(taken.state, ring()).solved, true);
  assert.equal(beamAction(taken.state, snow()).changed, false);
});

test('拔销只在露出铁销之后有效，重复拔销不推进', () => {
  let state = createBeamPuzzle();
  const early = beamAction(state, pin());
  assert.equal(early.changed, false);
  assert.equal(early.state.phase, 'inspect');

  state = run(state, snow()).state;
  assert.equal(state.phase, 'inspect');
  assert.equal(beamAction(state, pin()).changed, false);
  state = run(state, snow()).state;
  assert.equal(state.phase, 'pin');
  assert.equal(beamAction(state, pin()).changed, true);
});

test('放置/取回石头；同一块石头只能在一个凹槽里', () => {
  let state = run(createBeamPuzzle(), snow(), snow(), pin()).state;
  state = run(state, place(2, 'near')).state;
  assert.equal(stoneInSlot(state, 'near'), 2);
  assert.equal(stoneInSlot(state, 'far'), null);

  state = run(state, place(2, 'far')).state;
  assert.equal(stoneInSlot(state, 'near'), null);
  assert.equal(stoneInSlot(state, 'far'), 2);
  assert.equal(beamTorque(state), 4);

  state = run(state, remove('far')).state;
  assert.equal(stoneInSlot(state, 'far'), null);
  assert.equal(beamTorque(state), 0);
  assert.equal(beamAction(state, remove('far')).changed, false);
});

test('过载会清空两个凹槽，但保留拂雪与拔销进度', () => {
  let state = run(createBeamPuzzle(), snow(), snow(), pin()).state;
  state = run(state, place(5, 'far')).state;
  assert.equal(beamTorque(state), 10); // 10 不算过载

  const overload = beamAction(state, place(1, 'near'));
  assert.equal(overload.changed, true);
  assert.equal(beamTorque(overload.state), 0);
  assert.equal(overload.state.nearSlot, null);
  assert.equal(overload.state.farSlot, null);
  assert.equal(overload.state.phase, 'balance');
  assert.equal(overload.state.pinRemoved, true);
  assert.equal(overload.state.snowCleared, 2);
  assert.match(overload.feedback, /翻|滚|雪/);
});

test('两段窗口之外塞不进支撑梁/木楔；错误重量不会推进阶段', () => {
  let state = run(createBeamPuzzle(), snow(), snow(), pin()).state;

  // 只放一块：拒绝
  state = run(state, place(2, 'near')).state;
  assert.equal(beamAction(state, support()).changed, false);

  // 力矩 4（近 2 + 远 1）：太轻
  state = run(state, place(2, 'near'), place(1, 'far')).state;
  assert.equal(beamTorque(state), 4);
  assert.equal(beamAction(state, support()).changed, false);

  // 力矩 7（近 5 + 远 1）：太重
  state = run(state, place(5, 'near')).state;
  assert.equal(beamTorque(state), 7);
  assert.equal(beamAction(state, support()).changed, false);

  // 力矩 5：通过
  state = run(state, place(1, 'far')).state; // far 1, near 5 -> 7? 重新配
  state = run(createBeamPuzzle(), snow(), snow(), pin(), place(1, 'near'), place(2, 'far')).state;
  assert.equal(beamTorque(state), 5);
  assert.equal(beamAction(state, support()).changed, true);

  // 第二段：力矩 7 被木楔拒绝，9 通过
  let propped = beamAction(state, support()).state;
  propped = run(propped, place(5, 'near')).state; // near 5 + far 2 => 9
  assert.equal(beamTorque(propped), 9);
  const wedged = beamAction(propped, wedge());
  assert.equal(wedged.changed, true);
});

test('阶段保护与幂等：重复/越权操作不推进', () => {
  let state = createBeamPuzzle();
  assert.equal(beamAction(state, support()).changed, false);
  assert.equal(beamAction(state, wedge()).changed, false);
  assert.equal(beamAction(state, ring()).changed, false);
  assert.equal(beamAction(state, remove('near')).changed, false);

  state = run(state, snow(), snow(), pin()).state;
  const placed = beamAction(state, place(1, 'near'));
  assert.equal(placed.changed, true);
  const same = beamAction(placed.state, place(1, 'near'));
  assert.equal(same.changed, false);
  assert.equal(beamTorque(same.state), 1);

  const propped = beamAction(run(state, place(1, 'near'), place(2, 'far')).state, support()).state;
  const wedged = beamAction(run(propped, place(5, 'near')).state, wedge()).state;
  assert.equal(wedged.phase, 'wedged');
  assert.equal(beamAction(wedged, place(5, 'near')).changed, false);
  assert.equal(beamAction(wedged, remove('near')).changed, false);
  assert.equal(beamAction(wedged, support()).changed, false);
  assert.equal(beamAction(wedged, wedge()).changed, false);
});

test('横梁角度连续、可读：空载在最平，第一段/第二段分别对准刻线', () => {
  let state = run(createBeamPuzzle(), snow(), snow(), pin()).state;
  assert.equal(beamAngle(state), BEAM_REST_ANGLE);

  state = run(state, place(1, 'near')).state;
  const light = beamAngle(state);
  state = run(state, place(2, 'far')).state;
  assert.equal(beamAngle(state), BEAM_STAGE_ONE_ANGLE);
  assert.equal(light > beamAngle(state), true);

  // 力矩 7 落在两段之间
  const middle = run(state, place(5, 'near')).state;
  assert.equal(beamTorque(middle), 9);
  assert.equal(beamAngle(middle), BEAM_STAGE_TWO_ANGLE);

  // 拔销前始终停在最平的角度
  const locked = run(createBeamPuzzle(), snow(), snow()).state;
  assert.equal(beamAngle(locked), BEAM_REST_ANGLE);
});

test('规则不修改传入状态，每步反馈都有文字', () => {
  const state = run(createBeamPuzzle(), snow(), snow(), pin(), place(1, 'near')).state;
  const snapshot = JSON.stringify(state);
  const step = beamAction(state, place(2, 'far'));
  assert.equal(JSON.stringify(state), snapshot);
  assert.notEqual(step.state, state);
  assert.equal(typeof step.feedback, 'string');
  assert.equal(step.feedback.length > 0, true);
});
