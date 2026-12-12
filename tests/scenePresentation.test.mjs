import test from 'node:test';
import assert from 'node:assert/strict';
import { openingScenes } from '../src/story/opening.ts';
import { createGame } from '../src/game/state.ts';
import { choose, getScene } from '../src/game/engine.ts';
import { artForScene } from '../src/ui/sceneArt.ts';
import { presentationForScene } from '../src/ui/scenePresentation.ts';
import { solvedCordOrder } from '../src/game/cordPuzzle.ts';
import { TARGET_WARDROBE_DIALS, MIRROR_WORLD_DIALS } from '../src/game/wardrobeMirror.ts';

const present = state => presentationForScene(state, getScene(state), artForScene(state));
const actionGroup = (state, id) => present(state).groups.find(group => group.choices.some(choice => choice.id === id));

test('镜门、门楔与跨时便条解锁后仍有明确行动入口和返回路径', () => {
  const base = createGame();
  const profiles = [
    { ...base, scene: 'wardrobe', inventory: ['bronzeKey'], wardrobeDials: [...MIRROR_WORLD_DIALS] },
    { ...base, scene: 'mirrorLloydBox', lloydBoxDials: [0, 3, 1, 2] },
    { ...base, scene: 'mirrorLobbyDoor', inventory: ['doorWedge'], flags: { ...base.flags, edwardReasonHeard: true } },
    { ...base, scene: 'mirrorEdwardRoom', inventory: ['doorWedge'], flags: { ...base.flags, edwardMirrorMet: true } },
    { ...base, scene: 'hallway', time: 'morning', flags: { ...base.flags, firstNightSlept: true, edwardNoteHidden: true } },
    { ...base, scene: 'truthHub', inventory: ['samTally', 'edwardNote'] },
  ];
  for (const state of profiles) {
    const groups = present(state).groups;
    assert.deepEqual(groups.flatMap(group => group.choices.map(choice => choice.id)).sort(),
      getScene(state).choices.map(choice => choice.id).sort(), state.scene);
    assert.ok(!groups.some(group => group.id.startsWith('context-')), state.scene);
  }
  assert.equal(actionGroup(profiles[0], 'enter-mirror').id, 'wardrobe');
  assert.equal(actionGroup(profiles[1], 'take-door-wedge').id, 'lloyd-box');
  assert.equal(actionGroup(profiles[2], 'back-mirror-lobby').edge, 'left');
  const note = actionGroup(profiles[4], 'take-hallway-note');
  const neighbor = actionGroup(profiles[4], 'neighbor-door');
  assert.ok(Math.abs(note.anchor.x - neighbor.anchor.x) > (note.area.w + neighbor.area.w) / 2,
    '204 门缝和隔壁房门点击范围应分开');
});
function follow(state, ...ids) {
  return ids.reduce((current, id) => {
    assert.ok(actionGroup(current, id), `${current.scene}: ${id} 无呈现入口`);
    return choose(current, id);
  }, state);
}

function states() {
  const base = createGame();
  const allFlags = Object.fromEntries(Object.keys(base.flags).map(flag => [flag, true]));
  const flagVariants = [base.flags,
    { ...base.flags, checkedIn: true },
    { ...base.flags, checkedIn: true, firstNightSlept: true },
    allFlags,
    { ...allFlags, basementTruthSeen: false, choseToStay: false },
    { ...allFlags, basementTruthSeen: false, rescuedFromBasement: false, choseToStay: false }];
  return flagVariants.flatMap(flags => ['night', 'morning'].flatMap(time =>
    ['unresolved', 'eaten', 'pretended', 'declined'].flatMap(breakfast =>
      [[], ['ring', 'silverKey', 'bronzeKey'], ['roomKey', 'oldLedger', 'adultPhoto']].flatMap(inventory =>
        [0, 5, 13].flatMap(forestSteps => [0, 5].map(fusion =>
          ({ ...base, flags, time, breakfast, inventory, forestSteps, fusion, day: 3, ringDroppedOnDay: 1 })))))));
}

test('所有节点在多种规则状态下可用选择恰好分组一次，且已有内容均显式配置', () => {
  for (const profile of states()) {
    for (const scene of Object.keys(openingScenes)) {
      const state = { ...profile, scene };
      const story = getScene(state);
      const frame = presentationForScene(state, story, artForScene(state));
      const choices = frame.groups.flatMap(group => group.choices);
      assert.equal(choices.length, story.choices.length, `${scene} 数量不同`);
      assert.equal(new Set(choices).size, choices.length, `${scene} 重复分组`);
      assert.deepEqual(new Set(choices), new Set(story.choices), `${scene} 选择遗漏或泄漏`);
      assert.ok(!frame.groups.some(group => group.id.startsWith('context-')), `${scene} 缺少显式映射`);
      assert.equal(new Set(frame.groups.map(group => group.id)).size, frame.groups.length);
      assert.ok(frame.space.length > 0);
      assert.ok(['environment', 'detail', 'dialogue', 'decision', 'ending'].includes(frame.mode));
      for (const group of frame.groups) {
        assert.ok(group.label.length > 0 && group.choices.length > 0);
        if (group.anchor) for (const value of Object.values(group.anchor)) assert.ok(value >= 0 && value <= 100);
      }
    }
  }
});

test('真实门前到大厅调查及返回同属大厅空间，办理与画像入口对准不同对象', () => {
  const entrance = follow(createGame(), 'approach');
  assert.deepEqual(actionGroup(entrance, 'enter').anchor, { x: 48, y: 57 });
  // 门前庭院中景里水井就画在右前方东木廊前，直接点它。
  assert.deepEqual(actionGroup(entrance, 'well').anchor, { x: 83, y: 62 });
  const reception = follow(entrance, 'enter');
  assert.equal(actionGroup(reception, 'start-check-in').kind, 'person');
  assert.equal(actionGroup(reception, 'look-hall-portrait').id, 'hall-portrait');
  assert.equal(actionGroup(reception, 'look-registry').id, 'registry');
  for (const id of ['look-hall-portrait', 'look-registry']) {
    const detail = follow(reception, id);
    assert.equal(present(detail).mode, 'detail');
    assert.equal(present(detail).space, present(reception).space);
    assert.equal(actionGroup(detail, 'back-reception').kind, 'exit');
    const returned = follow(detail, 'back-reception');
    assert.equal(returned.scene, 'reception');
    assert.equal(present(returned).mode, 'environment');
    assert.ok(actionGroup(returned, id));
  }
});

test('同图动作和角色在场变化随真实可用选择更新，不显示未获得线索的追问', () => {
  let state = follow(createGame(), 'approach', 'enter', 'start-check-in', 'finish-check-in', 'go-room', 'back-room', 'lie-down', 'sleep', 'leave-room', 'go-reception');
  assert.equal(actionGroup(state, 'start-check-in'), undefined);
  assert.equal(actionGroup(state, 'confront-basement'), undefined);
  assert.ok(actionGroup(state, 'breakfast-offer'));
  state = follow(state, 'breakfast-offer', 'decline-breakfast', 'back-reception');
  assert.equal(actionGroup(state, 'breakfast-offer'), undefined);
  assert.ok(actionGroup(state, 'inspect-cabinet'));
  const truth = { ...state, scene: 'truthHub', flags: { ...state.flags, emilyAdmittedHouse: true } };
  for (const id of ['ask-edward', 'ask-kitchen', 'ask-banquet', 'ask-inn', 'ask-leave']) assert.equal(actionGroup(truth, id), undefined, id);
  const informed = { ...truth, breakfast: 'eaten', flags: { ...truth.flags, weddingStoryHeard: true, nightKitchenSeen: true, banquetTableSeen: true, innNatureHeard: true } };
  for (const id of ['ask-edward', 'ask-kitchen', 'ask-banquet', 'ask-inn', 'ask-leave']) assert.ok(actionGroup(informed, id), id);
  assert.equal(present(informed).space, present(state).space);
  assert.equal(present(informed).mode, 'dialogue');
  assert.ok(present(informed).groups.every(group => !group.label.includes('艾米莉') && !group.label.includes('爱德华')));
});

test('共享choice id按节点表达返回语义，特写动作不误称空间移动', () => {
  const base = createGame();
  assert.equal(actionGroup({ ...base, scene: 'registry' }, 'start-check-in').kind, 'object');
  assert.equal(actionGroup({ ...base, scene: 'reception' }, 'start-check-in').kind, 'person');
  const handover = follow(base, 'approach', 'enter', 'start-check-in', 'finish-check-in');
  const upstairs = actionGroup(handover, 'go-room');
  assert.equal(upstairs.id, 'stairs');
  assert.equal(upstairs.label, '楼梯 · 二楼走廊');
  assert.equal(choose(handover, 'go-room').scene, 'hallway');
  // 每个客房只有一个房门动作，选中它就到走廊。
  for (const scene of ['guestRoom', 'nightNoise', 'morningRoom', 'recoveryRoom', 'lingeringNight']) {
    const state = { ...base, scene };
    const door = present(state).groups.filter(group => group.id === 'room-door');
    assert.equal(door.length, 1, `${scene} 房门热点`);
    assert.equal(door[0].kind, 'exit');
    assert.equal(door[0].choices.length, 1, `${scene} 房门只有一个动作`);
    assert.equal(choose(state, door[0].choices[0].id).scene, 'hallway', `${scene} 出门到走廊`);
  }
  // 走廊的楼梯热点按昼夜承接“循声下楼”和“下楼回前台”，两者都通向楼下。
  const nightHall = { ...base, scene: 'hallway', time: 'night' };
  assert.equal(actionGroup(nightHall, 'follow-night-sound').id, 'stairs');
  assert.equal(actionGroup(nightHall, 'go-reception'), undefined);
  const morningHall = { ...base, scene: 'hallway', time: 'morning' };
  assert.equal(actionGroup(morningHall, 'go-reception').id, 'stairs');
  assert.equal(actionGroup(morningHall, 'follow-night-sound'), undefined);
  assert.equal(actionGroup({ ...base, scene: 'hallPortrait' }, 'back-reception').id, 'reception-return');
  assert.equal(present({ ...base, scene: 'neighborWater' }).mode, 'detail');
  assert.equal(present({ ...base, scene: 'wallVoice' }).mode, 'dialogue');
});

test('衣柜暗镜解开前后与旧状态缺省字段不漏行动，也不提前显示取钥匙', () => {
  const base = { ...createGame(), scene: 'wardrobe' };
  assert.ok(actionGroup(base, 'inspect-ropes'));
  assert.equal(actionGroup(base, 'untangle-wardrobe'), undefined);
  const solved = { ...base, wardrobeDials: [...TARGET_WARDROBE_DIALS] };
  assert.equal(actionGroup(solved, 'inspect-ropes'), undefined);
  assert.equal(actionGroup(solved, 'untangle-wardrobe').id, 'wardrobe');
  const legacySolved = { ...base, cordOrder: [...solvedCordOrder] };
  delete legacySolved.wardrobeDials;
  assert.equal(actionGroup(legacySolved, 'untangle-wardrobe').id, 'wardrobe');
  const taken = { ...solved, inventory: ['bronzeKey'] };
  assert.deepEqual(present(taken).groups.flatMap(group => group.choices.map(choice => choice.id)), ['open-mirror-stage', 'back-neighbor']);
  const legacy = createGame();
  delete legacy.cordOrder;
  delete legacy.wardrobeDials;
  for (const flag of ['neighborWaterSeen', 'neighborWaterDrank', 'nightKitchenSeen', 'nightKitchenSpoken', 'banquetTableSeen', 'banquetEchoHeard', 'basementVoiceHeard']) delete legacy.flags[flag];
  for (const scene of Object.keys(openingScenes)) {
    const state = { ...legacy, scene };
    assert.deepEqual(new Set(present(state).groups.flatMap(group => group.choices.map(choice => choice.id))), new Set(getScene(state).choices.map(choice => choice.id)), scene);
  }
});

test('门前清晨与衰老都用近景锚点，空柜台不放人物热点', () => {
  const base = createGame();
  for (const variant of [
    { time: 'night' }, { time: 'morning' },
    { time: 'night', forestSteps: 8 }, { time: 'morning', forestSteps: 8 },
  ]) {
    const state = { ...base, scene: 'entrance', ...variant };
    // 统一 3D 庭院机位：拱门居中偏左，石井位于右中景东木廊前，四变体同构锁死。
    assert.deepEqual(actionGroup(state, 'enter').anchor, { x: 48, y: 57 }, JSON.stringify(variant));
    assert.deepEqual(actionGroup(state, 'well').anchor, { x: 83, y: 62 }, JSON.stringify(variant));
    assert.equal(actionGroup(state, 'well').edge, undefined);
  }
  const empty = { ...base, scene: 'reception', fusion: 5, flags: { ...base.flags, checkedIn: true, firstNightSlept: true, choseToStay: true, basementTruthSeen: true } };
  assert.equal(actionGroup(empty, 'confront-basement').anchor, undefined);
  assert.equal(actionGroup(empty, 'confront-basement').label, '柜台前交谈');
});

test('呈现为纯读取：冻结输入、不执行规则回调、返回对象与配置互不污染', () => {
  const state = createGame();
  state.scene = 'reception';
  const fail = () => { throw new Error('呈现不能执行规则'); };
  const choice = Object.freeze({ id: 'look-registry', text: '测试登记簿', next: fail, apply: fail, available: fail });
  const scene = Object.freeze({ location: '前台', title: '测试', paragraphs: Object.freeze([]), choices: Object.freeze([choice]) });
  Object.freeze(state.flags); Object.freeze(state.inventory); Object.freeze(state);
  const art = Object.freeze(artForScene(state));
  const before = JSON.stringify(state);
  const frame = presentationForScene(state, scene, art);
  assert.strictEqual(frame.groups[0].choices[0], choice);
  frame.groups[0].anchor.x = 1;
  frame.groups[0].area.w = 1;
  frame.groups[0].choices.splice(0, 1);
  assert.equal(presentationForScene(state, scene, art).groups[0].anchor.x, 23);
  assert.equal(presentationForScene(state, scene, art).groups[0].area.w, 15);
  assert.equal(scene.choices.length, 1);
  assert.equal(JSON.stringify(state), before);
});

test('未来新增未配置选择仍以作者原文独立可达，不能静默消失', () => {
  const state = createGame();
  const scene = getScene(state);
  const added = { id: 'future-action', text: '望向新的岔路', next: 'forest' };
  const result = presentationForScene(state, { ...scene, choices: [...scene.choices, added] }, artForScene(state));
  const fallback = result.groups.find(group => group.choices.includes(added));
  assert.equal(fallback.label, added.text);
  assert.equal(fallback.kind, 'decision');
  assert.equal(fallback.anchor, undefined);
});

test('全部环境探索使用各自物件或出口，特写与结局模式不生成不存在的通行', () => {
  const base = createGame();
  for (const scene of ['forest', 'entrance', 'forestRoad', 'ruins', 'reception', 'guestRoom', 'hallway', 'neighborRoom', 'groundHall', 'nightKitchen', 'banquetHall', 'basementStairs', 'basementShore', 'floodedPassage', 'fleshCorridor']) {
    const state = { ...base, scene, forestSteps: 3, flags: { ...base.flags, checkedIn: true, firstNightSlept: true } };
    assert.ok(present(state).groups.some(group => group.anchor), `${scene} 缺少图内入口`);
    assert.ok(present(state).groups.every(group => group.edge === undefined), `${scene} 环境探索不应残留画外边缘按钮`);
  }
  // 林间道路由左下弯向右上：回旅馆近处与前往遗迹均为画中可点道路，不再退成画外边缘按钮。
  const road = { ...base, scene: 'forestRoad', forestSteps: 5 };
  const roadBack = actionGroup(road, 'road-to-inn');
  const roadAhead = actionGroup(road, 'road-to-ruins');
  assert.equal(roadBack.kind, 'exit');
  assert.equal(roadBack.edge, undefined);
  assert.ok(roadBack.anchor, '沿路回旅馆近处应在画中');
  assert.equal(roadAhead.kind, 'exit');
  assert.ok(roadAhead.anchor, '前往遗迹应在画中');
  // 村庄遗迹将先前合并于墙根的搜寻拆分成独立热区，背风石墙角、门牌与回旅馆旧路均可直接点击画面区域。
  const ruinsNight = { ...base, scene: 'ruins', time: 'night', forestSteps: 3 };
  const nightSearch = actionGroup(ruinsNight, 'search');
  const nightRest = actionGroup(ruinsNight, 'rest');
  assert.notEqual(nightSearch.id, nightRest.id);
  assert.notDeepEqual(nightSearch.anchor, nightRest.anchor);
  assert.ok(actionGroup(ruinsNight, 'wait-morning').anchor);
  assert.ok(actionGroup(ruinsNight, 'approach').anchor);
  assert.equal(actionGroup(ruinsNight, 'approach').edge, undefined);
  const ruinsMorning = { ...base, scene: 'ruins', time: 'morning', forestSteps: 3 };
  const morningAnchors = ['house', 'doorplates', 'search-ring', 'approach'].map(id => JSON.stringify(actionGroup(ruinsMorning, id).anchor));
  assert.equal(new Set(morningAnchors).size, 4, '遗迹各区域热点坐标互不重合');
  for (const scene of ['escape', 'drownedEnding', 'checkoutEnding', 'innkeeperEnding']) {
    assert.equal(present({ ...base, scene }).mode, 'ending');
    assert.deepEqual(present({ ...base, scene }).groups, []);
  }
});


test('镜中大厅连通二楼、婚宴内厅和正门，宴会厅只通回大厅', () => {
  const lobby = { ...createGame(), scene: 'mirrorLobby' };
  for (const [choiceId, destination] of [
    ['return-mirror-hallway', 'mirrorHallway'],
    ['to-mirror-banquet', 'mirrorBanquet'],
    ['inspect-lobby-door', 'mirrorLobbyDoor'],
  ]) assert.equal(follow(lobby, choiceId).scene, destination);
  const banquet = follow(lobby, 'to-mirror-banquet');
  assert.deepEqual(present(banquet).groups.flatMap(group => group.choices.map(choice => choice.id)), ['talk-mond', 'return-mirror-lobby']);
  assert.equal(follow(banquet, 'return-mirror-lobby').scene, 'mirrorLobby');
  const door = follow(lobby, 'inspect-lobby-door');
  assert.equal(actionGroup(door, 'wedge-and-escape'), undefined);
  assert.equal(follow(door, 'back-mirror-lobby').scene, 'mirrorLobby');
});

test('所有画外返回出口统一位于左下角，且镜中邻房通过画中古铜银镜返回现实', () => {
  const base = createGame();
  const mirrorRoom = present({ ...base, scene: 'mirrorNeighbor' });
  const portal = mirrorRoom.groups.find(group => group.choices.some(c => c.id === 'leave-mirror'));
  assert.ok(portal?.anchor, '镜中邻房应通过画中古铜银镜直接返回，而非画外箭头');
  assert.equal(portal.edge, undefined);
  for (const scene of Object.keys(openingScenes)) {
    const view = present({ ...base, scene });
    for (const group of view.groups) {
      if (group.kind === 'exit' && !group.anchor && group.id !== 'follow-wall') {
        assert.equal(group.edge ?? 'left', 'left', `${scene}.${group.id} 返回按钮应固定在左侧`);
      }
    }
  }
});

test('积水通道与圆形孔洞均为画中直接点击的独立场景，跳入洞口不再藏于对话选项中', () => {
  const passage = { ...createGame(), scene: 'floodedPassage' };
  const holeEntry = actionGroup(passage, 'look-hole');
  assert.ok(holeEntry?.anchor, '积水通道中的水下圆形孔洞应为画中可点击热区');
  const drain = follow(passage, 'look-hole');
  assert.equal(drain.scene, 'drainHole');
  assert.equal(present(drain).space, 'basement-drain-hole');
  assert.equal(present(drain).mode, 'environment');
  const jumpGroup = actionGroup(drain, 'jump');
  assert.ok(jumpGroup?.anchor, '圆形孔洞独立场景中跳入洞口应直接绑定画中漩涡石洞热区');
});

test('前台空柜台时不再在大厅剧透抽屉和锁柜，统一收敛为“站到柜台后看看”入口', () => {
  const afterBreakfast = follow(
    createGame(),
    'approach', 'enter', 'start-check-in', 'finish-check-in', 'go-room', 'back-room', 'lie-down', 'sleep',
    'leave-room', 'go-reception', 'breakfast-offer', 'decline-breakfast', 'back-reception',
  );
  const frame = present(afterBreakfast);
  assert.equal(frame.groups.some(group => group.id === 'desk-drawer' || group.id === 'desk-cabinet'), false, '大厅中不得直接露出抽屉/锁柜热区');
  const counter = frame.groups.find(group => group.id === 'reception-counter');
  assert.ok(counter, '空柜台应提供统一的“站到柜台后看看”热区');
  assert.equal(counter.label, '站到柜台后看看');
  const ids = counter.choices.map(choice => choice.id);
  assert.ok(ids.includes('look-registry') && ids.includes('search-desk') && ids.includes('inspect-cabinet'));
});

test('多物件细节场景支持直切相邻线索或直接离场，无需反复先退出房间', () => {
  const base = createGame();
  const morning = { ...base, time: 'morning', flags: { ...base.flags, checkedIn: true, firstNightSlept: true } };
  // 宴会厅：看完长桌拖痕后可直接倾听回声，听完回声可直接切回长桌或去厨房侧门
  const table = follow({ ...morning, scene: 'banquetHall' }, 'inspect-banquet-table');
  assert.equal(table.scene, 'banquetTable');
  assert.ok(actionGroup(table, 'listen-banquet'));
  const echo = follow(table, 'listen-banquet');
  assert.equal(echo.scene, 'banquetEcho');
  assert.ok(actionGroup(echo, 'inspect-banquet-table')?.anchor);
  assert.ok(actionGroup(echo, 'through-kitchen-side')?.anchor);

  // 地下室血肉长廊：石柱、龙头、墙声回复间可直接互切，且不在特写画上误放房间热区
  const pillar = follow({ ...morning, scene: 'fleshCorridor' }, 'inspect-pillar');
  assert.equal(pillar.scene, 'brokenPillar');
  assert.equal(actionGroup(pillar, 'inspect-tap')?.anchor, undefined);
  const tap = follow(pillar, 'inspect-tap');
  assert.equal(tap.scene, 'wallTap');
  const voice = follow(tap, 'listen-wall');
  assert.equal(voice.scene, 'wallVoice');
  const reply = follow(voice, 'answer-wall-voice');
  assert.equal(reply.scene, 'wallVoiceReply');
  assert.ok(actionGroup(reply, 'inspect-pillar'));
  assert.ok(actionGroup(reply, 'inspect-tap'));

  // 镜中 201 账条与 202 取楔后可直接退出回长廊
  const samTally = { ...morning, scene: 'mirrorSamTally', inventory: ['samTally'] };
  assert.equal(follow(samTally, 'return-mirror-hallway').scene, 'mirrorHallway');
  const lloydBoxWithWedge = { ...morning, scene: 'mirrorLloydBox', inventory: ['doorWedge'] };
  assert.equal(follow(lloydBoxWithWedge, 'return-mirror-hallway').scene, 'mirrorHallway');
});
