import test from "node:test";
import assert from "node:assert/strict";
import { createGame } from "../src/game/state.ts";
import { buildCheckpointGraph } from "../src/ui/checkpointTree.ts";

function makeCheckpoint(key, title, day = 1) {
  const state = createGame();
  state.day = day;
  return { key, title, state, entries: [] };
}

test("单节点旅程生成 雪夜启程 → 关键岔路 → 此刻 的主线 Git 分支树", () => {
  const graph = buildCheckpointGraph(
    [makeCheckpoint("before-enter", "推开旅馆大门之前", 1)],
    "reception",
    "旅馆前台",
    1,
  );
  assert.equal(graph.lanes.length, 1);
  assert.equal(graph.lanes[0].id, "main");
  assert.deepEqual(graph.nodes.map(n => n.id), ["root", "cp:before-enter", "head"]);
  assert.equal(graph.edges.length, 2);
  assert.equal(graph.nodes[1].hasForkStub, true);
});

test("多分支旅程自动分轨：镜中支线与留宿支线各自独立成行且贝塞尔父节点准确", () => {
  const graph = buildCheckpointGraph(
    [
      makeCheckpoint("before-enter", "推开旅馆大门之前", 1),
      makeCheckpoint("before-breakfast", "回应早餐邀请之前", 2),
      makeCheckpoint("before-mirror", "踏入镜中世界之前", 2),
      makeCheckpoint("before-stay", "决定再住一晚之前", 2),
    ],
    "mirrorLloydRoom",
    "镜中 · 202 劳埃德的房间",
    2,
  );
  assert.deepEqual(graph.lanes.map(l => l.id), ["main", "mirror", "stay"]);
  const mirrorEdge = graph.edges.find(e => e.toId === "cp:before-mirror");
  assert.equal(mirrorEdge?.fromId, "cp:before-breakfast");
  const headEdge = graph.edges.find(e => e.toId === "head");
  assert.equal(headEdge?.fromId, "cp:before-mirror");
  assert.equal(headEdge?.lane, "mirror");
});
