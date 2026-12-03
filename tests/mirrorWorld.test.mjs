import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, knownClues } from '../src/game/state.ts';
import { choose, getScene, turnLloydBoxDial, turnWardrobeMirrorDial } from '../src/game/engine.ts';
import { MIRROR_WORLD_DIALS, TARGET_WARDROBE_DIALS, isMirrorWorldTuned, matchWardrobeFrequency } from '../src/game/wardrobeMirror.ts';
import { LLOYD_BOX_TARGET, isLloydBoxSolved } from '../src/game/lloydBox.ts';
import { diaryForChoice } from '../src/game/diary.ts';
import { emptyRecords, parseRecords, recordChoice, recordMirrorRecessClue, startJourney } from '../src/game/records.ts';

function tunedMirrorState() {
  return {
    ...createGame(),
    scene: 'wardrobe',
    day: 2,
    time: 'morning',
    inventory: ['roomKey', 'bronzeKey'],
    wardrobeDials: [...MIRROR_WORLD_DIALS],
    flags: { ...createGame().flags, enteredInn: true, checkedIn: true, firstNightSlept: true },
  };
}

test('取走古铜钥匙后可继续拨动银镜刻轮，频率Ⅱ开启镜中世界入口', () => {
  const afterKey = {
    ...tunedMirrorState(),
    wardrobeDials: [...TARGET_WARDROBE_DIALS],
  };
  assert.equal(matchWardrobeFrequency(afterKey.wardrobeDials), 'recess');
  const turned = turnWardrobeMirrorDial(afterKey, 0, 1);
  assert.notDeepEqual(turned.wardrobeDials, afterKey.wardrobeDials, '拿到古铜钥匙后应仍可拨动刻轮');
  assert.equal(isMirrorWorldTuned(MIRROR_WORLD_DIALS), true);
  assert.equal(matchWardrobeFrequency(MIRROR_WORLD_DIALS), 'wedding-night');

  const tuned = tunedMirrorState();
  assert.ok(getScene(tuned).choices.some(choice => choice.id === 'enter-mirror'));
  const entered = choose(tuned, 'enter-mirror');
  assert.equal(entered.scene, 'mirrorNeighbor');
  assert.equal(entered.flags.mirrorEntered, true);
  assert.equal(choose(entered, 'leave-mirror').scene, 'neighborRoom');
});

test('初谈与持楔均不能出走，解匣带楔二谈后才可从大厅正门离开', () => {
  let state = choose(choose(tunedMirrorState(), 'enter-mirror'), 'to-mirror-hallway');
  state = choose(state, 'to-mirror-edward');
  const beforeTalk = state;
  state = choose(state, 'talk-mirror-edward');
  assert.equal(state.flags.edwardPlanHeard, true);
  assert.equal(state.flags.edwardReasonHeard, false);
  assert.doesNotMatch(getScene(state).paragraphs.join(''), /路在闭合|石柱|地窖|鹿肉|舍不得/);
  assert.doesNotMatch(knownClues(state).join(''), /路在闭合|石柱|地窖|鹿肉|舍不得/);
  assert.doesNotMatch(diaryForChoice(beforeTalk, 'talk-mirror-edward', state).text, /路在闭合|石柱|地窖|鹿肉|舍不得/);
  const earlyDoor = { ...state, scene: 'mirrorLobbyDoor' };
  assert.equal(getScene(earlyDoor).choices.some(choice => choice.id === 'wedge-and-escape'), false);

  state = choose(choose(state, 'return-mirror-hallway'), 'to-mirror-lloyd');
  state = choose(choose(state, 'inspect-lloyd-map'), 'open-lloyd-box');
  assert.equal(getScene(state).choices.some(choice => choice.id === 'take-door-wedge'), false);

  for (let slot = 0; slot < LLOYD_BOX_TARGET.length; slot++) {
    while ((state.lloydBoxDials?.[slot] ?? [1, 2, 0, 3][slot]) !== LLOYD_BOX_TARGET[slot]) {
      state = turnLloydBoxDial(state, slot, 1);
    }
  }
  assert.equal(isLloydBoxSolved(state.lloydBoxDials), true);
  state = choose(state, 'take-door-wedge');
  assert.ok(state.inventory.includes('doorWedge'));

  state = choose(choose(state, 'back-mirror-lloyd'), 'return-mirror-hallway');
  const unbriefed = { ...state, scene: 'mirrorEdwardRoom', flags: { ...state.flags, edwardMirrorMet: false } };
  assert.equal(getScene(unbriefed).choices.some(choice => choice.id === 'ask-edward-why'), false);
  for (const edwardMirrorMet of [false, true]) {
    const blocked = { ...state, scene: 'mirrorLobbyDoor', flags: { ...state.flags, edwardMirrorMet } };
    assert.equal(getScene(blocked).choices.some(choice => choice.id === 'wedge-and-escape'), false);
    assert.equal(choose(blocked, 'wedge-and-escape'), blocked);
  }
  state = choose(state, 'to-mirror-edward');
  assert.ok(getScene(state).choices.some(choice => choice.id === 'ask-edward-why'));
  state = choose(state, 'ask-edward-why');
  assert.equal(state.flags.edwardReasonHeard, true);
  assert.equal(state.flags.edwardNoteHidden, true);
  state = choose(choose(state, 'return-mirror-hallway'), 'to-mirror-lobby');
  const banquet = choose(state, 'to-mirror-banquet');
  assert.equal(choose(banquet, 'return-mirror-lobby').scene, 'mirrorLobby');
  assert.equal(getScene(banquet).choices.some(choice => choice.id === 'wedge-and-escape'), false);
  state = choose(state, 'inspect-lobby-door');
  assert.ok(getScene(state).choices.some(choice => choice.id === 'wedge-and-escape'));
  const ending = choose(state, 'wedge-and-escape');
  assert.equal(ending.scene, 'mirrorEscapeEnding');
  assert.equal(getScene(ending).ending, '结局 · 镜中出走');
});

test('持铁门楔回访爱德华与山姆房间后，现实二楼出现百年便条且艾米莉解锁深层对质', () => {
  let state = {
    ...choose(choose(tunedMirrorState(), 'enter-mirror'), 'to-mirror-hallway'),
    inventory: ['roomKey', 'bronzeKey', 'doorWedge'],
  };
  state = choose(choose(state, 'to-mirror-edward'), 'talk-mirror-edward');
  state = choose(state, 'ask-edward-why');
  assert.equal(state.flags.edwardReasonHeard, true);
  assert.equal(state.flags.edwardNoteHidden, true);

  state = choose(choose(state, 'return-mirror-hallway'), 'to-mirror-sam');
  state = choose(state, 'take-sam-tally');
  assert.ok(state.inventory.includes('samTally'));
  assert.equal(state.flags.samTallyRead, true);

  state = choose(choose(choose(state, 'back-mirror-sam'), 'return-mirror-hallway'), 'return-mirror-neighbor');
  state = choose(choose(state, 'leave-mirror'), 'back-hallway');
  assert.equal(state.scene, 'hallway');
  assert.ok(getScene(state).choices.some(choice => choice.id === 'take-hallway-note'));
  state = choose(choose(state, 'take-hallway-note'), 'back-hallway');
  assert.ok(state.inventory.includes('edwardNote'));

  state = choose(state, 'go-reception');
  assert.ok(getScene(state).choices.some(choice => choice.id === 'meet-mirror-evidence'));
  state = choose(state, 'meet-mirror-evidence');
  const hubIds = getScene(state).choices.map(choice => choice.id);
  assert.ok(hubIds.includes('ask-sam-tally'));
  assert.ok(hubIds.includes('ask-edward-night'));
  assert.equal(choose(state, 'ask-sam-tally').scene, 'emilySamQuestion');
  assert.equal(choose(state, 'ask-edward-night').scene, 'emilyEdwardNightQuestion');
});

test('0.2.* 旧存档缺失 0.3.0 可选字段时仍可完整读取并继续推进', () => {
  const started = startJourney(emptyRecords(), '2026-12-01T00:00:00.000Z');
  const legacy = structuredClone(started);
  delete legacy.current.state.lloydBoxDials;
  for (const key of [
    'mirrorEntered', 'mirrorRecessClueSeen', 'edwardMirrorMet', 'edwardPlanHeard',
    'lloydMapSeen', 'lloydBoxSolved', 'edwardReasonHeard', 'samTallyRead',
    'edwardNoteHidden', 'edwardNoteFound', 'mirrorBanquetSeen',
  ]) {
    delete legacy.current.state.flags[key];
  }
  const parsed = parseRecords(JSON.stringify(legacy));
  assert.ok(parsed, '旧版存档应通过校验');
  const next = recordChoice(parsed, 'approach', '2026-12-01T00:01:00.000Z');
  assert.equal(next.current.state.scene, 'entrance');
});

test('旧版 v0.3.0 初稿中残留的 mirrorBanquetPush 场景存档会自动迁移到 mirrorLobbyDoor', () => {
  const started = startJourney(emptyRecords(), '2026-12-02T00:00:00.000Z');
  const draft = structuredClone(started);
  draft.current.state.scene = 'mirrorBanquetPush';
  draft.current.checkpoints = [{
    key: 'before-mirror-escape',
    title: '楔住宴会厅大门之前',
    state: { ...structuredClone(draft.current.state), scene: 'mirrorBanquetPush' },
    entries: structuredClone(draft.current.entries),
  }];
  const parsed = parseRecords(JSON.stringify(draft));
  assert.ok(parsed, '含已更名旧镜中场景的存档应自动迁移通过');
  assert.equal(parsed.current.state.scene, 'mirrorLobbyDoor');
  assert.equal(parsed.current.checkpoints[0].state.scene, 'mirrorLobbyDoor');
});


test('取钥匙后衣柜仅留简洁入口，暗槽观察回调持久化且不改变场景', () => {
  const state = { ...tunedMirrorState(), wardrobeDials: [...TARGET_WARDROBE_DIALS] };
  assert.deepEqual(getScene(state).choices.map(choice => choice.id), ['open-mirror-stage', 'back-neighbor']);
  assert.deepEqual(getScene(tunedMirrorState()).choices.map(choice => choice.id), ['open-mirror-stage', 'enter-mirror', 'back-neighbor']);
  let records = startJourney(emptyRecords());
  records.current.state = state;
  const entries = structuredClone(records.current.entries);
  records = recordMirrorRecessClue(records, '2026-12-03T01:00:00.000Z');
  const restored = parseRecords(JSON.stringify(records));
  assert.equal(restored.current.state.flags.mirrorRecessClueSeen, true);
  assert.equal(restored.current.state.scene, 'wardrobe');
  assert.deepEqual(restored.current.state.wardrobeDials, state.wardrobeDials);
  assert.deepEqual(restored.current.entries, entries);
  assert.equal(recordMirrorRecessClue(restored), restored);
});
