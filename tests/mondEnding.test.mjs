import test from "node:test";
import assert from "node:assert/strict";
import { createGame } from "../src/game/state.ts";
import { choose, getScene } from "../src/game/engine.ts";
import { artForScene } from "../src/ui/sceneArt.ts";
import { presentationForScene } from "../src/ui/scenePresentation.ts";
import { parseRecords } from "../src/game/records.ts";

function readyForMondState() {
  const s = createGame();
  s.day = 2;
  s.time = "morning";
  s.scene = "mirrorBanquet";
  s.inventory = ["roomKey", "bronzeKey", "doorWedge", "samTally"];
  s.flags.checkedIn = true;
  s.flags.firstNightSlept = true;
  s.flags.enteredInn = true;
  s.flags.doorplatesSeen = true;
  s.flags.mirrorEntered = true;
  s.flags.edwardMirrorMet = true;
  s.flags.edwardPlanHeard = true;
  s.flags.edwardReasonHeard = true;
  s.flags.samTallyRead = true;
  s.flags.mirrorBanquetSeen = true;
  return s;
}

test("证据未齐时可与蒙德闲谈得知乡邻身世，但不能直接触发 204 合议", () => {
  const s = readyForMondState();
  s.flags.doorplatesSeen = false;
  let cur = choose(s, "talk-mond");
  assert.equal(cur.scene, "mirrorMondTalk");
  assert.equal(cur.flags.mondSpoken, true);
  const scene = getScene(cur);
  assert.equal(scene.choices.some(c => c.id === "convince-mond"), false);
  assert.equal(scene.choices.some(c => c.id === "back-mirror-banquet"), true);
});

test("备齐门牌、山姆账条与爱德华铁门楔后，可走通蒙德全线抵达第六结局「结局 · 两行退房」", () => {
  let cur = readyForMondState();

  // 1. 婚宴厅点击蒙德（验证画中可点热区）
  const banquetArt = artForScene(cur);
  const banquetPres = presentationForScene(cur, getScene(cur), banquetArt);
  assert.equal(banquetPres.groups.some(g => g.id === "mirror-mond" && g.anchor), true);

  cur = choose(cur, "talk-mond");
  assert.equal(cur.scene, "mirrorMondTalk");
  assert.equal(getScene(cur).choices.some(c => c.id === "convince-mond"), true);

  // 2. 204 三人合议 -> 大厅正门突围与蒙德滞留合门
  cur = choose(cur, "convince-mond");
  assert.equal(cur.scene, "mirrorCouncil");
  assert.equal(cur.flags.mondConvinced, true);

  cur = choose(cur, "launch-exodus");
  assert.equal(cur.scene, "mirrorExodus");
  assert.equal(cur.flags.mondExodusDone, true);
  assert.equal(cur.inventory.includes("doorWedge"), false);

  // 3. 穿过铜镜回归现实 -> 前台彻底空荡无人（艾米莉与旧村已回家）
  cur = choose(cur, "return-mirror-after-exodus");
  assert.equal(cur.scene, "neighborRoom");
  cur = choose(cur, "back-hallway");
  cur = choose(cur, "go-reception");
  assert.equal(cur.scene, "reception");
  const receptionArt = artForScene(cur);
  assert.equal(receptionArt.src, "/scenes/reception-morning.webp");

  // 4. 翻开登记簿仅余蒙德与自己两行 -> 签字进入第六结局
  cur = choose(cur, "look-registry");
  assert.equal(cur.scene, "registry");
  const regScene = getScene(cur);
  assert.equal(regScene.title, "唯余两行");
  assert.equal(regScene.choices.some(c => c.id === "farewell-checkout"), true);

  cur = choose(cur, "farewell-checkout");
  assert.equal(cur.scene, "farewellEnding");
  assert.equal(getScene(cur).ending, "结局 · 两行退房");
  assert.equal(artForScene(cur).src, "/scenes/ending-farewell.webp");
});

test("旧版 v0.3.3 存档缺少蒙德线可选标记时仍可无损读取", () => {
  const legacy = createGame();
  delete legacy.flags.mondSpoken;
  delete legacy.flags.mondConvinced;
  delete legacy.flags.mondExodusDone;
  const raw = JSON.stringify({
    version: 2,
    archives: [],
    saves: [],
    current: {
      id: "legacy-033",
      startedAt: "2026-12-06T00:00:00.000Z",
      updatedAt: "2026-12-06T00:00:00.000Z",
      state: legacy,
      entries: [{ key: "departure", day: 1, time: "night", title: "雪夜出发", text: "出发。" }],
      checkpoints: [],
    },
  });
  const parsed = parseRecords(raw);
  assert.ok(parsed);
  assert.equal(parsed.current?.state.scene, "arrival");
});
