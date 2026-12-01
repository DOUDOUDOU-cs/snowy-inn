import type { WellInteraction, WellPuzzleView } from "../game/wellPuzzle.ts";
import "./wellPuzzle.css";

interface WellResult {
  view: WellPuzzleView;
  feedback: string;
  warning?: string;
}

export interface WellStageHandle {
  destroy: () => void;
}

interface DropParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  alpha: number;
}

interface RippleRing {
  x: number;
  y: number;
  r: number;
  maxR: number;
  alpha: number;
}

interface VerletNode {
  x: number;
  y: number;
  ox: number;
  oy: number;
}

const W = 1536;
const H = 1024;
const GROOVE_X = 465; // Carved recessed groove on original tilted wooden roller
const LOOSE_X = 540; // Stage 0 slipping position on smooth barrel right of groove
const DROP_X = 534; // 34.77% dead center of dark well water in original scene
const TAIL_X = 598; // Loose pull-tail hang zone right of bucket line
const AXLE_X = 112; // Outer left face of left timber post aligned along roller axis (7.29%)
const AXLE_Y = 266; // 25.98%
const WELL_WATER_Y = 0.72 * H;
const ROPE_TILE_PERIOD = 64;

function rollerCenterY(x: number): number {
  return 307 + (x - 290) * 0.2314;
}

function rollerRadius(x: number): number {
  return 54 - (x - 290) * (14 / 350);
}

// Orthonormal 3D basis extending leftward along original well-morning.webp +13.03deg axle
const U_AXIS = { x: -0.94, y: -0.225, z: 0.25 };
const U_UP = { x: -0.225, y: 0.974, z: 0 };
const U_FWD = { x: 0.24, y: 0.056, z: 0.969 };

const OBSERVATIONS = [
  "湿麻绳正搭在平滑的横木滚筒右半段打滑。顺着木轴向左拨进中间刻出的凹槽里。",
  "井绳已经卡进木轴凹槽，可右下方垂下的绳头仍在滑动。拽紧并握稳那截松绳头。",
  "绳身已绷紧在轮轴凹槽里，握住左侧锻铁手摇把顺着滚木轮轴圆周摇转，横木滚筒会跟着卷起井绳。",
  "水桶还在井下。继续摇转左侧铁摇把，把湿橡木桶拉到青石井沿下。",
  "湿橡木桶已经升到井沿下。低头看看桶内，取走里面躺着的物件。",
  "银白色钥匙已收进随身物品，可以收起井边操作继续探索。",
];

const BUCKET_Y_STAGE: readonly number[] = [95, 95, 93, 76.5, 65.5, 57.5];

function positiveMod(value: number, period: number): number {
  const m = value % period;
  return m < 0 ? m + period : m;
}

function wrapDeltaDeg(delta: number): number {
  let d = delta;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return d;
}

function makeChain(count: number, x0: number, y0: number, x1: number, y1: number): VerletNode[] {
  return Array.from({ length: count }, (_, i) => {
    const t = i / Math.max(1, count - 1);
    const x = x0 + (x1 - x0) * t;
    const y = y0 + (y1 - y0) * t;
    return { x, y, ox: x, oy: y };
  });
}

function solveVerletChain(
  nodes: VerletNode[],
  segLen: number,
  pinStart: { x: number; y: number },
  pinEnd: { x: number; y: number } | null,
  grab: { index: number; x: number; y: number } | null,
  gravity: number,
  windX: number,
  dt: number,
): void {
  const dt2 = dt * dt;
  const damping = 0.94;
  for (let i = 1; i < nodes.length; i += 1) {
    const n = nodes[i]!;
    if (pinEnd && i === nodes.length - 1) continue;
    const vx = (n.x - n.ox) * damping;
    const vy = (n.y - n.oy) * damping;
    n.ox = n.x;
    n.oy = n.y;
    n.x += vx + windX * dt2;
    n.y += vy + gravity * dt2;
  }

  for (let iter = 0; iter < 8; iter += 1) {
    nodes[0]!.x = pinStart.x;
    nodes[0]!.y = pinStart.y;
    if (pinEnd) {
      const last = nodes[nodes.length - 1]!;
      last.x = pinEnd.x;
      last.y = pinEnd.y;
    }
    if (grab && grab.index > 0 && grab.index < nodes.length) {
      nodes[grab.index]!.x = grab.x;
      nodes[grab.index]!.y = grab.y;
    }
    for (let i = 0; i < nodes.length - 1; i += 1) {
      const a = nodes[i]!;
      const b = nodes[i + 1]!;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 0.001;
      const diff = (dist - segLen) / dist;
      const aFixed = i === 0 || (grab !== null && grab.index === i);
      const bFixed = (pinEnd !== null && i + 1 === nodes.length - 1) || (grab !== null && grab.index === i + 1);
      if (!aFixed && !bFixed) {
        a.x += dx * diff * 0.5;
        a.y += dy * diff * 0.5;
        b.x -= dx * diff * 0.5;
        b.y -= dy * diff * 0.5;
      } else if (!aFixed) {
        a.x += dx * diff;
        a.y += dy * diff;
      } else if (!bFixed) {
        b.x -= dx * diff;
        b.y -= dy * diff;
      }
    }
  }
}

function strokePhotorealRopePath(
  ctx: CanvasRenderingContext2D,
  pts: readonly { x: number; y: number }[],
  ropeImg: HTMLImageElement,
  isMorning: boolean,
  targetThickness: number,
  fiberPhase: number,
  shadowAlpha = 0.34,
): void {
  if (pts.length < 2) return;

  if (shadowAlpha > 0) {
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = `rgba(3, 6, 10, ${shadowAlpha})`;
    ctx.lineWidth = targetThickness + 3.4;
    ctx.beginPath();
    ctx.moveTo(pts[0]!.x + 2, pts[0]!.y + 4);
    for (let i = 1; i < pts.length; i += 1) {
      ctx.lineTo(pts[i]!.x + 2, pts[i]!.y + 4);
    }
    ctx.stroke();
    ctx.restore();
  }

  const ready = ropeImg.complete && ropeImg.naturalWidth >= ROPE_TILE_PERIOD * 2 && ropeImg.naturalHeight > 0;
  if (!ready) {
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = isMorning ? "#8e7350" : "#515a66";
    ctx.lineWidth = targetThickness;
    ctx.beginPath();
    ctx.moveTo(pts[0]!.x, pts[0]!.y);
    for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i]!.x, pts[i]!.y);
    ctx.stroke();
    ctx.restore();
    return;
  }

  const tileH = ropeImg.naturalHeight;
  const drawScale = targetThickness / 13.8;
  const drawH = tileH * drawScale;
  const stepPx = 6.2;
  let arc = 0;

  for (let i = 0; i < pts.length - 1; i += 1) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const segLen = Math.hypot(dx, dy);
    if (segLen < 0.4) continue;
    const angle = Math.atan2(dy, dx);
    const nSteps = Math.max(1, Math.ceil(segLen / stepPx));
    const ds = segLen / nSteps;

    for (let k = 0; k < nSteps; k += 1) {
      const tMid = (k + 0.5) / nSteps;
      const mx = a.x + dx * tMid;
      const my = a.y + dy * tMid;
      const sx = positiveMod(arc + fiberPhase, ROPE_TILE_PERIOD);
      const sw = Math.max(2, ds / drawScale);

      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(angle);
      ctx.drawImage(
        ropeImg,
        sx,
        0,
        sw,
        tileH,
        -ds * 0.56,
        -drawH * 0.5,
        ds * 1.14,
        drawH,
      );
      ctx.restore();
      arc += ds;
    }
  }
}

export function openWellPuzzle(
  shell: HTMLElement,
  frame: HTMLElement,
  initial: WellPuzzleView,
  time: "night" | "morning",
  onInteract: (interaction: WellInteraction) => WellResult | null,
  onClose: () => void,
  initialWarning?: string,
): WellStageHandle {
  shell.dataset.wellStage = "active";
  const previousFocus = document.activeElement;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const isMorning = time === "morning";

  const bgSrc = isMorning ? "/ui/well-stage-morning.webp" : "/ui/well-stage-night.webp";
  const lipSrc = isMorning ? "/ui/well-lip-morning.webp" : "/ui/well-lip-night.webp";
  const ropeSrc = isMorning ? "/ui/well-rope-morning.webp" : "/ui/well-rope-night.webp";
  const bucketSrc = isMorning ? "/ui/well-bucket.webp" : "/ui/well-bucket-night.webp";
  const bucketInsideSrc = isMorning
    ? "/ui/well-bucket-inside-morning.webp"
    : "/ui/well-bucket-inside-night.webp";

  const stage = document.createElement("div");
  stage.className = "well-stage";
  stage.dataset.stage = String(initial.stage);
  stage.dataset.tone = time;
  stage.setAttribute("role", "region");
  stage.setAttribute("aria-labelledby", "well-puzzle-title");
  stage.setAttribute("aria-describedby", "well-whisper-text");
  stage.innerHTML = `
    <img class="well-stage-bg" src="${bgSrc}" alt="旅馆旁的青石井与木架原景近景，深黑井水泛着冷光。" draggable="false" />
    <canvas class="well-water-canvas" width="${W}" height="${H}" aria-hidden="true"></canvas>
    <canvas class="well-rope-back-canvas" width="${W}" height="${H}" aria-hidden="true"></canvas>
    <div class="well-bucket-wrap" aria-hidden="true">
      <img class="well-bucket-img" src="${bucketSrc}" alt="" draggable="false" />
    </div>
    <canvas class="well-wheel-canvas" width="${W}" height="${H}" aria-hidden="true"></canvas>
    <canvas class="well-rope-canvas" width="${W}" height="${H}" aria-hidden="true"></canvas>
    <img class="well-front-lip" src="${lipSrc}" alt="" aria-hidden="true" draggable="false" />

    <button class="well-zone well-zone--groove" type="button" data-part="groove" aria-label="木轴绳槽：将井绳向左拨进凹槽">
      <span class="well-zone-label">木轴绳槽</span>
    </button>
    <button class="well-zone well-zone--rope" type="button" data-part="rope" aria-label="井绳：拉动试探或向左拨进绳槽">
      <span class="well-zone-label">湿滑井绳</span>
    </button>
    <button class="well-zone well-zone--grip" type="button" data-part="grip" aria-label="松出的绳头：拉紧握稳">
      <span class="well-zone-label">握稳绳头</span>
    </button>
    <button class="well-zone well-zone--crank" type="button" data-part="crank" aria-label="左侧锻铁手摇把：顺着滚木轮轴圆周摇动">
      <span class="well-zone-label">转动摇把</span>
    </button>
    <button class="well-zone well-zone--bucket" type="button" data-part="bucket" aria-label="井中木桶：察看或低头查看桶内">
      <span class="well-zone-label">井下木桶</span>
    </button>

    <div class="well-bucket-inspect" aria-hidden="true" hidden>
      <img class="well-bucket-inspect-bg" src="${bucketInsideSrc}" alt="俯看湿润橡木水桶内部与桶底潮湿木板。" draggable="false" />
      <button class="well-bucket-silver-key" type="button" aria-label="桶底银白色钥匙：拾起收好">
        <img src="/ui/desk-key-silver.webp" alt="" draggable="false" />
        <span class="well-zone-label">拾起银白色钥匙</span>
      </button>
      <button class="well-inspect-close" type="button" aria-label="退回井架视图">← 退回井架</button>
    </div>

    <aside class="well-whisper-bar">
      <h2 id="well-puzzle-title" class="visually-hidden" tabindex="-1">井绳与木辘轳</h2>
      <p class="well-whisper-stage"></p>
      <p class="well-whisper-text" id="well-whisper-text" role="status" aria-live="polite"></p>
      <p class="well-hint-text" hidden></p>
      <p class="well-warning-text" role="alert" hidden></p>
      <div class="well-whisper-foot">
        <button class="well-hint-toggle" type="button" aria-expanded="false">察看细节</button>
      </div>
    </aside>

    <button class="scene-edge well-back-curio" type="button" aria-label="收起井边操作" title="收起井边操作">
      <svg class="scene-edge-icon" viewBox="0 0 44 44" aria-hidden="true">
        <circle cx="22" cy="22" r="18.5" fill="#100d09c4" stroke="#debe86" stroke-opacity=".62" stroke-width="1.3"/>
        <circle cx="22" cy="22" r="14.5" fill="none" stroke="#debe86" stroke-opacity=".28" stroke-width=".9"/>
        <path d="M22 3.5V6.5M22 37.5V40.5M3.5 22H6.5M37.5 22H40.5" stroke="#debe86" stroke-opacity=".48" stroke-width="1"/>
        <path d="M29.5 22H14.5M14.5 22L20.5 16M14.5 22L20.5 28" fill="none" stroke="#f4dfb6" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
      <span class="scene-edge-label" aria-hidden="true">收起井边</span>
    </button>`;

  const waterCtx = stage.querySelector<HTMLCanvasElement>(".well-water-canvas")!.getContext("2d")!;
  const backRopeCtx = stage.querySelector<HTMLCanvasElement>(".well-rope-back-canvas")!.getContext("2d")!;
  const rollerCrankCtx = stage.querySelector<HTMLCanvasElement>(".well-wheel-canvas")!.getContext("2d")!;
  const ropeCtx = stage.querySelector<HTMLCanvasElement>(".well-rope-canvas")!.getContext("2d")!;

  const bucketWrap = stage.querySelector<HTMLElement>(".well-bucket-wrap")!;
  const grooveBtn = stage.querySelector<HTMLButtonElement>(".well-zone--groove")!;
  const ropeBtn = stage.querySelector<HTMLButtonElement>(".well-zone--rope")!;
  const gripBtn = stage.querySelector<HTMLButtonElement>(".well-zone--grip")!;
  const crankBtn = stage.querySelector<HTMLButtonElement>(".well-zone--crank")!;
  const bucketBtn = stage.querySelector<HTMLButtonElement>(".well-zone--bucket")!;

  const inspectLayer = stage.querySelector<HTMLElement>(".well-bucket-inspect")!;
  const inspectKeyBtn = stage.querySelector<HTMLButtonElement>(".well-bucket-silver-key")!;
  const inspectCloseBtn = stage.querySelector<HTMLButtonElement>(".well-inspect-close")!;

  const stageLabelEl = stage.querySelector<HTMLElement>(".well-whisper-stage")!;
  const feedbackEl = stage.querySelector<HTMLElement>(".well-whisper-text")!;
  const hintToggle = stage.querySelector<HTMLButtonElement>(".well-hint-toggle")!;
  const hintText = stage.querySelector<HTMLElement>(".well-hint-text")!;
  const warningEl = stage.querySelector<HTMLElement>(".well-warning-text")!;
  const backBtn = stage.querySelector<HTMLButtonElement>(".well-back-curio")!;

  const ropeImg = new Image();
  ropeImg.src = ropeSrc;

  let view = initial;
  let closed = false;
  let interacting = false;
  let inspectBucket = false;
  let hintLevel = 0;
  let crankRad = ((58 + initial.stage * 48) * Math.PI) / 180;
  let fiberPhase = 0;
  let crankLiveProgress = 0;
  let bucketDisplayY = BUCKET_Y_STAGE[initial.stage]!;
  let wrapAnchorX = initial.stage >= 1 ? GROOVE_X : LOOSE_X;
  let slipImpulse = 0;
  let tailSlipImpulse = 0;
  let animCrankRemain = 0;
  let rafId = 0;
  let lastTs = performance.now();

  const initTopY = rollerCenterY(wrapAnchorX) + rollerRadius(wrapAnchorX) - 2;
  const hangNodes = makeChain(14, DROP_X, initTopY, DROP_X, 0.78 * H);
  const tailNodes = makeChain(10, wrapAnchorX + 18, initTopY - 8, TAIL_X, 0.56 * H);

  let ropeGrab: { index: number; x: number; y: number } | null = null;
  let tailGrab: { index: number; x: number; y: number } | null = null;

  const droplets: DropParticle[] = [];
  const ripples: RippleRing[] = [{ x: DROP_X, y: WELL_WATER_Y + 8, r: 16, maxR: 78, alpha: 0.42 }];

  function spawnSplash(count: number, atX = DROP_X, atY = WELL_WATER_Y + 4): void {
    ripples.push({ x: atX, y: atY, r: 10, maxR: 88, alpha: 0.65 });
    for (let i = 0; i < count; i += 1) {
      droplets.push({
        x: atX + (Math.random() - 0.5) * 44,
        y: atY - Math.random() * 145,
        vx: (Math.random() - 0.5) * 85,
        vy: 55 + Math.random() * 120,
        alpha: 0.85,
      });
    }
  }

  function renderInspectOverlay(): void {
    if (inspectBucket) {
      inspectLayer.hidden = false;
      inspectLayer.setAttribute("aria-hidden", "false");
      inspectKeyBtn.hidden = view.stage >= 5;
      inspectKeyBtn.classList.remove("is-picked");
      requestAnimationFrame(() => {
        if (!closed && inspectBucket) inspectLayer.classList.add("is-open");
      });
      stageLabelEl.textContent =
        view.stage >= 5 ? "低头察看湿木桶底 · 桶底空着" : "低头察看湿木桶底 · 躺着一枚银白色钥匙";
      if (view.stage === 4) {
        feedbackEl.textContent = "木桶底板还带着井水潮气，那枚银白色钥匙正静静贴在深色木纹上。";
      }
    } else {
      inspectLayer.classList.remove("is-open");
      inspectLayer.setAttribute("aria-hidden", "true");
      setTimeout(() => {
        if (!inspectBucket && !closed) inspectLayer.hidden = true;
      }, 250);
    }
  }

  function renderUI(): void {
    stage.dataset.stage = String(view.stage);

    stageLabelEl.textContent =
      view.stage === 5
        ? "木桶已上井沿 · 银白色钥匙已收好"
        : view.stage === 4
          ? "木桶已升到井沿 · 可查看桶内"
          : view.stage === 3
            ? "木轴已经卷起大半井绳"
            : view.stage === 2
              ? "井绳与绳头均已绷紧"
              : view.stage === 1
                ? "井绳压进凹槽 · 绳头尚松"
                : "湿绳在光木轴上打滑";

    const bucketLbl = bucketBtn.querySelector<HTMLElement>(".well-zone-label")!;
    bucketLbl.textContent = view.stage < 4 ? "井下木桶" : view.stage === 4 ? "低头查看桶内" : "察看空桶";

    hintText.hidden = hintLevel === 0;
    hintText.textContent = hintLevel === 0 ? "" : hintLevel === 1 ? OBSERVATIONS[view.stage]! : view.hint;
    hintToggle.textContent = hintLevel === 0 ? "察看细节" : hintLevel === 1 ? "再看提示" : "收起提示";
    hintToggle.setAttribute("aria-expanded", String(hintLevel > 0));

    if (!feedbackEl.textContent) feedbackEl.textContent = view.description;
  }

  function triggerInteraction(part: WellInteraction): boolean {
    if (closed || interacting) return false;
    interacting = true;
    try {
      const prevStage = view.stage;
      const result = onInteract(part);
      if (closed) return false;
      if (!result) {
        teardown();
        onClose();
        return false;
      }
      const advanced = result.view.stage !== prevStage;
      if (advanced) {
        hintLevel = 0;
        crankLiveProgress = 0;
        spawnSplash(part === "crank" || part === "bucket" ? 14 : 7);
        if (part === "groove") {
          for (let i = 1; i < hangNodes.length - 1; i += 1) hangNodes[i]!.ox += 9;
        }
      } else if (part === "rope") {
        slipImpulse = 1.0;
        for (let i = 2; i < hangNodes.length - 1; i += 1) hangNodes[i]!.ox -= Math.sin(i * 0.9) * 14;
        spawnSplash(5);
      } else if (part === "crank") {
        if (view.stage === 1) tailSlipImpulse = 1.0;
        else slipImpulse = 0.65;
        spawnSplash(4);
      }
      view = result.view;
      feedbackEl.textContent = result.feedback;
      warningEl.hidden = !result.warning;
      warningEl.textContent = result.warning ?? "";
      renderUI();
      return advanced;
    } finally {
      interacting = false;
    }
  }

  function drawRollerMotionAnd3DCrank(): void {
    rollerCrankCtx.clearRect(0, 0, W, H);

    // 1. Subtle rolling bark/ridge motion bands clipped ONLY inside bare middle section of original roller
    rollerCrankCtx.save();
    rollerCrankCtx.beginPath();
    rollerCrankCtx.moveTo(228, rollerCenterY(228) - rollerRadius(228) * 0.72);
    rollerCrankCtx.lineTo(638, rollerCenterY(638) - rollerRadius(638) * 0.72);
    rollerCrankCtx.lineTo(638, rollerCenterY(638) + rollerRadius(638) * 0.96);
    rollerCrankCtx.lineTo(228, rollerCenterY(228) + rollerRadius(228) * 0.96);
    rollerCrankCtx.closePath();
    rollerCrankCtx.clip();

    for (let k = 0; k < 6; k += 1) {
      const phi = crankRad + (k * Math.PI * 2) / 6;
      const cosP = Math.cos(phi);
      if (cosP <= -0.1) continue;
      const sinP = Math.sin(phi);
      const yL = rollerCenterY(228) + sinP * rollerRadius(228) * 0.92;
      const yR = rollerCenterY(638) + sinP * rollerRadius(638) * 0.92;
      rollerCrankCtx.strokeStyle =
        k % 2 === 0
          ? isMorning
            ? `rgba(22, 16, 10, ${(0.22 * cosP).toFixed(3)})`
            : `rgba(8, 11, 16, ${(0.34 * cosP).toFixed(3)})`
          : isMorning
            ? `rgba(182, 166, 146, ${(0.14 * cosP).toFixed(3)})`
            : `rgba(128, 148, 176, ${(0.12 * cosP).toFixed(3)})`;
      rollerCrankCtx.lineWidth = 2.6;
      rollerCrankCtx.beginPath();
      rollerCrankCtx.moveTo(228, yL);
      rollerCrankCtx.lineTo(638, yR);
      rollerCrankCtx.stroke();
    }
    rollerCrankCtx.restore();

    // 2. True 3D Projected Forged-Iron Crank + Axial Turned-Oak Grip aligned along U_AXIS (+13.03deg)
    const cosA = Math.cos(crankRad);
    const sinA = Math.sin(crankRad);
    const dirX = cosA * U_FWD.x + sinA * U_UP.x;
    const dirY = cosA * U_FWD.y + sinA * U_UP.y;
    const dirZ = cosA * U_FWD.z + sinA * U_UP.z; // >0 = swinging toward viewer, <0 = behind axle

    const stubLen = 22;
    const armLen = 76;
    const gripLen = 64;

    const hub = { x: AXLE_X, y: AXLE_Y };
    const stub = { x: AXLE_X + stubLen * U_AXIS.x, y: AXLE_Y + stubLen * U_AXIS.y };
    const elbow = { x: stub.x + armLen * dirX, y: stub.y + armLen * dirY };
    const gripEnd = { x: elbow.x + gripLen * U_AXIS.x, y: elbow.y + gripLen * U_AXIS.y };

    // Cast dynamic ambient shadow onto snow fence / right timber post
    rollerCrankCtx.save();
    rollerCrankCtx.lineCap = "round";
    rollerCrankCtx.lineJoin = "round";
    rollerCrankCtx.strokeStyle = isMorning ? "rgba(10, 14, 22, 0.28)" : "rgba(2, 4, 8, 0.44)";
    rollerCrankCtx.lineWidth = 17;
    rollerCrankCtx.beginPath();
    rollerCrankCtx.moveTo(hub.x + 4, hub.y + 8);
    rollerCrankCtx.lineTo(stub.x + 4, stub.y + 8);
    rollerCrankCtx.lineTo(elbow.x + 5, elbow.y + 10);
    rollerCrankCtx.lineTo(gripEnd.x + 5, gripEnd.y + 10);
    rollerCrankCtx.stroke();
    rollerCrankCtx.restore();

    const depthTint = 0.72 + 0.28 * ((dirZ + 1) * 0.5);
    const ironHi = isMorning
      ? `rgb(${Math.round(118 * depthTint)}, ${Math.round(112 * depthTint)}, ${Math.round(108 * depthTint)})`
      : `rgb(${Math.round(92 * depthTint)}, ${Math.round(108 * depthTint)}, ${Math.round(132 * depthTint)})`;
    const ironMid = isMorning
      ? `rgb(${Math.round(52 * depthTint)}, ${Math.round(48 * depthTint)}, ${Math.round(46 * depthTint)})`
      : `rgb(${Math.round(38 * depthTint)}, ${Math.round(46 * depthTint)}, ${Math.round(60 * depthTint)})`;
    const ironRust = isMorning
      ? `rgba(${Math.round(92 * depthTint)}, ${Math.round(58 * depthTint)}, ${Math.round(36 * depthTint)}, 0.42)`
      : `rgba(${Math.round(54 * depthTint)}, ${Math.round(48 * depthTint)}, ${Math.round(56 * depthTint)}, 0.36)`;
    const ironDark = isMorning ? "#181513" : "#0e121a";

    const drawStub = (): void => {
      const ctx = rollerCrankCtx;
      ctx.save();

      // 1. Bolted wrought-iron mounting flange plate recessed flush onto left post timber
      ctx.fillStyle = ironDark;
      ctx.beginPath();
      ctx.ellipse(hub.x + 2, hub.y, 13.5, 22.5, -0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = ironMid;
      ctx.beginPath();
      ctx.ellipse(hub.x + 1.5, hub.y, 11.5, 20, -0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = ironHi;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Four small iron flange bolts securing bearing plate to oak post
      for (const [bx, by] of [
        [-2.5, -13.5],
        [-3.5, 13.5],
        [4.5, -9],
        [3.5, 9],
      ] as const) {
        ctx.fillStyle = ironDark;
        ctx.beginPath();
        ctx.arc(hub.x + bx, hub.y + by, 2.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = ironHi;
        ctx.beginPath();
        ctx.arc(hub.x + bx - 0.6, hub.y + by - 0.6, 1.0, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2. Stepped bearing collar boss
      ctx.fillStyle = ironDark;
      ctx.beginPath();
      ctx.ellipse(hub.x - 1, hub.y, 8, 13.5, -0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = ironMid;
      ctx.beginPath();
      ctx.ellipse(hub.x - 1.5, hub.y, 6.5, 11.5, -0.14, 0, Math.PI * 2);
      ctx.fill();

      // 3. Forged iron axle stub shaft projecting outward along U_AXIS
      const sx = stub.x - hub.x;
      const sy = stub.y - hub.y;
      const sLen = Math.hypot(sx, sy) || 1;
      const sAng = Math.atan2(sy, sx);
      ctx.save();
      ctx.translate(hub.x, hub.y);
      ctx.rotate(sAng);

      const shaftGrad = ctx.createLinearGradient(0, -7, 0, 7);
      shaftGrad.addColorStop(0, ironHi);
      shaftGrad.addColorStop(0.35, ironMid);
      shaftGrad.addColorStop(1, ironDark);
      ctx.fillStyle = ironDark;
      ctx.beginPath();
      ctx.roundRect(-2, -7.2, sLen + 4, 14.4, 3.5);
      ctx.fill();
      ctx.fillStyle = shaftGrad;
      ctx.beginPath();
      ctx.roundRect(-1, -5.6, sLen + 2, 11.2, 2.8);
      ctx.fill();
      // Rust patina + keeper collar ring near outer crank seat
      ctx.fillStyle = ironRust;
      ctx.fillRect(sLen * 0.25, -4, sLen * 0.45, 8);
      ctx.fillStyle = ironDark;
      ctx.fillRect(sLen - 5, -7.5, 4.5, 15);
      ctx.fillStyle = ironHi;
      ctx.fillRect(sLen - 4.2, -5.5, 1.6, 5.5);
      ctx.restore();

      ctx.restore();
    };

    const drawArm = (): void => {
      const ctx = rollerCrankCtx;
      const dx = elbow.x - stub.x;
      const dy = elbow.y - stub.y;
      const aLen = Math.hypot(dx, dy) || 1;
      const aAng = Math.atan2(dy, dx);

      ctx.save();
      ctx.translate(stub.x, stub.y);
      ctx.rotate(aAng);

      // Tapered blacksmith flat-bar crank arm polygon (9.2px hub half-width tapering to 6.2px elbow)
      const h0 = 9.2;
      const h1 = 6.2;
      ctx.fillStyle = ironDark;
      ctx.beginPath();
      ctx.moveTo(0, -h0 - 1.5);
      ctx.lineTo(aLen, -h1 - 1.4);
      ctx.lineTo(aLen, h1 + 1.4);
      ctx.lineTo(0, h0 + 1.5);
      ctx.closePath();
      ctx.fill();

      const barGrad = ctx.createLinearGradient(0, -h0, 0, h0);
      barGrad.addColorStop(0, ironHi);
      barGrad.addColorStop(0.28, ironMid);
      barGrad.addColorStop(0.76, ironDark);
      barGrad.addColorStop(1, ironMid);
      ctx.fillStyle = barGrad;
      ctx.beginPath();
      ctx.moveTo(0, -h0);
      ctx.lineTo(aLen, -h1);
      ctx.lineTo(aLen, h1);
      ctx.lineTo(0, h0);
      ctx.closePath();
      ctx.fill();

      // Subtle hammered iron fuller ridge & worn rust patina along bar face
      ctx.strokeStyle = ironHi;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(8, -h0 * 0.56);
      ctx.lineTo(aLen - 8, -h1 * 0.56);
      ctx.stroke();

      ctx.fillStyle = ironRust;
      ctx.beginPath();
      ctx.moveTo(aLen * 0.2, -3);
      ctx.lineTo(aLen * 0.72, -2);
      ctx.lineTo(aLen * 0.72, 3);
      ctx.lineTo(aLen * 0.2, 4);
      ctx.closePath();
      ctx.fill();

      // Square-forged axle hub boss & iron linchpin at x=0
      ctx.fillStyle = ironDark;
      ctx.beginPath();
      ctx.arc(0, 0, 11.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = ironMid;
      ctx.beginPath();
      ctx.arc(0, 0, 9.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = ironHi;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = ironDark;
      ctx.beginPath();
      ctx.roundRect(-4.2, -4.2, 8.4, 8.4, 1.4);
      ctx.fill();
      ctx.strokeStyle = ironHi;
      ctx.lineWidth = 0.9;
      ctx.stroke();

      // Forged iron elbow shoulder collar at x=aLen
      ctx.fillStyle = ironDark;
      ctx.beginPath();
      ctx.arc(aLen, 0, 8.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = ironMid;
      ctx.beginPath();
      ctx.arc(aLen, 0, 7.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = ironHi;
      ctx.beginPath();
      ctx.arc(aLen - 1.4, -1.6, 2.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    };

    const drawGrip = (): void => {
      const ctx = rollerCrankCtx;
      const dx = gripEnd.x - elbow.x;
      const dy = gripEnd.y - elbow.y;
      const len = Math.hypot(dx, dy) || 1;
      const ang = Math.atan2(dy, dx);

      ctx.save();
      ctx.translate(elbow.x, elbow.y);
      ctx.rotate(ang);

      // Keep cylindrical lighting visually upward regardless of elbow->gripEnd rotation
      const topSide = Math.cos(ang) >= 0 ? -1 : 1;

      // 1. Stepped wrought-iron inner bolster ferrule (0..11px)
      const ferGrad = ctx.createLinearGradient(0, 9 * topSide, 0, -9 * topSide);
      ferGrad.addColorStop(0, ironHi);
      ferGrad.addColorStop(0.45, ironMid);
      ferGrad.addColorStop(1, ironDark);
      ctx.fillStyle = ironDark;
      ctx.beginPath();
      ctx.roundRect(-2, -9.2, 13.5, 18.4, 3.2);
      ctx.fill();
      ctx.fillStyle = ferGrad;
      ctx.beginPath();
      ctx.roundRect(-0.5, -7.8, 11.5, 15.6, 2.4);
      ctx.fill();
      // Raised iron bolster rib ring
      ctx.fillStyle = ironDark;
      ctx.fillRect(8.5, -8.8, 2.8, 17.6);
      ctx.fillStyle = ironHi;
      ctx.fillRect(9.0, topSide < 0 ? -7.2 : 1.5, 1.5, 5.5);

      // 2. Lathe-turned contoured 1860s oak handle barrel (x: 11 .. len-8)
      const wStart = 10.5;
      const wEnd = Math.max(wStart + 18, len - 8.5);
      const wMid = (wStart + wEnd) * 0.5;

      const buildWoodPath = (): void => {
        ctx.beginPath();
        ctx.moveTo(wStart, -6.5);
        ctx.bezierCurveTo(
          wStart + (wEnd - wStart) * 0.25,
          -10.3,
          wStart + (wEnd - wStart) * 0.72,
          -10.5,
          wEnd,
          -6.8,
        );
        ctx.lineTo(wEnd, 6.8);
        ctx.bezierCurveTo(
          wStart + (wEnd - wStart) * 0.72,
          10.5,
          wStart + (wEnd - wStart) * 0.25,
          10.3,
          wStart,
          6.5,
        );
        ctx.closePath();
      };

      // Subtle dark outline framing the contoured oak handle
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = isMorning ? "#1e150e" : "#0b0f16";
      buildWoodPath();
      ctx.stroke();

      // Cylindrical 3D wood gradient + underside snow-bounce rim
      const woodGrad = ctx.createLinearGradient(0, 10.5 * topSide, 0, -10.5 * topSide);
      if (isMorning) {
        woodGrad.addColorStop(0, `rgb(${Math.round(168 * depthTint)}, ${Math.round(136 * depthTint)}, ${Math.round(102 * depthTint)})`);
        woodGrad.addColorStop(0.24, `rgb(${Math.round(134 * depthTint)}, ${Math.round(101 * depthTint)}, ${Math.round(70 * depthTint)})`);
        woodGrad.addColorStop(0.62, `rgb(${Math.round(76 * depthTint)}, ${Math.round(54 * depthTint)}, ${Math.round(37 * depthTint)})`);
        woodGrad.addColorStop(0.88, "#291c12");
        woodGrad.addColorStop(1, `rgb(${Math.round(74 * depthTint)}, ${Math.round(72 * depthTint)}, ${Math.round(76 * depthTint)})`);
      } else {
        woodGrad.addColorStop(0, `rgb(${Math.round(112 * depthTint)}, ${Math.round(128 * depthTint)}, ${Math.round(150 * depthTint)})`);
        woodGrad.addColorStop(0.26, `rgb(${Math.round(78 * depthTint)}, ${Math.round(88 * depthTint)}, ${Math.round(104 * depthTint)})`);
        woodGrad.addColorStop(0.64, `rgb(${Math.round(42 * depthTint)}, ${Math.round(49 * depthTint)}, ${Math.round(60 * depthTint)})`);
        woodGrad.addColorStop(0.9, "#11161f");
        woodGrad.addColorStop(1, `rgb(${Math.round(46 * depthTint)}, ${Math.round(58 * depthTint)}, ${Math.round(76 * depthTint)})`);
      }

      ctx.save();
      buildWoodPath();
      ctx.clip();
      ctx.fillStyle = woodGrad;
      ctx.fillRect(wStart - 1, -12, wEnd - wStart + 2, 24);

      // Longitudinal weathered oak wood-grain streaks + hand-worn palm polish highlight
      ctx.strokeStyle = isMorning ? "rgba(28, 17, 9, 0.42)" : "rgba(8, 12, 18, 0.48)";
      ctx.lineWidth = 0.9;
      for (const gy of [-5.2, -2.1, 1.4, 4.6]) {
        ctx.beginPath();
        ctx.moveTo(wStart + 2, gy);
        ctx.quadraticCurveTo(wMid, gy * 1.32, wEnd - 2, gy * 0.96);
        ctx.stroke();
      }
      // Subtle specular worn patina along palm crest
      ctx.fillStyle = isMorning ? "rgba(232, 208, 178, 0.22)" : "rgba(176, 206, 238, 0.18)";
      ctx.beginPath();
      ctx.ellipse(wMid, 4.8 * topSide, (wEnd - wStart) * 0.34, 2.3, 0, 0, Math.PI * 2);
      ctx.fill();

      // Lathe-turned recessed decorative collar grooves near each ferrule
      ctx.strokeStyle = isMorning ? "rgba(20, 12, 6, 0.65)" : "rgba(6, 10, 16, 0.72)";
      ctx.lineWidth = 1.4;
      for (const gx of [wStart + 4.5, wEnd - 4.5]) {
        ctx.beginPath();
        ctx.moveTo(gx, -10);
        ctx.lineTo(gx, 10);
        ctx.stroke();
      }
      ctx.restore();

      // 3. Outer wrought-iron ferrule ring, brushed end washer & domed center peened rivet
      ctx.fillStyle = ironDark;
      ctx.beginPath();
      ctx.roundRect(wEnd - 1, -8.0, 9.5, 16.0, 2.5);
      ctx.fill();
      ctx.fillStyle = ferGrad;
      ctx.beginPath();
      ctx.roundRect(wEnd, -6.6, 7.2, 13.2, 1.8);
      ctx.fill();

      ctx.fillStyle = ironDark;
      ctx.beginPath();
      ctx.ellipse(len, 0, 5.2, 8.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = ironMid;
      ctx.beginPath();
      ctx.ellipse(len, 0, 4.0, 6.7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = ironHi;
      ctx.lineWidth = 0.9;
      ctx.stroke();

      // Peened center rivet tip
      ctx.fillStyle = ironDark;
      ctx.beginPath();
      ctx.arc(len + 0.4, 0, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = ironHi;
      ctx.beginPath();
      ctx.arc(len - 0.3, 1.0 * topSide, 1.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    };

    // Painter's depth order: when swinging behind axle (dirZ < 0), arm draws before stub; grip follows elbow!
    if (dirZ < 0) {
      drawGrip();
      drawArm();
      drawStub();
    } else {
      drawStub();
      drawArm();
      drawGrip();
    }
  }

  function drawSceneEffects(now: number): void {
    if (closed) return;
    const dt = Math.min(0.05, Math.max(0.004, (now - lastTs) / 1000));
    lastTs = now;

    slipImpulse = Math.max(0, slipImpulse - dt * 1.9);
    tailSlipImpulse = Math.max(0, tailSlipImpulse - dt * 2.1);

    if (animCrankRemain > 0.5) {
      const stepDeg = Math.min(animCrankRemain, dt * 420);
      animCrankRemain -= stepDeg;
      crankRad += (stepDeg * Math.PI) / 180;
      fiberPhase += ((stepDeg * Math.PI) / 180) * rollerRadius(GROOVE_X);
    }

    const baseBucketY = BUCKET_Y_STAGE[view.stage]!;
    const nextBucketY = view.stage < 4 ? BUCKET_Y_STAGE[view.stage + 1]! : baseBucketY;
    const liveLiftTarget =
      view.stage >= 2 && view.stage <= 3
        ? baseBucketY + (nextBucketY - baseBucketY) * crankLiveProgress * 0.85
        : baseBucketY;
    bucketDisplayY += (liveLiftTarget - bucketDisplayY) * Math.min(1, dt * 8.5);
    bucketWrap.style.setProperty("--bucket-y", `${bucketDisplayY.toFixed(2)}%`);
    bucketBtn.style.setProperty("--bucket-hit-y", `${Math.min(73, bucketDisplayY + 2).toFixed(2)}%`);

    // 1. Water ripples & wet rope droplets inside shaft
    waterCtx.clearRect(0, 0, W, H);
    for (let i = ripples.length - 1; i >= 0; i -= 1) {
      const rip = ripples[i]!;
      rip.r += dt * 36;
      rip.alpha -= dt * 0.24;
      if (rip.alpha <= 0 || rip.r > rip.maxR) {
        ripples.splice(i, 1);
        continue;
      }
      waterCtx.save();
      waterCtx.strokeStyle = `rgba(182, 212, 224, ${rip.alpha.toFixed(3)})`;
      waterCtx.lineWidth = 1.8;
      waterCtx.beginPath();
      waterCtx.ellipse(rip.x, rip.y, rip.r, rip.r * 0.36, 0, 0, Math.PI * 2);
      waterCtx.stroke();
      waterCtx.restore();
    }

    for (let i = droplets.length - 1; i >= 0; i -= 1) {
      const d = droplets[i]!;
      d.vy += 420 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.alpha -= dt * 0.65;
      if (d.alpha <= 0 || d.y > WELL_WATER_Y + 26) {
        droplets.splice(i, 1);
        continue;
      }
      waterCtx.fillStyle = `rgba(205, 225, 232, ${d.alpha.toFixed(3)})`;
      waterCtx.beginPath();
      waterCtx.arc(d.x, d.y, 2.4, 0, Math.PI * 2);
      waterCtx.fill();
    }

    // 2. Render rolling motion lines on bare wood roller + true 3D projected iron crank
    drawRollerMotionAnd3DCrank();

    // 3. Smoothly slide wrapAnchorX from slippery LOOSE_X into carved GROOVE_X when seated
    const desiredAnchorX =
      view.stage >= 1
        ? GROOVE_X
        : ropeGrab
          ? Math.max(GROOVE_X - 8, Math.min(LOOSE_X + 26, ropeGrab.x))
          : LOOSE_X + slipImpulse * Math.sin(now * 0.036) * 24;
    wrapAnchorX += (desiredAnchorX - wrapAnchorX) * Math.min(1, dt * 14);

    const swayDeg = reducedMotion.matches
      ? 0
      : Math.sin(now * 0.0021) * (view.stage >= 3 ? 1.4 : 0.45) +
        slipImpulse * Math.sin(now * 0.032) * 3.5;
    bucketWrap.style.setProperty("--bucket-sway", `${swayDeg.toFixed(2)}deg`);

    // 4. Photographic braided hemp rope coils around +13.03deg tilted roller + Verlet vertical lines
    backRopeCtx.clearRect(0, 0, W, H);
    ropeCtx.clearRect(0, 0, W, H);

    const baseWraps = view.stage >= 4 ? 8 : view.stage === 3 ? 5 : view.stage === 2 ? 2 : 1;
    const liveWrapsFloat =
      view.stage >= 2 && view.stage <= 3 ? baseWraps + crankLiveProgress * 3.0 : baseWraps;
    const wrapCount = Math.max(1, Math.ceil(liveWrapsFloat));
    const coilPitch = 14.5;

    for (let i = 0; i < wrapCount; i += 1) {
      const wx = wrapAnchorX + i * coilPitch;
      if (wx > 596) break;
      const alphaScale = i === wrapCount - 1 && liveWrapsFloat % 1 > 0.01 ? liveWrapsFloat % 1 : 1;
      const r = rollerRadius(wx) * (Math.abs(wx - GROOVE_X) < 12 ? 0.94 : 1.0);
      const cy = rollerCenterY(wx);
      const topY = cy - r;
      const botY = cy + r;

      // Back crest & bottom arc behind roller cylinder
      backRopeCtx.save();
      backRopeCtx.globalAlpha = alphaScale;
      strokePhotorealRopePath(
        backRopeCtx,
        [
          { x: wx - 5, y: topY + 6 },
          { x: wx + 2, y: topY - 12 },
          { x: wx + 11, y: topY + 7 },
        ],
        ropeImg,
        isMorning,
        12.5,
        fiberPhase + i * 21,
        0.24,
      );
      strokePhotorealRopePath(
        backRopeCtx,
        [
          { x: wx - 3, y: botY - 5 },
          { x: wx + 3, y: botY + 10 },
          { x: wx + 10, y: botY - 4 },
        ],
        ropeImg,
        isMorning,
        12.5,
        fiberPhase + i * 21 + 18,
        0.24,
      );
      backRopeCtx.restore();

      // Front oblique helical loop hugging barrel surface cleanly along +13deg tilt
      ropeCtx.save();
      ropeCtx.globalAlpha = alphaScale;
      strokePhotorealRopePath(
        ropeCtx,
        [
          { x: wx + 10, y: topY + 3 },
          { x: wx + 2, y: cy - r * 0.36 },
          { x: wx - 4, y: cy + r * 0.36 },
          { x: wx + 2, y: botY - 2 },
        ],
        ropeImg,
        isMorning,
        14.2,
        fiberPhase + i * 26,
        0.44,
      );
      ropeCtx.restore();
    }

    // Active hanging rope descending from rightmost active coil to oak bucket bail
    const lastCoilIdx = Math.min(wrapCount - 1, 7);
    const activeDropX = Math.min(DROP_X + 24, wrapAnchorX + lastCoilIdx * coilPitch * 0.85);
    const dropTopY = rollerCenterY(activeDropX) + rollerRadius(activeDropX) - 2;
    const bucketBailX = DROP_X + Math.sin((swayDeg * Math.PI) / 180) * 14;
    const bucketBailY = (bucketDisplayY / 100) * H - 114;

    const segTarget = Math.max(
      12,
      Math.hypot(bucketBailX - activeDropX, bucketBailY - dropTopY) / (hangNodes.length - 1),
    );
    solveVerletChain(
      hangNodes,
      view.stage >= 2 ? segTarget * 0.992 : segTarget,
      { x: activeDropX, y: dropTopY },
      { x: bucketBailX, y: bucketBailY },
      ropeGrab,
      540,
      slipImpulse * Math.sin(now * 0.025) * 320,
      dt,
    );
    strokePhotorealRopePath(ropeCtx, hangNodes, ropeImg, isMorning, 13.8, fiberPhase, 0.36);

    // Dangling counter-tail hanging beside active wrap
    const tailStartX = wrapAnchorX + 16;
    const tailStartY = rollerCenterY(tailStartX) + rollerRadius(tailStartX) * 0.65;
    const tailGrabEffective =
      tailGrab ??
      (view.stage >= 2
        ? {
            index: tailNodes.length - 1,
            x: TAIL_X,
            y: Math.min(WELL_WATER_Y - 110, tailStartY + 145),
          }
        : null);
    const windTail =
      (reducedMotion.matches ? 0 : Math.sin(now * 0.002 + 1.2) * (view.stage === 1 ? 18 : 6)) +
      tailSlipImpulse * Math.sin(now * 0.032) * 320;
    solveVerletChain(
      tailNodes,
      view.stage >= 2 ? 18 : 22,
      { x: tailStartX, y: tailStartY },
      null,
      tailGrabEffective,
      view.stage === 1 ? 470 : 380,
      windTail,
      dt,
    );
    strokePhotorealRopePath(ropeCtx, tailNodes, ropeImg, isMorning, 12.6, -fiberPhase, 0.34);

    if (view.stage >= 3 && bucketBailY > 0 && bucketBailY < H) {
      ropeCtx.save();
      ropeCtx.fillStyle = isMorning ? "#856d4c" : "#4b5563";
      ropeCtx.strokeStyle = isMorning ? "#281e14" : "#12171e";
      ropeCtx.lineWidth = 1.4;
      ropeCtx.beginPath();
      ropeCtx.ellipse(bucketBailX, bucketBailY + 3, 7.5, 5.2, 0.14, 0, Math.PI * 2);
      ropeCtx.fill();
      ropeCtx.stroke();
      ropeCtx.restore();
    }

    rafId = requestAnimationFrame(drawSceneEffects);
  }

  function clientToStage(clientX: number, clientY: number): { x: number; y: number } {
    const rect = stage.getBoundingClientRect();
    if (!rect.width || !rect.height) return { x: AXLE_X, y: AXLE_Y };
    return {
      x: ((clientX - rect.left) / rect.width) * W,
      y: ((clientY - rect.top) / rect.height) * H,
    };
  }

  // Gesture 1: Drag rope leftward along roller into carved groove (or click groove directly)
  let ropeDrag: { id: number; fired: boolean } | null = null;
  ropeBtn.addEventListener("pointerdown", event => {
    if (closed || event.button > 0) return;
    event.preventDefault();
    ropeBtn.setPointerCapture(event.pointerId);
    const pt = clientToStage(event.clientX, event.clientY);
    ropeDrag = { id: event.pointerId, fired: false };
    ropeGrab = { index: 4, x: pt.x, y: pt.y };
  });
  ropeBtn.addEventListener("pointermove", event => {
    if (!ropeDrag || ropeDrag.id !== event.pointerId) return;
    const pt = clientToStage(event.clientX, event.clientY);
    ropeGrab = { index: 4, x: pt.x, y: pt.y };
    if (view.stage === 0 && !ropeDrag.fired && pt.x < GROOVE_X + 28) {
      ropeDrag.fired = true;
      ropeGrab = null;
      triggerInteraction("groove");
    }
  });
  ropeBtn.addEventListener("pointerup", event => {
    if (!ropeDrag || ropeDrag.id !== event.pointerId) return;
    const fired = ropeDrag.fired;
    ropeDrag = null;
    ropeGrab = null;
    if (!fired) triggerInteraction("rope");
  });
  ropeBtn.addEventListener("pointercancel", () => {
    ropeDrag = null;
    ropeGrab = null;
  });
  ropeBtn.addEventListener("click", event => {
    if (event.detail === 0) triggerInteraction("rope");
  });

  grooveBtn.addEventListener("click", () => {
    if (!closed && view.stage === 0) triggerInteraction("groove");
  });

  // Gesture 2: Grab & brace dangling tail rope
  let gripDrag: { id: number; sx: number; sy: number; fired: boolean } | null = null;
  gripBtn.addEventListener("pointerdown", event => {
    if (closed || event.button > 0) return;
    event.preventDefault();
    gripBtn.setPointerCapture(event.pointerId);
    const pt = clientToStage(event.clientX, event.clientY);
    gripDrag = { id: event.pointerId, sx: event.clientX, sy: event.clientY, fired: false };
    tailGrab = { index: tailNodes.length - 1, x: pt.x, y: pt.y };
  });
  gripBtn.addEventListener("pointermove", event => {
    if (!gripDrag || gripDrag.id !== event.pointerId) return;
    const pt = clientToStage(event.clientX, event.clientY);
    tailGrab = { index: tailNodes.length - 1, x: pt.x, y: pt.y };
    if (!gripDrag.fired && Math.hypot(event.clientX - gripDrag.sx, event.clientY - gripDrag.sy) > 32) {
      gripDrag.fired = true;
      tailGrab = null;
      triggerInteraction("grip");
    }
  });
  gripBtn.addEventListener("pointerup", event => {
    if (!gripDrag || gripDrag.id !== event.pointerId) return;
    const fired = gripDrag.fired;
    gripDrag = null;
    tailGrab = null;
    if (!fired) triggerInteraction("grip");
  });
  gripBtn.addEventListener("pointercancel", () => {
    gripDrag = null;
    tailGrab = null;
  });
  gripBtn.addEventListener("click", event => {
    if (event.detail === 0) triggerInteraction("grip");
  });

  // Gesture 3: 360-degree circular turning on the true 3D-projected left-post iron crank
  let crankDrag: { id: number; lastAngle: number; accum: number; moved: boolean } | null = null;
  function pointerCrankAngle(clientX: number, clientY: number): number {
    const pt = clientToStage(clientX, clientY);
    return (Math.atan2(pt.y - AXLE_Y, pt.x - (AXLE_X - 24)) * 180) / Math.PI;
  }
  crankBtn.addEventListener("pointerdown", event => {
    if (closed || event.button > 0) return;
    event.preventDefault();
    crankBtn.setPointerCapture(event.pointerId);
    crankBtn.classList.add("is-dragging");
    crankDrag = {
      id: event.pointerId,
      lastAngle: pointerCrankAngle(event.clientX, event.clientY),
      accum: 0,
      moved: false,
    };
  });
  crankBtn.addEventListener("pointermove", event => {
    if (!crankDrag || crankDrag.id !== event.pointerId) return;
    const ang = pointerCrankAngle(event.clientX, event.clientY);
    const stepDeg = wrapDeltaDeg(ang - crankDrag.lastAngle);
    crankDrag.lastAngle = ang;
    if (Math.abs(stepDeg) > 0.5) crankDrag.moved = true;
    crankDrag.accum += Math.abs(stepDeg);
    const stepRad = (stepDeg * Math.PI) / 180;
    crankRad += stepRad;

    if (view.stage >= 2 && view.stage <= 3) {
      fiberPhase -= stepRad * rollerRadius(GROOVE_X);
      crankLiveProgress = Math.min(1, crankDrag.accum / 225);
      if (Math.random() < 0.16) spawnSplash(1);
    } else if (view.stage === 1) {
      tailSlipImpulse = Math.min(1, tailSlipImpulse + 0.14);
    }

    if (crankDrag.accum >= 225) {
      crankDrag.accum = 0;
      triggerInteraction("crank");
    }
  });
  crankBtn.addEventListener("pointerup", event => {
    if (!crankDrag || crankDrag.id !== event.pointerId) return;
    const { moved, accum } = crankDrag;
    crankDrag = null;
    crankBtn.classList.remove("is-dragging");
    if (!moved || accum < 36) {
      animCrankRemain += 155;
      triggerInteraction("crank");
    } else {
      crankLiveProgress = 0;
    }
  });
  crankBtn.addEventListener("pointercancel", () => {
    crankDrag = null;
    crankLiveProgress = 0;
    crankBtn.classList.remove("is-dragging");
  });
  crankBtn.addEventListener("click", event => {
    if (event.detail === 0) {
      animCrankRemain += 155;
      triggerInteraction("crank");
    }
  });

  // Gesture 4: Raised bucket interaction -> opens top-down bucket interior inspection at Stage 4/5
  let bucketDrag: { id: number; sy: number; moved: boolean } | null = null;
  function handleBucketActivate(): void {
    if (closed) return;
    if (view.stage >= 4) {
      inspectBucket = true;
      renderInspectOverlay();
      inspectCloseBtn.focus({ preventScroll: true });
      return;
    }
    triggerInteraction("bucket");
  }
  bucketBtn.addEventListener("pointerdown", event => {
    if (closed || event.button > 0) return;
    event.preventDefault();
    bucketBtn.setPointerCapture(event.pointerId);
    bucketDrag = { id: event.pointerId, sy: event.clientY, moved: false };
  });
  bucketBtn.addEventListener("pointermove", event => {
    if (!bucketDrag || bucketDrag.id !== event.pointerId) return;
    if (bucketDrag.sy - event.clientY > 24) {
      bucketDrag.moved = true;
      bucketDrag = null;
      handleBucketActivate();
    }
  });
  bucketBtn.addEventListener("pointerup", event => {
    if (!bucketDrag || bucketDrag.id !== event.pointerId) return;
    bucketDrag = null;
    handleBucketActivate();
  });
  bucketBtn.addEventListener("pointercancel", () => {
    bucketDrag = null;
  });
  bucketBtn.addEventListener("click", event => {
    if (event.detail === 0) handleBucketActivate();
  });

  // Top-down Bucket Interior: click silver key resting flat on wet oak planks to take it
  inspectKeyBtn.addEventListener("click", () => {
    if (closed || view.stage !== 4 || !inspectBucket) return;
    inspectKeyBtn.classList.add("is-picked");
    triggerInteraction("bucket");
    setTimeout(() => {
      if (!closed && inspectBucket) {
        inspectBucket = false;
        renderInspectOverlay();
        backBtn.focus({ preventScroll: true });
      }
    }, 340);
  });

  inspectCloseBtn.addEventListener("click", () => {
    if (closed || !inspectBucket) return;
    inspectBucket = false;
    renderInspectOverlay();
    bucketBtn.focus({ preventScroll: true });
  });

  hintToggle.addEventListener("click", () => {
    if (closed) return;
    hintLevel = (hintLevel + 1) % 3;
    renderUI();
  });

  function teardown(): void {
    if (closed) return;
    closed = true;
    cancelAnimationFrame(rafId);
    document.removeEventListener("keydown", onKeyDown);
    delete shell.dataset.wellStage;
    stage.remove();
  }

  function finishClose(): void {
    if (closed) return;
    teardown();
    onClose();
    if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
      previousFocus.focus({ preventScroll: true });
    }
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (closed || document.querySelector("dialog[open]") || shell.dataset.view !== "story") return;
    if (event.key === "Escape") {
      event.preventDefault();
      if (inspectBucket) {
        inspectBucket = false;
        renderInspectOverlay();
        bucketBtn.focus({ preventScroll: true });
      } else {
        finishClose();
      }
    }
  }

  document.addEventListener("keydown", onKeyDown);
  backBtn.addEventListener("click", finishClose);

  frame.append(stage);
  if (initialWarning) {
    warningEl.textContent = initialWarning;
    warningEl.hidden = false;
  }
  renderUI();
  rafId = requestAnimationFrame(drawSceneEffects);
  stage.querySelector<HTMLElement>("#well-puzzle-title")!.focus({ preventScroll: true });

  return { destroy: teardown };
}
