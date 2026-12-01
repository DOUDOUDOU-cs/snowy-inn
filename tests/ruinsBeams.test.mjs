import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BEAM_CONTACT_X,
  LINTEL_MAX_LIFT_DEG,
  WEDGE_REQUIRED_LIFT,
  beamAction,
  beamLiftRatio,
  canInsertWedge,
  createBeamPuzzle,
  fulcrumLiftCap,
  isMoundCleared,
  solveInsertedPoleKinematics,
} from '../src/game/ruinsBeams.ts';

function run(state, ...actions) {
  let current = state;
  let last = null;
  for (const action of actions) {
    last = beamAction(current, action);
    current = last.state;
  }
  return { state: current, last };
}

test('纯环境连续物理完整链路：局部扫雪 → 拖开铁环残门板与压石 → 连续地面近梁垫青石 → 插木椽 → 重石压尾 → 塞石楔 → 直接取戒', () => {
  let state = createBeamPuzzle();
  assert.equal(beamLiftRatio(state), 0);

  // 三处积雪各自独立遮挡对应物件：先清左雪堆即可搬重石，无需等其他雪堆
  state = beamAction(state, { type: 'rub-snow', index: 0, delta: 0.8 }).state;
  assert.equal(isMoundCleared(state, 0), true);
  assert.equal(isMoundCleared(state, 1), false);

  // 未搬开重石时拉木椽会产生被压震颤反应
  assert.equal(beamAction(state, { type: 'insert-pole' }).reaction, 'pole-pinned-rattle');

  // 搬开重石到左下雪地
  state = beamAction(state, { type: 'drop-heavy', x: 14, y: 76 }).state;
  assert.equal(state.heavyStoneFreed, true);

  // 清开前侧与石槛积雪，拖走破门板露出撬口与石楔
  state = run(
    state,
    { type: 'rub-snow', index: 1, delta: 0.85 },
    { type: 'rub-snow', index: 2, delta: 0.85 },
    { type: 'drag-shutter', x: 18, y: 89 },
  ).state;
  assert.equal(state.shutterCleared, true);

  // 门楣未撬开时抓戒指与硬抬门楣只产生纯物理碰撞/沉重回落反应
  assert.equal(beamAction(state, { type: 'touch-trapped-ring' }).reaction, 'ring-clink');
  assert.equal(beamAction(state, { type: 'tug-beam' }).reaction, 'beam-heavy-thud');

  // 将平顶花岗岩放到紧贴门楣的连续地面 x=48.5，插入断木椽
  state = run(
    state,
    { type: 'drop-stone', stone: 'flat', x: 48.5, y: 76 },
    { type: 'insert-pole' },
  ).state;
  assert.equal(state.fulcrum, 'flat');
  assert.equal(state.fulcrumX, 48.5);
  assert.equal(state.poleInserted, true);

  // 手压撬杠撬起门楣，松手则重力回弹
  state = beamAction(state, { type: 'press-pole', force: 0.92 }).state;
  assert.ok(beamLiftRatio(state) >= WEDGE_REQUIRED_LIFT);
  const rebound = beamAction(state, { type: 'release-pole' });
  state = rebound.state;
  assert.equal(rebound.reaction, 'beam-rebound');
  assert.equal(beamLiftRatio(state), 0);

  // 拖沉重墙石压住撬杠尾端，门楣保持高抬
  const anchored = beamAction(state, { type: 'drop-heavy', x: 22, y: 77 });
  state = anchored.state;
  assert.equal(anchored.reaction, 'boulder-anchored');
  assert.equal(state.counterweightSet, true);
  assert.equal(canInsertWedge(state), true);

  // 拖尖头石楔塞入门楣缝隙稳固锁定
  const wedged = beamAction(state, { type: 'try-wedge', x: 61.5, y: 73.2 });
  state = wedged.state;
  assert.equal(wedged.wedgeJustLocked, true);
  assert.equal(wedged.solved, false);
  assert.equal(state.wedgeLocked, true);

  // 直接抓取露出的金戒指完成整个场景交互
  const taken = beamAction(state, { type: 'grab-ring' });
  assert.equal(taken.reaction, 'ring-taken');
  assert.equal(taken.solved, true);
  assert.equal(taken.state.ringTaken, true);
});

test('连续杠杆力臂：平顶石放得离门楣过远时抬升受限、石楔卡不进，推近后自动获得足够机械利益', () => {
  assert.ok(fulcrumLiftCap(36) < 0.45);
  assert.ok(fulcrumLiftCap(48) > 0.95);

  let state = run(
    createBeamPuzzle(),
    { type: 'rub-snow', index: 0, delta: 1 },
    { type: 'rub-snow', index: 1, delta: 1 },
    { type: 'rub-snow', index: 2, delta: 1 },
    { type: 'drop-heavy', x: 14, y: 76 },
    { type: 'drag-shutter', x: 16, y: 90 },
    { type: 'drop-stone', stone: 'flat', x: 35.5, y: 80 },
    { type: 'insert-pole' },
    { type: 'drop-heavy', x: 18, y: 78 },
  ).state;

  assert.equal(state.counterweightSet, true);
  assert.ok(beamLiftRatio(state) < WEDGE_REQUIRED_LIFT);
  assert.equal(canInsertWedge(state), false);
  assert.equal(beamAction(state, { type: 'try-wedge', x: 61.5, y: 73.2 }).reaction, 'wedge-bump');

  // 搬下重石，将平顶石沿地面推近至 x=48，再次压上重石即可塞入石楔
  state = run(
    state,
    { type: 'drop-heavy', x: 13, y: 76 },
    { type: 'drop-stone', stone: 'flat', x: 48, y: 76 },
    { type: 'drop-heavy', x: 22, y: 78 },
    { type: 'try-wedge', x: 61.5, y: 73.2 },
  ).state;
  assert.equal(state.wedgeLocked, true);
});

test('圆卵石在连续支点带受力时自动滚飞复位，不论手压还是重石压尾', () => {
  let state = run(
    createBeamPuzzle(),
    { type: 'rub-snow', index: 0, delta: 1 },
    { type: 'rub-snow', index: 1, delta: 1 },
    { type: 'drop-heavy', x: 14, y: 76 },
    { type: 'drag-shutter', x: 16, y: 90 },
    { type: 'drop-stone', stone: 'round', x: 47, y: 77 },
    { type: 'insert-pole' },
  ).state;

  const slipHand = beamAction(state, { type: 'press-pole', force: 0.65 });
  assert.equal(slipHand.reaction, 'cobble-slip');
  assert.equal(slipHand.state.fulcrum, 'none');
  assert.equal(slipHand.state.slipCount, 1);

  const again = beamAction(slipHand.state, { type: 'drop-stone', stone: 'round', x: 47, y: 77 }).state;
  const slipBoulder = beamAction(again, { type: 'drop-heavy', x: 22, y: 78 });
  assert.equal(slipBoulder.reaction, 'cobble-slip');
  assert.equal(slipBoulder.state.fulcrum, 'none');
  assert.equal(slipBoulder.state.counterweightSet, false);
  assert.equal(slipBoulder.state.slipCount, 2);
});

test('撬杠与横梁几何接触不变量：从静止到最高抬升角，撬杠右端始终紧贴门楣底面无悬空脱离', () => {
  const W = 1536;
  const H = 1024;
  for (const fx of [35, 42, 48, 51]) {
    for (const lift of [0, 0.4, 0.8, 0.92, 1.0]) {
      const pose = solveInsertedPoleKinematics('flat', fx, lift, 1);
      const rad = (pose.deg * Math.PI) / 180;
      const tipX = (pose.centerX / 100) * W + Math.cos(rad) * (0.196 * W);
      const tipY = (pose.centerY / 100) * H + Math.sin(rad) * (0.196 * W);

      const beamRad = ((lift * LINTEL_MAX_LIFT_DEG) * Math.PI) / 180;
      const dx = ((BEAM_CONTACT_X - 90.5) / 100) * W;
      const dy = ((76.2 - 73.5) / 100) * H;
      const beamNotchX = 0.905 * W + dx * Math.cos(beamRad) - dy * Math.sin(beamRad);
      const beamNotchY = 0.735 * H + dx * Math.sin(beamRad) + dy * Math.cos(beamRad);

      assert.ok(Math.hypot(tipX - beamNotchX, tipY - beamNotchY) < 0.05);
    }
  }
});
