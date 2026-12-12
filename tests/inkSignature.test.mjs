import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MIN_SIGNATURE_INK_LENGTH,
  buildInkCurveSegment,
  calligraphicNibWidth,
  hasEnoughSignatureInk,
  loadJourneySignature,
  saveJourneySignature,
} from '../src/ui/inkSignature.ts';

test('蘸水钢笔笔锋随书写速度平滑收细，且始终保持在自然笔宽区间内', () => {
  const slow = calligraphicNibWidth(0.05);
  const medium = calligraphicNibWidth(0.8);
  const fast = calligraphicNibWidth(2.4);
  assert.ok(slow > medium && medium > fast, '慢笔墨更丰厚，快笔笔锋更细');
  assert.ok(slow <= 4.75 && fast >= 1.55, '笔宽应落在合理区间内');

  const smoothed = calligraphicNibWidth(2.4, slow);
  assert.ok(smoothed < slow && smoothed > fast, '相邻采样点之间应平滑过渡避免突跳');
});

test('二次贝塞尔中点插值过滤极小抖动，并连续输出光滑曲线段', () => {
  const jitter = buildInkCurveSegment(10, 10, { x: 10, y: 10, time: 100 }, { x: 10.2, y: 10.1, time: 116 });
  assert.equal(jitter, null);

  const seg = buildInkCurveSegment(10, 10, { x: 20, y: 14, time: 100 }, { x: 32, y: 26, time: 120 }, 3.2);
  assert.ok(seg);
  assert.equal(seg.fromX, 10);
  assert.equal(seg.fromY, 10);
  assert.equal(seg.ctrlX, 20);
  assert.equal(seg.ctrlY, 14);
  assert.equal(seg.toX, 26);
  assert.equal(seg.toY, 20);
  assert.ok(seg.distance > 16);
  assert.ok(seg.width >= 1.55 && seg.width <= 4.75);
});

test('签名笔迹长度阈值拦截误触，并按旅程 ID 安全读写本地手写签名字迹', () => {
  assert.equal(hasEnoughSignatureInk(0), false);
  assert.equal(hasEnoughSignatureInk(MIN_SIGNATURE_INK_LENGTH - 1), false);
  assert.equal(hasEnoughSignatureInk(MIN_SIGNATURE_INK_LENGTH), true);

  const map = new Map();
  const storage = {
    getItem: key => map.get(key) ?? null,
    setItem: (key, value) => { map.set(key, value); },
  };
  const pngUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB';
  assert.equal(saveJourneySignature('journey-1', pngUrl, storage), true);
  assert.equal(loadJourneySignature('journey-1', storage), pngUrl);
  assert.equal(loadJourneySignature('journey-2', storage), null);
  assert.equal(saveJourneySignature('journey-1', 'javascript:alert(1)', storage), false);
  assert.equal(loadJourneySignature('journey-1', { getItem: () => 'not-a-png', setItem: () => {} }), null);
});
