import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/game/state.ts';
import { artForScene } from '../src/ui/sceneArt.ts';
import { audioProfileForScene } from '../src/ui/sceneAudio.ts';

test('现实旧宴会厅具备专属空厅音场与残响华尔兹背景音乐，不再静音或误用暖炉声', () => {
  const base = createGame();
  for (const scene of ['banquetHall', 'banquetTable', 'banquetEcho']) {
    const state = { ...base, scene, time: 'morning', flags: { ...base.flags, firstNightSlept: true } };
    const profile = audioProfileForScene(state, artForScene(state).tone, false);
    assert.equal(profile.zone, 'banquet', `${scene} 应切到空宴会厅音场`);
    assert.equal(profile.musicMood, 'banquet-ghost', `${scene} 应播放现实宴会厅残响华尔兹`);
  }
});

test('镜中婚宴厅散席前播放明朗婚宴华尔兹，散席后随剧情陷入寂静', () => {
  const base = createGame();
  for (const scene of ['mirrorBanquet', 'mirrorMondTalk']) {
    const lively = { ...base, scene, flags: { ...base.flags, mondExodusDone: false } };
    const livelyProfile = audioProfileForScene(lively, artForScene(lively).tone, false);
    assert.equal(livelyProfile.zone, 'mirror-banquet');
    assert.equal(livelyProfile.musicMood, 'banquet-feast');

    const empty = { ...base, scene, flags: { ...base.flags, mondExodusDone: true } };
    const emptyProfile = audioProfileForScene(empty, artForScene(empty).tone, false);
    assert.equal(emptyProfile.zone, 'banquet');
    assert.equal(emptyProfile.musicMood, 'none');
  }

  const mirrorHall = { ...base, scene: 'mirrorHallway', flags: { ...base.flags, mondExodusDone: false } };
  assert.equal(audioProfileForScene(mirrorHall, artForScene(mirrorHall).tone, false).musicMood, 'mirror');

  const mirrorHallAfter = { ...mirrorHall, flags: { ...mirrorHall.flags, mondExodusDone: true } };
  assert.equal(audioProfileForScene(mirrorHallAfter, artForScene(mirrorHallAfter).tone, false).musicMood, 'none');

  const ending = { ...base, scene: 'farewellEnding' };
  assert.equal(audioProfileForScene(ending, artForScene(ending).tone, true).musicMood, 'ending');
});
