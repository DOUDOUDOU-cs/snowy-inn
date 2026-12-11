import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { openingScenes } from '../src/story/opening.ts';
import { createGame } from '../src/game/state.ts';
import { choose, getScene } from '../src/game/engine.ts';
import { artForScene, sceneArtwork } from '../src/ui/sceneArt.ts';

test('全部剧情场景都对应本地场景图，且有可读的环境描述', () => {
  for (const scene of Object.keys(openingScenes)) {
    assert.ok(sceneArtwork[scene], `${scene} 缺少场景图映射`);
    const art = artForScene({ ...createGame(), scene });
    assert.ok(existsSync(join(process.cwd(), 'public', art.src.slice(1))), `${scene} 图片文件不存在`);
    assert.ok(art.alt.length > 12);
    assert.ok(art.caption.length > 4);
  }
});

function follow(state, ...choices) {
  return choices.reduce((current, id) => {
    assert.ok(getScene(current).choices.some(choice => choice.id === id), `${current.scene} 没有可用的 ${id}`);
    return choose(current, id);
  }, state);
}

test('夜间门前近景与林中远景区分，进入后返回门前恢复原外观', () => {
  const start = createGame();
  const early = artForScene({ ...start, scene: 'forest', forestSteps: 2 });
  const aged = artForScene({ ...start, scene: 'forest', forestSteps: 8 });
  const inside = artForScene({ ...start, scene: 'reception', forestSteps: 8, flags: { ...start.flags, enteredInn: true } });
  const returned = artForScene({ ...start, scene: 'entrance', forestSteps: 8, flags: { ...start.flags, enteredInn: true } });
  assert.equal(early.age, 1);
  assert.equal(aged.age, 3);
  assert.notEqual(aged.src, early.src);
  assert.ok(existsSync(join(process.cwd(), 'public', aged.src.slice(1))));
  assert.equal(inside.age, 0);
  assert.equal(returned.age, 0);
  assert.equal(returned.src, '/scenes/inn-entrance.webp');
  assert.notEqual(returned.src, artForScene(start).src);
  const entrance = follow(start, 'approach');
  assert.equal(artForScene(entrance).src, returned.src);
  assert.equal(artForScene(follow(entrance, 'enter')).src, '/scenes/reception-attended.webp');
});

test('清晨与衰老分别作用于森林远景和门前近景，门前四态各用正式图且不再回退远景', () => {
  // 森林远景：衰老与清晨叠加时仍用衰老的清晨图。
  let state = follow(createGame(), 'walk', 'walk', 'walk', 'walk', 'walk');
  assert.equal(state.scene, 'forest');
  assert.equal(artForScene(state).src, '/scenes/forest-inn-aged.webp');
  assert.equal(artForScene({ ...state, time: 'morning' }).src, '/scenes/forest-inn-aged-morning.webp');
  assert.equal(artForScene({ ...state, time: 'morning' }).age, 2);

  // 门前近景：昼夜 × 衰老各用同机位的正式图，不再回退成森林远景。
  const base = createGame();
  const morning = { ...base, scene: 'entrance', time: 'morning' };
  assert.equal(artForScene(morning).src, '/scenes/inn-entrance-morning.webp');
  const aged = { ...base, scene: 'entrance', forestSteps: 8 };
  assert.equal(artForScene(aged).src, '/scenes/inn-entrance-aged.webp');
  assert.equal(artForScene(aged).age, 3);
  const agedMorning = { ...aged, time: 'morning' };
  assert.equal(artForScene(agedMorning).src, '/scenes/inn-entrance-aged-morning.webp');
  assert.equal(artForScene(agedMorning).age, 3);
  // 进过旅馆后衰老归零，但清晨时间保持；夜间回到原始门前图。
  const returned = { ...agedMorning, flags: { ...base.flags, enteredInn: true } };
  assert.equal(returned.time, 'morning');
  assert.equal(artForScene(returned).age, 0);
  assert.equal(artForScene(returned).src, '/scenes/inn-entrance-morning.webp');
  assert.equal(artForScene({ ...returned, time: 'night' }).src, '/scenes/inn-entrance.webp');
  // 原有的清晨井边映射保持：门前改动不应影响其他清晨变体。
  assert.equal(artForScene({ ...base, scene: 'well', time: 'morning' }).src, '/scenes/well-morning.webp');
});

test('林间道路夜/晨各自使用正式图，两张图互不相同', () => {
  const base = createGame();
  const night = artForScene({ ...base, scene: 'forestRoad' });
  const morning = artForScene({ ...base, scene: 'forestRoad', time: 'morning' });
  assert.equal(night.src, '/scenes/forest-road-night.webp');
  assert.equal(morning.src, '/scenes/forest-road-morning.webp');
  assert.notEqual(night.src, morning.src);
  for (const art of [night, morning]) {
    assert.equal(art.age, 0);
    assert.ok(existsSync(join(process.cwd(), 'public', art.src.slice(1))), `${art.src} 不存在`);
    assert.ok(art.alt.length > 12);
    assert.ok(art.caption.length > 4);
  }
});

test('前台人物随真实接待、早餐离柜与回归剧情切换', () => {
  const reception = follow(createGame(), 'approach', 'enter');
  const morning = follow(reception, 'start-check-in', 'finish-check-in', 'go-room', 'back-room', 'lie-down', 'sleep', 'leave-room', 'go-reception');
  assert.equal(artForScene(reception).src, '/scenes/reception-attended.webp');
  assert.equal(artForScene(morning).src, '/scenes/reception-attended-morning.webp');
  for (const breakfast of ['decline-breakfast', 'eat-breakfast', 'pretend-breakfast']) {
    let state = follow(morning, 'breakfast-offer');
    if (breakfast !== 'decline-breakfast') state = follow(state, 'accept-breakfast');
    state = follow(state, breakfast);
    assert.equal(artForScene(state).src, '/scenes/reception-morning.webp', `${breakfast} 后前台应已离开`);
    state = follow(state, 'back-reception');
    assert.equal(artForScene(state).src, '/scenes/reception-morning.webp');
    for (const flag of ['basementTruthSeen', 'rescuedFromBasement']) {
      assert.equal(artForScene({ ...state, flags: { ...state.flags, [flag]: true } }).src, '/scenes/reception-attended-morning.webp');
    }
  }
});

test('留宿离柜优先于救援和真相，不把前台小姐放在空柜台结局中', () => {
  const start = createGame();
  const state = { ...start, scene: 'reception', fusion: 5, flags: { ...start.flags, checkedIn: true, firstNightSlept: true, choseToStay: true, basementTruthSeen: true, rescuedFromBasement: true } };
  assert.equal(artForScene(state).src, '/scenes/reception.webp');
  assert.equal(artForScene({ ...state, scene: 'emptyDesk' }).src, '/scenes/reception.webp');
  for (const scene of ['newGuest', 'innkeeperEnding']) {
    assert.equal(artForScene({ ...state, scene }).src, '/scenes/ending-innkeeper.webp');
  }
  assert.equal(artForScene(follow(state, 'confront-basement')).src, '/scenes/reception-talk-night.webp');
});

test('两幅肖像与成人合影只在实际调查节点显示，不因已获得线索污染环境图', () => {
  let state = follow(createGame(), 'walk', 'walk', 'walk', 'wait-morning');
  assert.equal(artForScene(state).src, '/scenes/ruins.webp');
  state = follow(state, 'house');
  assert.equal(artForScene(state).src, '/scenes/ruins-family-portrait.webp');
  state = follow(state, 'ruins', 'approach', 'road-to-inn', 'enter');
  assert.equal(artForScene(state).src, '/scenes/reception-attended-morning.webp');
  state = follow(state, 'look-hall-portrait');
  assert.equal(artForScene(state).src, '/scenes/hall-portrait.webp');
  state = follow(state, 'back-reception');
  assert.equal(artForScene(state).src, '/scenes/reception-attended-morning.webp');
  const cabinet = { ...state, scene: 'cabinet', inventory: [...state.inventory, 'bronzeKey'] };
  assert.equal(artForScene(cabinet).src, '/scenes/reception-morning.webp');
  assert.equal(artForScene(follow(cabinet, 'unlock-cabinet')).src, '/scenes/adult-photo.webp');
  assert.equal(artForScene({ ...cabinet, inventory: [...cabinet.inventory, 'adultPhoto'] }).src, '/scenes/reception-morning.webp');
});

test('肉墙必须走到深处才显示，已调查过也不让入口和水道泄露细节', () => {
  const start = createGame();
  const passage = { ...start, scene: 'floodedPassage' };
  const entryArt = {
    basementStairs: '/scenes/basement-stairs.webp',
    basementShore: '/scenes/basement.webp',
    floodedPassage: '/scenes/basement-passage.webp',
    drainHole: '/scenes/basement-drain-hole.webp',
  };
  for (const [scene, src] of Object.entries(entryArt)) {
    assert.equal(artForScene({ ...start, scene }).src, src);
  }
  const flesh = follow(passage, 'follow-wall');
  assert.equal(artForScene(flesh).src, '/scenes/basement-flesh.webp');
  for (const [scene, src] of Object.entries(entryArt)) {
    assert.equal(artForScene({ ...flesh, scene }).src, src);
  }
  assert.equal(artForScene(follow(flesh, 'back-passage')).src, '/scenes/basement-passage.webp');
});

test('跳入水道后画面转入暗水，救援与溺亡不显示陆上台阶或人物身份', () => {
  const start = createGame();
  const hole = { ...start, scene: 'drainHole' };
  const underwater = follow(hole, 'jump');
  assert.equal(artForScene(underwater).src, '/scenes/basement-underwater.webp');
  assert.notEqual(artForScene(underwater).src, artForScene(hole).src);
  const drowned = follow(underwater, 'seek-air');
  assert.equal(drowned.scene, 'drownedEnding');
  assert.equal(artForScene(drowned).src, '/scenes/ending-drowned.webp');
  const rescued = follow({ ...underwater, flags: { ...underwater.flags, emilySawRing: true } }, 'seek-air');
  assert.equal(rescued.scene, 'underwaterRescue');
  assert.equal(artForScene(rescued).src, '/scenes/basement-underwater.webp');
});

test('进入宴会厅后使用可见杯印与拖痕的画面，门外不先暴露调查特写', () => {
  const start = createGame();
  const door = { ...start, scene: 'banquetDoor', flags: { ...start.flags, firstNightSlept: true } };
  const hall = follow(door, 'enter-banquet');
  assert.equal(artForScene(door).src, '/scenes/ground-hall.webp');
  assert.equal(artForScene({ ...door, time: 'morning' }).src, '/scenes/ground-hall-morning.webp');
  assert.equal(artForScene({ ...start, scene: 'banquetDoor' }).src, '/scenes/banquet-door-night.webp');
  assert.equal(artForScene(hall).src, '/scenes/banquet-hall-observed.webp');
  assert.equal(artForScene(follow(hall, 'inspect-banquet-table')).src, '/scenes/banquet-table-closeup.webp');
});

test('第一夜走近虚掩房门仍显示暗长廊，入房才显示水杯和衣柜，睡后使用原长廊', () => {
  const guestRoom = follow(createGame(), 'approach', 'enter', 'start-check-in', 'finish-check-in', 'go-room', 'back-room');
  const hallway = follow(guestRoom, 'investigate');
  assert.equal(artForScene(hallway).src, '/scenes/upstairs-hall-night.webp');
  const door = follow(hallway, 'neighbor-door');
  assert.equal(artForScene(door).src, artForScene(hallway).src);
  assert.doesNotMatch(artForScene(door).alt, /水杯|半杯水|衣柜/u);
  const neighborRoom = follow(door, 'enter-neighbor');
  assert.equal(artForScene(neighborRoom).src, '/scenes/neighbor-room-night.webp');
  assert.notEqual(artForScene(neighborRoom).src, artForScene(door).src);
  const morningRoom = follow(guestRoom, 'lie-down', 'sleep');
  assert.equal(artForScene(morningRoom).src, '/scenes/guest-room-morning.webp');
  const morningHall = follow(morningRoom, 'leave-room');
  assert.equal(artForScene(morningHall).src, '/scenes/upstairs-hall.webp');
  assert.equal(artForScene(follow(morningHall, 'neighbor-door')).src, '/scenes/upstairs-hall.webp');
});

test('夜间厨房有制作香肠的人，清晨台面清理；第一夜隔壁房没有亮灯', () => {
  let state = follow(createGame(), 'approach', 'enter', 'start-check-in', 'finish-check-in', 'go-room', 'neighbor-door', 'enter-neighbor');
  assert.equal(artForScene(state).src, '/scenes/neighbor-room-night.webp');
  state = follow(state, 'back-hallway', 'follow-night-sound', 'ground-hall', 'kitchen-threshold');
  assert.equal(artForScene(state).src, '/scenes/night-kitchen-attended-v2.webp');
  const morning = { ...state, scene: 'groundHall', time: 'morning', flags: { ...state.flags, firstNightSlept: true } };
  assert.equal(artForScene(morning).src, '/scenes/ground-hall-morning.webp');
  assert.equal(artForScene(follow(morning, 'kitchen-threshold')).src, '/scenes/kitchen-morning-v2.webp');
  assert.equal(artForScene({ ...morning, scene: 'neighborRoom' }).src, '/scenes/neighbor-room.webp');
});

test('早餐接受之后才显示餐盘，登记簿只在翻看和填写时显示', () => {
  const start = createGame();
  const offer = { ...start, scene: 'breakfastOffer' };
  assert.equal(artForScene(offer).src, '/scenes/reception-talk-night.webp');
  assert.equal(artForScene({ ...offer, time: 'morning' }).src, '/scenes/reception-talk-morning.webp');
  const plate = follow(offer, 'accept-breakfast');
  assert.equal(artForScene(plate).src, '/scenes/breakfast-detail.webp');
  assert.equal(artForScene(follow(plate, 'inspect-food')).src, '/scenes/breakfast-cut.webp');
  const neighborWater = { ...start, scene: 'neighborWater' };
  assert.equal(artForScene(neighborWater).src, '/scenes/neighbor-water-full.webp');
  const drank = follow(neighborWater, 'drink-neighbor-water');
  assert.equal(artForScene(drank).src, '/scenes/neighbor-water-drank.webp');
  assert.equal(artForScene({ ...drank, scene: 'neighborWater' }).src, '/scenes/neighbor-water-drank.webp');
  const reception = follow(start, 'approach', 'enter');
  assert.equal(artForScene(reception).src, '/scenes/reception-attended.webp');
  assert.equal(artForScene(follow(reception, 'look-registry')).src, '/scenes/registry-detail.webp');
  assert.equal(artForScene(follow(reception, 'start-check-in')).src, '/scenes/registry-detail.webp');
});

test('遗迹石槛取戒与撬开节点按昼夜切换对应近景，取走戒指后不再显示戒指画面', () => {
  const nightCover = routeFrom(createGame(), 'walk', 'walk', 'walk', 'rest');
  assert.equal(nightCover.scene, 'ringFind');
  assert.equal(artForScene(nightCover).src, '/scenes/ruins-rubble-night.webp');
  const nightLifted = choose(nightCover, 'uncover-ring');
  assert.equal(nightLifted.scene, 'ringUncovered');
  assert.equal(artForScene(nightLifted).src, '/scenes/ruins-rubble-lifted-night.webp');

  const morningCover = routeFrom(createGame(), 'walk', 'walk', 'walk', 'wait-morning', 'search-ring');
  assert.equal(morningCover.scene, 'ringFind');
  assert.equal(artForScene(morningCover).src, '/scenes/ruins-rubble-morning.webp');
  const morningLifted = choose(morningCover, 'uncover-ring');
  assert.equal(artForScene(morningLifted).src, '/scenes/ruins-rubble-lifted-morning.webp');

  const afterTaken = { ...choose(morningLifted, 'take-ring'), scene: 'ringFind' };
  assert.equal(artForScene(afterTaken).src, '/scenes/ruins-crevice-morning.webp');
  assert.equal(artForScene({ ...afterTaken, time: 'night' }).src, '/scenes/ruins-crevice-night.webp');
});

function routeFrom(start, ...choices) {
  return follow(start, ...choices);
}

test('镜中邻房使用独立宏阔古铜镜画面且不随现实昼夜换图，离镜后恢复现实房间并保留清晨对质近景', () => {
  for (const time of ['night', 'morning']) {
    const base = createGame();
    const mirror = { ...base, scene: 'mirrorNeighbor', time,
      flags: { ...base.flags, firstNightSlept: time === 'morning' } };
    assert.equal(artForScene(mirror).src, '/scenes/mirror-neighbor-room.webp');
    const returned = follow(mirror, 'leave-mirror');
    assert.equal(returned.time, time);
    assert.equal(artForScene(returned).src, time === 'night' ? '/scenes/neighbor-room-night.webp' : '/scenes/neighbor-room.webp');
    for (const scene of ['emilySamQuestion', 'emilyEdwardNightQuestion', 'truthHub']) {
      assert.equal(artForScene({ ...returned, scene }).src,
        time === 'morning' ? '/scenes/reception-talk-morning.webp' : '/scenes/reception-talk-night.webp');
    }
  }
  const base = createGame();
  assert.equal(artForScene({ ...base, scene: 'nightKitchenTalk' }).src, '/scenes/night-kitchen-talk.webp');
  assert.equal(artForScene({ ...base, scene: 'nightKitchenMeat' }).src, '/scenes/night-kitchen-talk.webp');
  assert.equal(artForScene({ ...base, scene: 'mirrorEdwardTalk' }).src, '/scenes/mirror-edward-talk.webp');
  assert.equal(artForScene({ ...base, scene: 'mirrorEdwardWhy' }).src, '/scenes/mirror-edward-talk.webp');
  assert.equal(artForScene({ ...base, scene: 'wallVoice' }).src, '/scenes/basement-wall-listen.webp');
  assert.equal(artForScene({ ...base, scene: 'wallVoiceReply' }).src, '/scenes/basement-wall-listen.webp');
  assert.equal(artForScene({ ...base, scene: 'doorplates' }).src, '/scenes/ruins-doorplates.webp');
  assert.equal(artForScene({ ...base, scene: 'brokenPillar' }).src, '/scenes/basement-pillar-closeup.webp');
  assert.equal(artForScene({ ...base, scene: 'wallTap' }).src, '/scenes/basement-tap-closeup.webp');
  assert.equal(artForScene({ ...base, scene: 'escape' }).src, '/scenes/ending-escape.webp');
  assert.equal(artForScene({ ...base, scene: 'checkoutEnding' }).src, '/scenes/ending-checkout.webp');
});

test('大厅正门仅二谈后近看时打开，退回大厅即恢复闭门且现实昼夜不改变镜中图源', () => {
  for (const time of ['night', 'morning']) {
    const base = { ...createGame(), scene: 'mirrorLobby', time };
    for (const reason of [false, undefined]) {
      const closed = { ...base, flags: { ...base.flags } };
      if (reason === undefined) delete closed.flags.edwardReasonHeard;
      else closed.flags.edwardReasonHeard = reason;
      assert.equal(artForScene(closed).src, '/scenes/mirror-lobby.webp');
      assert.equal(artForScene(follow(closed, 'inspect-lobby-door')).src, '/scenes/mirror-lobby.webp');
    }
    const briefed = { ...base, flags: { ...base.flags, edwardReasonHeard: true } };
    assert.equal(artForScene(briefed).src, '/scenes/mirror-lobby.webp');
    const opened = follow(briefed, 'inspect-lobby-door');
    const openArt = artForScene(opened);
    assert.equal(openArt.src, '/scenes/mirror-lobby-open.webp');
    assert.ok(existsSync(join(process.cwd(), 'public', openArt.src.slice(1))));
    const returned = follow(opened, 'back-mirror-lobby');
    assert.equal(returned.flags.edwardReasonHeard, true);
    assert.equal(artForScene(returned).src, '/scenes/mirror-lobby.webp');
    assert.equal(artForScene(follow(returned, 'to-mirror-banquet')).src, '/scenes/mirror-banquet-night.webp');
  }
});

test('图片读取无副作用，所有状态变体都只引用离线素材', () => {
  const start = createGame();
  for (const scene of Object.keys(openingScenes)) {
    for (const time of ['night', 'morning']) {
      for (const enteredInn of [false, true]) {
        const state = { ...start, scene, time, forestSteps: 8, flags: { ...start.flags, enteredInn } };
        const before = structuredClone(state);
        const art = artForScene(state);
        assert.deepEqual(state, before);
        assert.match(art.src, /^\/scenes\/[a-z0-9-]+\.webp$/);
        assert.ok(existsSync(join(process.cwd(), 'public', art.src.slice(1))), `${scene} ${time} 变体 ${art.src} 不存在`);
      }
    }
  }
});
