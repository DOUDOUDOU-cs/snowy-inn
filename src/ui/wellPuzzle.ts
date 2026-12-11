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
const GROOVE_X = 992; // Carved recessed center groove on geometrically true well-v3 wooden roller (64.58%)
const LOOSE_X = 1054; // Stage 0 slipping position on smooth barrel right of center groove
const DROP_X = 996; // 64.84% dead center of dark well water ripples in well-v3
const TAIL_X = 1086; // Clean loose pull-tail hang zone clear to the right of bucket line
const TAIL_CLEAT_X = 1192; // Inner face of right timber post (x=1185..1295) where iron tie-off cleat sits
const TAIL_CLEAT_Y = 668;
const AXLE_X = 1245; // Outer right iron bearing plate on right timber post (81.05%)
const AXLE_Y = 562; // 54.88%
const WELL_WATER_Y = 0.752 * H;
const ROPE_TILE_PERIOD = 64;

function rollerCenterY(x: number): number {
  return 558 - (x - 850) * 0.004;
}

function rollerRadius(x: number): number {
  return 34 + (x - 850) * (5 / 285);
}

/** Generate a true 3/4-perspective 3D helical C-curve hugging the wooden cylinder.
 *  Because the camera stands East-South looking North-West, each loop bulges left at the front
 *  and curves ~22px to the right as it crests over the top and tucks under the bottom of the log. */
function buildCylinderArc(
  wx: number,
  cy: number,
  radius: number,
  tStart: number,
  tEnd: number,
  steps: number,
  skewX = 22,
): { x: number; y: number }[] {
  const pts: { x: number; y: number }[] = [];
  for (let s = 0; s <= steps; s += 1) {
    const theta = tStart + ((tEnd - tStart) * s) / steps;
    const x = wx + skewX * (1 - Math.cos(theta));
    const y = cy + radius * Math.sin(theta);
    pts.push({ x, y });
  }
  return pts;
}

// Orthonormal 3D basis extending outward-right & slightly toward viewer from the right timber post
const U_AXIS = { x: 0.72, y: -0.04, z: 0.693 };
const U_UP = { x: 0.04, y: 0.999, z: 0 };
const U_FWD = { x: -0.692, y: 0.028, z: 0.721 };
const TOP_BORE = { x: 0.5942, y: 0.1172 };
const BOT_BORE = { x: 0.5349, y: 0.9250 };

const OBSERVATIONS = [
  "湿麻绳正搭在平滑的横木滚筒右半段打滑。顺着木轴向左拨进中间刻出的凹槽里。",
  "井绳已经卡进木轴凹槽，可右下方垂下的绳头仍在滑动。拽紧并握稳那截松绳头。",
  "绳身已绷紧在轮轴凹槽里，握住右侧锻铁手摇把顺着滚木轮轴圆周摇转，横木滚筒会跟着卷起井绳。",
  "水桶还在井下。继续摇转右侧铁摇把，把湿橡木桶拉到青石井沿下。",
  "湿橡木桶已经升到井沿下。低头看看桶内，取走里面躺着的物件。",
  "银白色钥匙已收进随身物品，可以收起井边操作继续探索。",
];

const BUCKET_Y_STAGE: readonly number[] = [96, 96, 92, 83, 74.5, 68.5];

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

/** Bake a CSS color filter onto a small sprite ONCE offscreen so the 60fps loop runs with ZERO ctx.filter calls. */
function bakeSprite(img: HTMLImageElement, filter: string): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = img.naturalWidth || 1;
  c.height = img.naturalHeight || 1;
  const g = c.getContext("2d");
  if (g) {
    g.filter = filter;
    g.drawImage(img, 0, 0);
    g.filter = "none";
  }
  return c;
}

function strokePhotorealRopePath(
  ctx: CanvasRenderingContext2D,
  pts: readonly { x: number; y: number }[],
  ropeImg: CanvasImageSource & { width: number; height: number; naturalWidth?: number; naturalHeight?: number; complete?: boolean },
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

  const srcW = ropeImg.naturalWidth ?? ropeImg.width;
  const srcH = ropeImg.naturalHeight ?? ropeImg.height;
  const ready = (ropeImg.complete ?? true) && srcW >= ROPE_TILE_PERIOD * 2 && srcH > 0;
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

  const tileH = srcH;
  const drawScale = targetThickness / 13.8;
  const drawH = tileH * drawScale;
  const stepPx = 8.4;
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

export interface WellPuzzleOptions {
  inline?: boolean;
  idle?: boolean;
  startQuiet?: boolean;
}

export function openWellPuzzle(
  shell: HTMLElement,
  frame: HTMLElement,
  initial: WellPuzzleView,
  time: "night" | "morning",
  onInteract: (interaction: WellInteraction) => WellResult | null,
  onClose: () => void,
  initialWarning?: string,
  options?: WellPuzzleOptions,
): WellStageHandle {
  const isInline = Boolean(options?.inline);
  const isIdle = Boolean(options?.idle);
  let isQuiet = Boolean(options?.startQuiet ?? isInline);
  shell.dataset.wellStage = isInline ? "inline" : "active";
  if (!isQuiet) shell.dataset.wellInteracted = "true";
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
  if (isInline) stage.classList.add("is-inline");
  if (isIdle) stage.classList.add("is-idle");
  if (isQuiet) stage.classList.add("is-quiet");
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
    <button class="well-zone well-zone--crank" type="button" data-part="crank" aria-label="右侧锻铁手摇把：顺着滚木轮轴圆周摇动">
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
  let ropeFrontBaked: HTMLCanvasElement | null = null;
  let ropeBackBaked: HTMLCanvasElement | null = null;
  const bakeRopeSprites = (): void => {
    if (!ropeImg.naturalWidth) return;
    ropeFrontBaked = bakeSprite(
      ropeImg,
      isMorning ? "brightness(0.86) saturate(0.76) contrast(1.10)" : "brightness(0.88) saturate(0.96) contrast(1.12)",
    );
    ropeBackBaked = bakeSprite(
      ropeImg,
      isMorning ? "brightness(0.72) saturate(0.74) contrast(1.06)" : "brightness(0.58) saturate(0.88) contrast(1.08)",
    );
  };
  ropeImg.onload = bakeRopeSprites;
  ropeImg.src = ropeSrc;
  if (ropeImg.complete) bakeRopeSprites();

  const crankTone = isMorning ? "brightness(0.95) saturate(0.86)" : "brightness(0.62) saturate(0.50)";
  const crankHubImg = new Image();
  let crankHubBaked: HTMLCanvasElement | null = null;
  crankHubImg.onload = () => { crankHubBaked = bakeSprite(crankHubImg, crankTone); };
  crankHubImg.src = "/ui/well-crank-hub.webp";
  if (crankHubImg.complete && crankHubImg.naturalWidth) crankHubBaked = bakeSprite(crankHubImg, crankTone);

  const crankArmImg = new Image();
  let crankArmBaked: HTMLCanvasElement | null = null;
  crankArmImg.onload = () => { crankArmBaked = bakeSprite(crankArmImg, crankTone); };
  crankArmImg.src = "/ui/well-crank-arm.webp";
  if (crankArmImg.complete && crankArmImg.naturalWidth) crankArmBaked = bakeSprite(crankArmImg, crankTone);

  const crankGripImg = new Image();
  let crankGripBaked: HTMLCanvasElement | null = null;
  crankGripImg.onload = () => { crankGripBaked = bakeSprite(crankGripImg, crankTone); };
  crankGripImg.src = "/ui/well-crank-grip.webp";
  if (crankGripImg.complete && crankGripImg.naturalWidth) crankGripBaked = bakeSprite(crankGripImg, crankTone);

  let view = initial;
  let closed = false;
  let interacting = false;
  let inspectBucket = false;
  let hintLevel = 0;
  let crankRad = ((58 + initial.stage * 48) * Math.PI) / 180;
  let fiberPhase = 0;
  let crankLiveProgress = 0;
  let bucketDisplayY = BUCKET_Y_STAGE[initial.stage]!;
  let wrapAnchorX = isIdle || initial.stage >= 1 ? GROOVE_X : LOOSE_X;
  let displayedWraps = isIdle ? 7 : [6, 7, 8, 9, 11, 11][initial.stage]!;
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

    stageLabelEl.textContent = isIdle
      ? "井绳与木辘轳 · 井下空荡"
      : view.stage === 5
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

    hintToggle.hidden = isIdle;
    hintText.hidden = isIdle || hintLevel === 0;
    hintText.textContent = isIdle || hintLevel === 0 ? "" : hintLevel === 1 ? OBSERVATIONS[view.stage]! : view.hint;
    hintToggle.textContent = hintLevel === 0 ? "察看细节" : hintLevel === 1 ? "再看提示" : "收起提示";
    hintToggle.setAttribute("aria-expanded", String(!isIdle && hintLevel > 0));

    if (!feedbackEl.textContent) feedbackEl.textContent = view.description;
  }

  function markInteracted(): void {
    if (!isQuiet) return;
    isQuiet = false;
    stage.classList.remove("is-quiet");
    shell.dataset.wellInteracted = "true";
  }

  function triggerInteraction(part: WellInteraction): boolean {
    if (closed || interacting) return false;
    markInteracted();
    interacting = true;
    try {
      const prevStage = view.stage;
      const result = onInteract(part);
      if (closed) return false;
      if (!result) {
        if (!isInline) {
          teardown();
          onClose();
        }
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

    // 1. Subtle rolling bark/ridge motion bands clipped ONLY inside bare middle section of well-v3 roller
    rollerCrankCtx.save();
    rollerCrankCtx.beginPath();
    rollerCrankCtx.moveTo(852, rollerCenterY(852) - rollerRadius(852) * 0.85);
    rollerCrankCtx.lineTo(1130, rollerCenterY(1130) - rollerRadius(1130) * 0.85);
    rollerCrankCtx.lineTo(1130, rollerCenterY(1130) + rollerRadius(1130) * 0.96);
    rollerCrankCtx.lineTo(852, rollerCenterY(852) + rollerRadius(852) * 0.96);
    rollerCrankCtx.closePath();
    rollerCrankCtx.clip();

    for (let k = 0; k < 6; k += 1) {
      const phi = crankRad + (k * Math.PI * 2) / 6;
      const cosP = Math.cos(phi);
      if (cosP <= -0.1) continue;
      const sinP = Math.sin(phi);
      const yL = rollerCenterY(852) + sinP * rollerRadius(852) * 0.92;
      const yR = rollerCenterY(1130) + sinP * rollerRadius(1130) * 0.92;
      rollerCrankCtx.strokeStyle =
        k % 2 === 0
          ? isMorning
            ? `rgba(22, 16, 10, ${(0.22 * cosP).toFixed(3)})`
            : `rgba(8, 11, 16, ${(0.34 * cosP).toFixed(3)})`
          : isMorning
            ? `rgba(182, 166, 146, ${(0.14 * cosP).toFixed(3)})`
            : `rgba(128, 148, 176, ${(0.12 * cosP).toFixed(3)})`;
      rollerCrankCtx.lineWidth = 2.4;
      rollerCrankCtx.beginPath();
      rollerCrankCtx.moveTo(852, yL);
      rollerCrankCtx.lineTo(1130, yR);
      rollerCrankCtx.stroke();
    }
    rollerCrankCtx.restore();

    // 2. True 3D Projected Forged-Iron Crank + Axial Turned-Oak Grip on the right timber post
    const cosA = Math.cos(crankRad);
    const sinA = Math.sin(crankRad);
    const dirX = cosA * U_FWD.x + sinA * U_UP.x;
    const dirY = cosA * U_FWD.y + sinA * U_UP.y;
    const dirZ = cosA * U_FWD.z + sinA * U_UP.z; // >0 = swinging toward viewer, <0 = behind axle

    const stubLen = 18;
    const armLen = 78;
    const gripLen = 56;

    const hub = { x: AXLE_X, y: AXLE_Y };
    const stub = { x: AXLE_X + stubLen * U_AXIS.x, y: AXLE_Y + stubLen * U_AXIS.y };
    const elbow = { x: stub.x + armLen * dirX, y: stub.y + armLen * dirY };
    const gripEnd = { x: elbow.x + gripLen * U_AXIS.x, y: elbow.y + gripLen * U_AXIS.y };
    crankBtn.style.setProperty("--crank-x", `${Math.max(2, Math.min(98, (elbow.x + gripEnd.x) / 2 / W * 100))}%`);
    crankBtn.style.setProperty("--crank-y", `${Math.max(3, Math.min(97, (elbow.y + gripEnd.y) / 2 / H * 100))}%`);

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

    const ironDark = isMorning ? "#181513" : "#0e121a";

    const drawStub = (): void => {
      const ctx = rollerCrankCtx;
      ctx.save();
      ctx.translate(hub.x, hub.y);
      ctx.rotate(-.14);
      const src = crankHubBaked ?? (crankHubImg.complete && crankHubImg.naturalWidth > 0 ? crankHubImg : null);
      if (src) ctx.drawImage(src, -14, -23, 28, 46);
      ctx.restore();

      ctx.save();
      ctx.translate(hub.x, hub.y);
      ctx.rotate(Math.atan2(stub.y - hub.y, stub.x - hub.x));
      ctx.fillStyle = ironDark;
      ctx.fillRect(0, -5.5, Math.hypot(stub.x - hub.x, stub.y - hub.y), 11);
      ctx.restore();
    };

    const drawArm = (): void => {
      const ctx = rollerCrankCtx;
      const dx = elbow.x - stub.x;
      const dy = elbow.y - stub.y;
      const armProjLen = Math.max(14, Math.hypot(dx, dy));
      const ang = Math.atan2(dy, dx) - Math.PI / 2;
      const width = 22 + 6 * Math.min(1, armProjLen / armLen);
      const sx = width / 90;
      const boreDX = (BOT_BORE.x - TOP_BORE.x) * 90;
      const boreDY = (BOT_BORE.y - TOP_BORE.y) * 320;
      ctx.save();
      ctx.translate(stub.x, stub.y);
      ctx.rotate(ang);
      // 横向剪切抵消两孔原始偏心，使两孔同时落在投影轴线上。
      ctx.transform(sx, 0, -boreDX * sx / boreDY, armProjLen / boreDY, 0, 0);
      const src = crankArmBaked ?? (crankArmImg.complete && crankArmImg.naturalWidth > 0 ? crankArmImg : null);
      if (src) ctx.drawImage(src, -TOP_BORE.x * 90, -TOP_BORE.y * 320, 90, 320);
      ctx.restore();

      ctx.save();
      ctx.fillStyle = ironDark;
      ctx.strokeStyle = isMorning ? "#756d61" : "#424c5c";
      ctx.lineWidth = 1;
      for (const [pin, radius] of [[stub, 4.2], [elbow, 3.4]] as const) {
        ctx.beginPath();
        ctx.arc(pin.x, pin.y, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    };

    const drawGrip = (): void => {
      const ctx = rollerCrankCtx;
      const dx = gripEnd.x - elbow.x;
      const dy = gripEnd.y - elbow.y;
      const len = Math.hypot(dx, dy);
      ctx.save();
      ctx.translate(elbow.x, elbow.y);
      ctx.rotate(Math.atan2(dy, dx));
      const src = crankGripBaked ?? (crankGripImg.complete && crankGripImg.naturalWidth > 0 ? crankGripImg : null);
      if (src) {
        for (let strip = 0; strip < 8; strip += 1) {
          const height = 24 - strip * .3;
          ctx.drawImage(src, strip * 30, 0, 30, 86, strip * len / 8, -height / 2, len / 8, height);
        }
      }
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

    // 3. Smoothly slide wrapAnchorX from slippery LOOSE_X into carved GROOVE_X when seated (instant follow while dragging!)
    const desiredAnchorX =
      isIdle || view.stage >= 1
        ? GROOVE_X
        : ropeGrab
          ? Math.max(GROOVE_X - 8, Math.min(LOOSE_X + 26, ropeGrab.x))
          : LOOSE_X + slipImpulse * Math.sin(now * 0.036) * 24;
    wrapAnchorX = ropeGrab ? desiredAnchorX : wrapAnchorX + (desiredAnchorX - wrapAnchorX) * Math.min(1, dt * 16);

    const swayDeg = reducedMotion.matches
      ? 0
      : Math.sin(now * 0.0021) * (view.stage >= 3 ? 1.4 : 0.45) +
        slipImpulse * Math.sin(now * 0.032) * 3.5;
    bucketWrap.style.setProperty("--bucket-sway", `${swayDeg.toFixed(2)}deg`);

    // 4. Photographic 3D-curved braided hemp rope coils matching well-morning / well-night-v2 paintings
    backRopeCtx.clearRect(0, 0, W, H);
    ropeCtx.clearRect(0, 0, W, H);

    const settledWraps = isIdle ? 7 : [6, 7, 8, 9, 11, 11][view.stage]!;
    const liveWrapsFloat = settledWraps + (!isIdle && view.stage >= 2 && view.stage <= 3 ? crankLiveProgress * 1.5 : 0);
    displayedWraps += (liveWrapsFloat - displayedWraps) * Math.min(1, dt * 10);
    const wrapCount = Math.ceil(displayedWraps);
    const coilPitch = 15.2;
    // Center the coil pack cleanly around GROOVE_X - 10 (compensating for +22px rightward 3/4 C-curve crest!)
    const packCenter = isIdle || view.stage >= 1 ? GROOVE_X - 8 : GROOVE_X - 18;
    const packStartX = Math.max(862, packCenter - ((wrapCount - 1) * coilPitch) / 2);

    // Subtle cast contact shadow on the bare wooden roller immediately beneath & right of the coil pack
    const rightMostCoilX = Math.min(1098, Math.max(packStartX + (wrapCount - 1) * coilPitch, !isIdle && view.stage === 0 ? wrapAnchorX : 0));
    ropeCtx.save();
    const woodShadow = ropeCtx.createLinearGradient(rightMostCoilX - 4, 0, rightMostCoilX + 34, 0);
    woodShadow.addColorStop(0, isMorning ? "rgba(18, 15, 12, 0.56)" : "rgba(4, 3, 2, 0.72)");
    woodShadow.addColorStop(0.55, isMorning ? "rgba(18, 15, 12, 0.24)" : "rgba(4, 3, 2, 0.34)");
    woodShadow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ropeCtx.fillStyle = woodShadow;
    const shadowCy = rollerCenterY(rightMostCoilX);
    const shadowR = rollerRadius(rightMostCoilX);
    ropeCtx.beginPath();
    ropeCtx.ellipse(rightMostCoilX + 12, shadowCy, 24, shadowR + 2, 0, -Math.PI * 0.5, Math.PI * 0.5);
    ropeCtx.fill();
    ropeCtx.restore();

    const frontRopeSrc = ropeFrontBaked ?? ropeImg;
    const backRopeSrc = ropeBackBaked ?? ropeImg;

    // Draw coils left-to-right so right-closer loops naturally overlap left-farther loops in 3/4 perspective!
    for (let i = 0; i < wrapCount; i += 1) {
      const isSlippingWrap = !isIdle && view.stage === 0 && i === wrapCount - 1;
      // Subtle organic hand-wound ±1.2px irregularity per loop so coils never look sterile/cloned
      const jitterX = Math.sin(i * 2.7 + 0.6) * 1.1;
      const jitterR = Math.cos(i * 1.9 + 1.1) * 1.1;
      const wx = (isSlippingWrap ? wrapAnchorX - 12 : packStartX + i * coilPitch) + jitterX;
      if (wx < 854 || wx > 1102) continue;
      const alphaScale = Math.min(1, displayedWraps - i);
      const r = rollerRadius(wx) + 6.5 + jitterR;
      const cy = rollerCenterY(wx);
      const skewX = 21 + (wx - 950) * 0.025;

      // Back top & bottom arcs tucking behind the wooden cylinder (seen protruding behind top/bottom edges)
      const backTopPts = buildCylinderArc(wx, cy, r, -Math.PI * 0.76, -Math.PI * 0.44, 4, skewX);
      const backBotPts = buildCylinderArc(wx, cy, r, Math.PI * 0.44, Math.PI * 0.76, 4, skewX);
      backRopeCtx.save();
      backRopeCtx.globalAlpha = alphaScale;
      strokePhotorealRopePath(backRopeCtx, backTopPts, backRopeSrc, isMorning, 15.2, fiberPhase + i * 21, 0.34);
      strokePhotorealRopePath(backRopeCtx, backBotPts, backRopeSrc, isMorning, 15.2, fiberPhase + i * 21 + 19, 0.42);
      backRopeCtx.restore();

      // Front 3D curved helical C-loop hugging the roller from top crest (-86deg) across front (0deg) to underside (+86deg)
      const frontPts = buildCylinderArc(wx, cy, r, -Math.PI * 0.49, Math.PI * 0.49, 8, skewX);

      // Deep dark crevice shadow ring right underneath each coil so adjacent loops separate with rich 3D depth
      ropeCtx.save();
      ropeCtx.globalAlpha = alphaScale;
      ropeCtx.lineCap = "round";
      ropeCtx.lineJoin = "round";
      ropeCtx.strokeStyle = isMorning ? "rgba(18, 15, 11, 0.72)" : "rgba(5, 3, 2, 0.84)";
      ropeCtx.lineWidth = 19.6;
      ropeCtx.beginPath();
      ropeCtx.moveTo(frontPts[0]!.x - 2, frontPts[0]!.y + 1);
      for (let p = 1; p < frontPts.length; p += 1) ropeCtx.lineTo(frontPts[p]!.x - 2, frontPts[p]!.y + 1);
      ropeCtx.stroke();

      strokePhotorealRopePath(ropeCtx, frontPts, frontRopeSrc, isMorning, 16.4, fiberPhase + i * 27, 0);
      ropeCtx.restore();
    }

    // Cylindrical 3D shading + horizontal lantern falloff (single zero-cost GPU gradient, zero ctx.filter!)
    const coilSpanL = Math.max(848, packStartX - 18);
    const coilSpanR = Math.min(1134, rightMostCoilX + 42);
    const cylTop = rollerCenterY(GROOVE_X) - rollerRadius(GROOVE_X) - 14;
    const cylBot = rollerCenterY(GROOVE_X) + rollerRadius(GROOVE_X) + 14;
    ropeCtx.save();
    ropeCtx.globalCompositeOperation = "source-atop";
    const cylGrad = ropeCtx.createLinearGradient(0, cylTop, 0, cylBot);
    cylGrad.addColorStop(0, isMorning ? "rgba(224, 232, 242, 0.22)" : "rgba(255, 200, 125, 0.14)");
    cylGrad.addColorStop(0.22, "rgba(0, 0, 0, 0)");
    cylGrad.addColorStop(0.62, "rgba(10, 8, 6, 0.10)");
    cylGrad.addColorStop(0.86, isMorning ? "rgba(18, 16, 14, 0.44)" : "rgba(6, 4, 3, 0.58)");
    cylGrad.addColorStop(1, isMorning ? "rgba(12, 11, 10, 0.62)" : "rgba(3, 2, 2, 0.78)");
    ropeCtx.fillStyle = cylGrad;
    ropeCtx.fillRect(coilSpanL, cylTop, coilSpanR - coilSpanL, cylBot - cylTop);
    if (!isMorning) {
      const horizGrad = ropeCtx.createLinearGradient(coilSpanL, 0, coilSpanR, 0);
      horizGrad.addColorStop(0, "rgba(8, 10, 16, 0.42)");
      horizGrad.addColorStop(0.62, "rgba(8, 10, 16, 0.08)");
      horizGrad.addColorStop(1, "rgba(255, 178, 86, 0.10)");
      ropeCtx.fillStyle = horizGrad;
      ropeCtx.fillRect(coilSpanL, cylTop, coilSpanR - coilSpanL, cylBot - cylTop);
    }
    ropeCtx.restore();

    // Active hanging rope descending STRAIGHT DOWN from center groove (or slipping wrapAnchorX in Stage 0) to bucket bail
    const activeDropX = isIdle || view.stage >= 1 ? DROP_X : wrapAnchorX;
    const dropTopY = rollerCenterY(activeDropX) + rollerRadius(activeDropX) - 2;
    const bucketBailX = DROP_X + Math.sin((swayDeg * Math.PI) / 180) * 10;
    const bucketBailY = isIdle ? WELL_WATER_Y + 8 : (bucketDisplayY / 100) * H - 102;

    const segTarget = Math.max(
      10,
      Math.hypot(bucketBailX - activeDropX, bucketBailY - dropTopY) / (hangNodes.length - 1),
    );
    solveVerletChain(
      hangNodes,
      view.stage >= 2 ? segTarget * 0.996 : segTarget,
      { x: activeDropX, y: dropTopY },
      { x: bucketBailX, y: bucketBailY },
      ropeGrab,
      540,
      slipImpulse * Math.sin(now * 0.025) * 320,
      dt,
    );
    ropeCtx.save();
    strokePhotorealRopePath(ropeCtx, hangNodes, frontRopeSrc, isMorning, 15.0, fiberPhase, 0.34);
    // Subtle dark soaked-wet gradient near the bottom waterline / bucket
    ropeCtx.globalCompositeOperation = "source-atop";
    const wetGrad = ropeCtx.createLinearGradient(0, dropTopY, 0, Math.max(dropTopY + 40, bucketBailY + 12));
    wetGrad.addColorStop(0, "rgba(0, 0, 0, 0.28)");
    wetGrad.addColorStop(0.28, "rgba(0, 0, 0, 0)");
    wetGrad.addColorStop(0.72, "rgba(8, 12, 16, 0.14)");
    wetGrad.addColorStop(1, "rgba(6, 10, 14, 0.36)");
    ropeCtx.fillStyle = wetGrad;
    ropeCtx.fillRect(activeDropX - 60, dropTopY - 6, 120, Math.max(46, bucketBailY - dropTopY + 24));
    ropeCtx.restore();

    // Loose counter-tail: hangs cleanly to the right of the bucket in Stage 1, and ties physically onto an iron cleat on the right timber post (x=1192) in Stages 2-5
    if (!isIdle && view.stage >= 1) {
      const tailStartX = Math.min(1108, rightMostCoilX + 12);
      const tailStartY = rollerCenterY(tailStartX) + rollerRadius(tailStartX) * 0.72;
      const tailGrabEffective =
        tailGrab ??
        (view.stage >= 2
          ? {
              index: tailNodes.length - 1,
              x: TAIL_CLEAT_X,
              y: TAIL_CLEAT_Y,
            }
          : null);
      const windTail =
        (reducedMotion.matches ? 0 : Math.sin(now * 0.002 + 1.2) * (view.stage === 1 ? 14 : 2)) +
        tailSlipImpulse * Math.sin(now * 0.032) * 300;
      const tailSegLen = view.stage >= 2
        ? Math.hypot(TAIL_CLEAT_X - tailStartX, TAIL_CLEAT_Y - tailStartY) / (tailNodes.length - 1)
        : 15.5;
      solveVerletChain(
        tailNodes,
        tailSegLen,
        { x: tailStartX, y: tailStartY },
        view.stage >= 2 && !tailGrab ? { x: TAIL_CLEAT_X, y: TAIL_CLEAT_Y } : null,
        tailGrabEffective,
        view.stage === 1 ? 470 : 240,
        windTail,
        dt,
      );
      strokePhotorealRopePath(ropeCtx, tailNodes, frontRopeSrc, isMorning, 13.0, -fiberPhase, 0.30);

      // Physical dark forged-iron tie-off cleat & wrapped hitch knot anchored directly on the inner face of the right post (x=1185..1202)
      if (view.stage >= 2 && !tailGrab) {
        ropeCtx.save();
        // Cast shadow on timber post
        ropeCtx.fillStyle = "rgba(4, 5, 7, 0.56)";
        ropeCtx.beginPath();
        ropeCtx.ellipse(TAIL_CLEAT_X + 2, TAIL_CLEAT_Y + 5, 11, 15, 0.1, 0, Math.PI * 2);
        ropeCtx.fill();
        // Iron cleat bracket bolted to inner edge of post
        ropeCtx.fillStyle = isMorning ? "#2a2724" : "#14181e";
        ropeCtx.strokeStyle = isMorning ? "#6c645a" : "#3a424d";
        ropeCtx.lineWidth = 1.4;
        ropeCtx.beginPath();
        ropeCtx.roundRect(TAIL_CLEAT_X - 4, TAIL_CLEAT_Y - 13, 12, 26, 4);
        ropeCtx.fill();
        ropeCtx.stroke();
        // Two tight hemp hitch turns lashed around the cleat
        ropeCtx.fillStyle = isMorning ? "#8f7a5e" : "#704822";
        ropeCtx.strokeStyle = isMorning ? "#282119" : "#180f07";
        ropeCtx.lineWidth = 1.6;
        for (const dy of [-5, 4]) {
          ropeCtx.beginPath();
          ropeCtx.ellipse(TAIL_CLEAT_X + 1, TAIL_CLEAT_Y + dy, 9.5, 4.6, -0.18, 0, Math.PI * 2);
          ropeCtx.fill();
          ropeCtx.stroke();
        }
        ropeCtx.restore();
      }
      gripBtn.style.setProperty("--grip-x", `${tailNodes[5]!.x / W * 100}%`);
      gripBtn.style.setProperty("--grip-y", `${tailNodes[5]!.y / H * 100}%`);
    }
    ropeBtn.style.setProperty("--rope-x", `${(hangNodes[4]!.x * .85 + activeDropX * .15) / W * 100}%`);
    ropeBtn.style.setProperty("--rope-y", `${hangNodes[4]!.y / H * 100}%`);

    // Physical braided hemp clove-hitch knot tying the main rope cleanly onto the oak bucket's iron bail
    if (!isIdle && view.stage >= 3 && bucketBailY > 0 && bucketBailY < H) {
      ropeCtx.save();
      ropeCtx.fillStyle = "rgba(4, 6, 9, 0.45)";
      ropeCtx.beginPath();
      ropeCtx.ellipse(bucketBailX + 1, bucketBailY + 6, 11, 7, 0.1, 0, Math.PI * 2);
      ropeCtx.fill();
      ropeCtx.fillStyle = isMorning ? "#867258" : "#6b4724";
      ropeCtx.strokeStyle = isMorning ? "#241d15" : "#140d07";
      ropeCtx.lineWidth = 1.6;
      for (const [dx, dy, ang] of [[-1, 0, -0.22], [1, 5, 0.24]] as const) {
        ropeCtx.beginPath();
        ropeCtx.ellipse(bucketBailX + dx, bucketBailY + dy, 10.5, 5.2, ang, 0, Math.PI * 2);
        ropeCtx.fill();
        ropeCtx.stroke();
      }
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

  // Gesture 3: 360-degree circular turning on the true 3D-projected right-post iron crank
  let crankDrag: { id: number; lastAngle: number; accum: number; moved: boolean } | null = null;
  function pointerCrankAngle(clientX: number, clientY: number): number {
    const pt = clientToStage(clientX, clientY);
    return (Math.atan2(pt.y - AXLE_Y, pt.x - (AXLE_X + 20)) * 180) / Math.PI;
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
    delete shell.dataset.wellInteracted;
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
      if (inspectBucket) {
        event.preventDefault();
        inspectBucket = false;
        renderInspectOverlay();
        bucketBtn.focus({ preventScroll: true });
      } else if (!isInline) {
        event.preventDefault();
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
  if (!isInline) {
    stage.querySelector<HTMLElement>("#well-puzzle-title")!.focus({ preventScroll: true });
  }

  return { destroy: teardown };
}
