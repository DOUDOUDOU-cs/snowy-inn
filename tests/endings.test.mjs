import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { openingScenes } from '../src/story/opening.ts';
import { createGame } from '../src/game/state.ts';
import { ENDINGS_CATALOG, unlockedEndingsFromRecords } from '../src/game/endings.ts';
import { emptyRecords, startJourney, saveManualSlot } from '../src/game/records.ts';

test('六则残章目录完整覆盖全部剧情结局，且每个结局都有专属本地画作与诗签', () => {
  const authoredEndings = Object.entries(openingScenes)
    .map(([sceneId, build]) => ({ sceneId, ending: build({ ...createGame(), scene: sceneId }).ending }))
    .filter(item => Boolean(item.ending));
  assert.equal(ENDINGS_CATALOG.length, authoredEndings.length);
  for (const { sceneId, ending } of authoredEndings) {
    const entry = ENDINGS_CATALOG.find(item => item.scene === sceneId && item.title === ending);
    assert.ok(entry, `缺少结局目录项: ${sceneId} (${ending})`);
    assert.ok(entry.seal.length === 1);
    assert.ok(entry.hint.length >= 10);
    assert.ok(entry.epilogue.length >= 10);
    assert.ok(existsSync(join(process.cwd(), 'public', entry.artSrc.slice(1))), `结局图不存在: ${entry.artSrc}`);
  }
});

test('unlockedEndingsFromRecords 可跨当前旅程、往昔归档与手动档自动汇总已解锁结局', () => {
  let records = startJourney(emptyRecords());
  const baseEntry = records.current.entries[0];
  records = {
    ...records,
    current: { ...records.current, state: { ...records.current.state, scene: 'checkoutEnding' } },
    archives: [
      { ...records.current, id: 'old-1', entries: [{ ...baseEntry, ending: '结局 · 一直向前' }] },
      { ...records.current, id: 'old-2', entries: [{ ...baseEntry, ending: '未知旧结局' }] },
    ],
  };
  records = saveManualSlot(records, 1);
  records = {
    ...records,
    current: { ...records.current, state: { ...records.current.state, scene: 'mirrorEscapeEnding' } },
  };
  const unlocked = unlockedEndingsFromRecords(records);
  assert.equal(unlocked.size, 3);
  assert.ok(unlocked.has('结局 · 退房'));
  assert.ok(unlocked.has('结局 · 一直向前'));
  assert.ok(unlocked.has('结局 · 镜中出走'));
  assert.ok(!unlocked.has('未知旧结局'));
});
