import type { JourneyCheckpoint } from "../game/records.ts";
import type { SceneId } from "../game/types.ts";

export type BranchLaneId = "main" | "mirror" | "stay" | "farewell";

export interface TreeNode {
  readonly id: string;
  readonly kind: "root" | "checkpoint" | "head";
  readonly lane: BranchLaneId;
  readonly row: number;
  readonly col: number;
  readonly label: string;
  readonly meta: string;
  readonly checkpointKey?: string;
  readonly hasForkStub?: boolean;
}

export interface TreeEdge {
  readonly fromId: string;
  readonly toId: string;
  readonly lane: BranchLaneId;
}

export interface CheckpointGraph {
  readonly lanes: readonly { id: BranchLaneId; row: number; label: string }[];
  readonly nodes: readonly TreeNode[];
  readonly edges: readonly TreeEdge[];
  readonly cols: number;
  readonly rows: number;
}

const MIRROR_SCENES = new Set<SceneId>([
  "mirrorNeighbor", "mirrorHallway", "mirrorSamRoom", "mirrorSamTally",
  "mirrorLloydRoom", "mirrorLloydMap", "mirrorLloydBox",
  "mirrorEdwardRoom", "mirrorEdwardTalk", "mirrorEdwardWhy",
  "mirrorLobby", "mirrorLobbyDoor", "mirrorBanquet",
  "mirrorMondTalk", "mirrorCouncil", "mirrorExodus", "mirrorEscapeEnding",
]);

const STAY_SCENES = new Set<SceneId>(["lingeringNight", "newGuest", "innkeeperEnding"]);

const LANE_LABEL: Record<BranchLaneId, string> = {
  main: "现实主线",
  mirror: "镜中支线",
  stay: "留宿支线",
  farewell: "归途支线",
};

const SHORT_TITLES: Record<string, string> = {
  "before-enter": "推开旅馆大门",
  "before-breakfast": "回应早餐邀请",
  "before-jump": "跳入地下水洞",
  "before-stay": "决定再住一晚",
  "before-checkout": "填写退房日期",
  "before-desk": "坐到前台之后",
  "before-mirror": "踏入镜中世界",
  "before-mirror-escape": "楔住大厅正门",
  "before-mond-exodus": "与蒙德共赴正门",
  "before-farewell": "替蒙德写下退房",
};

function laneForCheckpoint(key: string): BranchLaneId {
  if (key === "before-mirror" || key === "before-mirror-escape" || key === "before-mond-exodus") return "mirror";
  if (key === "before-stay" || key === "before-desk") return "stay";
  if (key === "before-farewell") return "farewell";
  return "main";
}

function laneForScene(scene: SceneId): BranchLaneId {
  if (scene === "farewellEnding") return "farewell";
  if (MIRROR_SCENES.has(scene)) return "mirror";
  if (STAY_SCENES.has(scene)) return "stay";
  return "main";
}

/** Pure: builds a clean Git-tree branching layout from the current journey's checkpoints and HEAD. */
export function buildCheckpointGraph(
  checkpoints: readonly JourneyCheckpoint[],
  currentScene: SceneId,
  currentTitle: string,
  currentDay: number,
): CheckpointGraph {
  const headLane = laneForScene(currentScene);
  const usedLaneOrder: BranchLaneId[] = ["main"];
  const registerLane = (lane: BranchLaneId): void => {
    if (!usedLaneOrder.includes(lane)) usedLaneOrder.push(lane);
  };
  for (const cp of checkpoints) registerLane(laneForCheckpoint(cp.key));
  registerLane(headLane);

  const rowOf = (lane: BranchLaneId): number => usedLaneOrder.indexOf(lane);
  const lanes = usedLaneOrder.map((id, row) => ({ id, row, label: LANE_LABEL[id] }));

  const nodes: TreeNode[] = [
    {
      id: "root",
      kind: "root",
      lane: "main",
      row: rowOf("main"),
      col: 0,
      label: "雪夜启程",
      meta: "第 1 天",
    },
  ];
  const edges: TreeEdge[] = [];

  const lastNodeOnLane = new Map<BranchLaneId, string>([["main", "root"]]);
  let lastMainNodeId = "root";
  let col = 1;

  for (const cp of checkpoints) {
    const lane = laneForCheckpoint(cp.key);
    const parentId = lastNodeOnLane.get(lane) ?? lastMainNodeId;
    const nodeId = `cp:${cp.key}`;
    nodes.push({
      id: nodeId,
      kind: "checkpoint",
      lane,
      row: rowOf(lane),
      col,
      label: SHORT_TITLES[cp.key] ?? cp.title.replace(/之前$/, ""),
      meta: `第 ${cp.state.day} 天`,
      checkpointKey: cp.key,
      hasForkStub: true,
    });
    edges.push({ fromId: parentId, toId: nodeId, lane });
    lastNodeOnLane.set(lane, nodeId);
    if (lane === "main") lastMainNodeId = nodeId;
    col += 1;
  }

  const headParentId = lastNodeOnLane.get(headLane) ?? lastMainNodeId;
  nodes.push({
    id: "head",
    kind: "head",
    lane: headLane,
    row: rowOf(headLane),
    col,
    label: currentTitle,
    meta: `第 ${currentDay} 天`,
  });
  edges.push({ fromId: headParentId, toId: "head", lane: headLane });

  return { lanes, nodes, edges, cols: col + 1, rows: lanes.length };
}

const SVG_NS = "http://www.w3.org/2000/svg";

function svgEl<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

/** Renders an interactive horizontal Git-tree branch graph for checkpoints & current HEAD. */
export function renderCheckpointTree(
  checkpoints: readonly JourneyCheckpoint[],
  currentScene: SceneId,
  currentTitle: string,
  currentDay: number,
  onRewind: (key: string) => void,
): HTMLElement {
  const graph = buildCheckpointGraph(checkpoints, currentScene, currentTitle, currentDay);
  const colStep = 178;
  const rowStep = 66;
  const padLeft = 104;
  const padRight = 106;
  const padTop = 34;
  const padBottom = 34;

  const width = Math.max(540, padLeft + (graph.cols - 1) * colStep + padRight);
  const height = padTop + (graph.rows - 1) * rowStep + padBottom;
  const nodeX = (col: number): number => padLeft + col * colStep;
  const nodeY = (row: number): number => padTop + row * rowStep;

  const wrap = document.createElement("div");
  wrap.className = "git-tree-scroll";

  const canvas = document.createElement("div");
  canvas.className = "git-tree-canvas";
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;

  const svg = svgEl("svg", {
    class: "git-tree-svg",
    viewBox: `0 0 ${width} ${height}`,
    width,
    height,
    "aria-hidden": "true",
  });

  // Subtle dashed lane guide & branch tag on the left margin
  for (const lane of graph.lanes) {
    const y = nodeY(lane.row);
    svg.append(svgEl("line", {
      class: `git-lane-guide git-lane--${lane.id}`,
      x1: 72,
      y1: y,
      x2: width - 22,
      y2: y,
    }));
    const tag = document.createElement("span");
    tag.className = `git-lane-tag git-lane--${lane.id}`;
    tag.style.top = `${y}px`;
    tag.textContent = lane.label;
    canvas.append(tag);
  }

  const byId = new Map(graph.nodes.map(n => [n.id, n]));

  // Draw smooth Git-graph cubic Bezier rails
  for (const edge of graph.edges) {
    const a = byId.get(edge.fromId);
    const b = byId.get(edge.toId);
    if (!a || !b) continue;
    const x1 = nodeX(a.col);
    const y1 = nodeY(a.row);
    const x2 = nodeX(b.col);
    const y2 = nodeY(b.row);
    const d = y1 === y2
      ? `M ${x1} ${y1} L ${x2} ${y2}`
      : `M ${x1} ${y1} C ${x1 + (x2 - x1) * 0.48} ${y1}, ${x1 + (x2 - x1) * 0.52} ${y2}, ${x2} ${y2}`;
    svg.append(svgEl("path", { class: `git-edge git-lane--${edge.lane}`, d }));
  }

  // Draw subtle dotted "rewindable fork" stub at each checkpoint commit (clear of bottom meta text)
  for (const node of graph.nodes) {
    if (!node.hasForkStub) continue;
    const x = nodeX(node.col);
    const y = nodeY(node.row);
    const dir = node.row === 0 ? 1 : -1;
    const d = `M ${x + 8} ${y + dir * 2} C ${x + 28} ${y + dir * 2}, ${x + 38} ${y + dir * 16}, ${x + 64} ${y + dir * 16}`;
    svg.append(svgEl("path", { class: "git-fork-stub", d }));
  }

  canvas.append(svg);

  // Interactive commit nodes & labels
  for (const node of graph.nodes) {
    const x = nodeX(node.col);
    const y = nodeY(node.row);
    if (node.kind === "checkpoint" && node.checkpointKey) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `git-node git-node--checkpoint git-lane--${node.lane}`;
      btn.style.left = `${x}px`;
      btn.style.top = `${y}px`;
      btn.setAttribute("aria-label", `回溯至「${node.label}」（${node.meta}）`);
      btn.innerHTML = `
        <span class="git-dot" aria-hidden="true"></span>
        <span class="git-node-label">${node.label}</span>
        <span class="git-node-meta">${node.meta} · ↺ 回溯</span>`;
      const key = node.checkpointKey;
      btn.addEventListener("click", () => onRewind(key));
      canvas.append(btn);
    } else {
      const item = document.createElement("div");
      item.className = `git-node git-node--${node.kind} git-lane--${node.lane}`;
      item.style.left = `${x}px`;
      item.style.top = `${y}px`;
      item.innerHTML = node.kind === "head"
        ? `<span class="git-dot" aria-hidden="true"></span>
           <span class="git-node-label"><em class="git-head-ref">此刻</em>${node.label}</span>
           <span class="git-node-meta">${node.meta}</span>`
        : `<span class="git-dot" aria-hidden="true"></span>
           <span class="git-node-label">${node.label}</span>
           <span class="git-node-meta">${node.meta}</span>`;
      canvas.append(item);
    }
  }

  wrap.append(canvas);
  return wrap;
}
