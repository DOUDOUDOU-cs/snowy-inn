import {
  DIAL_COUPLINGS, MIRROR_WORLD_DIALS, SYMBOL_COUNT, TARGET_WARDROBE_DIALS, WARDROBE_SYMBOLS,
  isMirrorWorldTuned, isWardrobeMirrorSolved, type WardrobeDials, type WardrobeSymbolId,
} from "../game/wardrobeMirror.ts";
import "./wardrobeMirror.css";

export interface WardrobeStageHandle {
  destroy: () => void;
}

export interface WardrobeMirrorOptions {
  hasBronzeKey: boolean;
  recessClueSeen: boolean;
  startRaised?: boolean;
  isMuted: () => boolean;
  onInspectRecessClue?: () => void;
  onEnterMirror?: () => void;
}

const MIRROR_X = 920;
const MIRROR_Y = 118;
const MIRROR_W = 304;
const MIRROR_H = 588;
const DIAL_X = [993, 1053, 1113, 1173];
const DIAL_Y = 814;
const DIAL_W = 46;
const DIAL_H = 54;
const SYMBOL_CROPS: Record<WardrobeSymbolId, { cx: number; cy: number; s: number }> = {
  crow: { cx: 268, cy: 270, s: 380 },
  deer: { cx: 768, cy: 262, s: 380 },
  glass: { cx: 1246, cy: 268, s: 368 },
  ring: { cx: 278, cy: 742, s: 360 },
  door: { cx: 786, cy: 738, s: 380 },
  chair: { cx: 1236, cy: 738, s: 370 },
};

function drawGear(
  ctx: CanvasRenderingContext2D,
  x: number,
  angle: number,
  glow: number,
  patina: CanvasPattern | null,
): void {
  ctx.save();
  ctx.translate(x, DIAL_Y);
  ctx.rotate(angle);
  ctx.beginPath();
  for (let i = 0; i < 40; i++) {
    const a = i * Math.PI / 20;
    const r = i % 4 < 2 ? 11.5 : 8.8;
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.shadowColor = "rgba(3, 2, 1, 0.92)";
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = patina ?? "#42341f";
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  const rimGrad = ctx.createLinearGradient(-11, -11, 11, 11);
  rimGrad.addColorStop(0, `rgba(146, 122, 82, ${0.24 + glow * 0.22})`);
  rimGrad.addColorStop(0.55, "rgba(44, 34, 20, 0.25)");
  rimGrad.addColorStop(1, "rgba(10, 7, 4, 0.8)");
  ctx.fillStyle = rimGrad;
  ctx.fill();
  ctx.strokeStyle = `rgba(136, 113, 74, ${0.28 + glow * 0.22})`;
  ctx.lineWidth = 0.9;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, 5.8, 0, Math.PI * 2);
  ctx.fillStyle = "#17110b";
  ctx.fill();
  ctx.strokeStyle = "#5b482c88";
  ctx.lineWidth = 0.8;
  ctx.stroke();

  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.rotate(i * Math.PI * 0.5);
    ctx.fillStyle = "#3c2e1b";
    ctx.fillRect(1.8, -0.9, 4, 1.8);
    ctx.restore();
  }

  ctx.beginPath();
  ctx.arc(0, 0, 2.3, 0, Math.PI * 2);
  ctx.fillStyle = "#241b10";
  ctx.fill();
  ctx.strokeStyle = "#7a623c88";
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-0.4, -0.4, 0.9, 0, Math.PI * 2);
  ctx.fillStyle = "#8a7048";
  ctx.fill();
  ctx.restore();
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  width: number,
  height: number,
): void {
  const scaleY = height / image.height;
  const dw = Math.max(width, image.width * scaleY * 0.91);
  const dh = Math.max(height, image.height * (dw / image.width));
  ctx.drawImage(image, (width - dw) * 0.5, (height - dh) * 0.5, dw, dh);
}

export function openWardrobeMirror(
  shell: HTMLElement,
  frame: HTMLElement,
  initialDials: WardrobeDials,
  onTurn: (dialIndex: number, delta: 1 | -1) => { dials: WardrobeDials; warning?: string },
  onSolved: () => void,
  onClose: () => void,
  options: WardrobeMirrorOptions,
): WardrobeStageHandle {
  const hasBronzeKey = options.hasBronzeKey;
  const startRaised = hasBronzeKey && !!options.startRaised;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  shell.dataset.wardrobeStage = reducedMotion ? "active" : "entering";
  const previousFocus = document.activeElement;
  const background = Array.from(shell.querySelectorAll<HTMLElement>("#app, .scene-hotspots, .scene-text, .scene-edges"))
    .map(element => ({ element, inert: element.inert }));
  background.forEach(({ element }) => { element.inert = true; });
  const stage = document.createElement("section");
  stage.className = "wm-stage";
  stage.setAttribute("role", "dialog");
  stage.setAttribute("aria-modal", "true");
  stage.tabIndex = -1;
  stage.setAttribute("aria-label", "衣柜里的老银镜与黄铜机关");
  stage.innerHTML = `
    <img class="wm-stage-bg" src="/ui/wardrobe-mirror-stage.webp" alt="敞开的陈旧深胡桃木高衣柜，左隔挂着厚旧大衣，右隔嵌着竖椭圆旧铜镜与镜底暗铜机关槽" draggable="false" />
    <svg class="wm-clip-defs" width="0" height="0" aria-hidden="true"><defs><clipPath id="wm-mirror-arch" clipPathUnits="objectBoundingBox"><ellipse cx=".5" cy=".5" rx=".5" ry=".5"/></clipPath></defs></svg>
    <div class="wm-mirror-opening">
      <div class="wm-recess">
        <button class="wm-bronze-key" type="button" ${hasBronzeKey ? "hidden" : ""} disabled aria-label="取下暗槽里的古铜色钥匙"><img src="/ui/desk-key-bronze.webp" alt="" draggable="false" /></button>
        <button class="wm-recess-clue" type="button" hidden aria-label="细看背板刻痕"><span>细看背板刻痕</span></button>
      </div>
      <div class="wm-mirror-pane">
        <canvas class="wm-memory-canvas" width="304" height="588" aria-hidden="true"></canvas>
        <canvas class="wm-dust-canvas" width="304" height="588" aria-hidden="true"></canvas>
        <button class="wm-wipe" type="button" aria-label="擦去老银镜浮灰；按住拖擦，或轻点、按回车拭净"></button>
        <button class="wm-portal-enter" type="button" hidden aria-label="踏入荡开涟漪的银镜"><span>踏入镜中</span></button>
      </div>
    </div>
    <canvas class="wm-brass-canvas" width="1536" height="1024" aria-hidden="true"></canvas>
    <button class="wm-mirror-toggle" type="button" ${hasBronzeKey ? "" : "hidden"}><span>拉下铜栓 · 露出暗槽</span></button>
    <div class="wm-dial-controls" role="group" aria-label="四枚级联黄铜刻轮：上拨减一，下拨加一；也可拖动、滚轮或使用上下方向键">
      ${DIAL_X.map((x, i) => `<button class="wm-dial-zone" type="button" role="spinbutton" data-dial="${i}" style="left:${(x - 25) / 1536 * 100}%" aria-valuemin="0" aria-valuemax="5" aria-valuenow="${initialDials[i]}" aria-describedby="wm-controls-help"></button>`).join("")}
    </div>
    <button class="wm-coat-pocket" type="button" aria-label="摸一摸旧大衣衣兜"><span>摸一摸旧大衣衣兜</span></button>
    <aside class="wm-whisper-bar">
      <p class="wm-status" role="status" aria-live="polite"></p>
      <button class="wm-detail-toggle" type="button" aria-expanded="false" aria-controls="wm-controls-help">察看细节</button>
      <p class="wm-controls-help" id="wm-controls-help" hidden>先摸一摸左面旧大衣衣兜里的线索，再轻拭镜灰。刻轮上半边向上拨，下半边向下拨（也支持拖动、滚轮或 ↑ / ↓、回车）；拨动任一铜轮会带动相邻齿轮一同转动。</p>
      <p class="wm-warning" role="status" hidden></p>
    </aside>
    <button class="scene-edge wm-back-curio" type="button" aria-label="收起衣柜" title="收起衣柜">
      <svg class="scene-edge-icon" viewBox="0 0 44 44" aria-hidden="true">
        <circle cx="22" cy="22" r="18.5" fill="#100d09c4" stroke="#debe86" stroke-opacity=".62" stroke-width="1.3"/>
        <circle cx="22" cy="22" r="14.5" fill="none" stroke="#debe86" stroke-opacity=".28" stroke-width=".9"/>
        <path d="M22 3.5V6.5M22 37.5V40.5M3.5 22H6.5M37.5 22H40.5" stroke="#debe86" stroke-opacity=".48"/>
        <path d="M29.5 22H14.5M14.5 22L20.5 16M14.5 22L20.5 28" fill="none" stroke="#f4dfb6" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
      </svg><span class="scene-edge-label" aria-hidden="true">收起衣柜</span>
    </button>
    <dialog class="wm-pocket-note" aria-label="旧大衣衣兜里的无字手绘残片">
      <article class="wm-note-paper"><button class="wm-note-close" type="button" aria-label="收起残片">收起残片</button><img class="wm-pocket-sketch-img" src="/ui/wardrobe-pocket-sketch.webp" alt="旧大衣衣兜里折皱发黄的无字炭笔残片" draggable="false" /></article>
    </dialog>`;

  const memory = stage.querySelector<HTMLCanvasElement>(".wm-memory-canvas")!;
  const memoryCtx = memory.getContext("2d")!;
  const dust = stage.querySelector<HTMLCanvasElement>(".wm-dust-canvas")!;
  const dustCtx = dust.getContext("2d", { willReadFrequently: true })!;
  const brass = stage.querySelector<HTMLCanvasElement>(".wm-brass-canvas")!.getContext("2d")!;
  const pane = stage.querySelector<HTMLElement>(".wm-mirror-pane")!;
  const wipe = stage.querySelector<HTMLButtonElement>(".wm-wipe")!;
  const key = stage.querySelector<HTMLButtonElement>(".wm-bronze-key")!;
  const recess = stage.querySelector<HTMLElement>(".wm-recess")!;
  const recessClue = stage.querySelector<HTMLButtonElement>(".wm-recess-clue")!;
  const mirrorToggle = stage.querySelector<HTMLButtonElement>(".wm-mirror-toggle")!;
  const portalEnter = stage.querySelector<HTMLButtonElement>(".wm-portal-enter")!;
  const pocket = stage.querySelector<HTMLButtonElement>(".wm-coat-pocket")!;
  const note = stage.querySelector<HTMLDialogElement>(".wm-pocket-note")!;
  const noteClose = stage.querySelector<HTMLButtonElement>(".wm-note-close")!;
  const back = stage.querySelector<HTMLButtonElement>(".wm-back-curio")!;
  const status = stage.querySelector<HTMLElement>(".wm-status")!;
  const warning = stage.querySelector<HTMLElement>(".wm-warning")!;
  const details = stage.querySelector<HTMLButtonElement>(".wm-detail-toggle")!;
  const help = stage.querySelector<HTMLElement>(".wm-controls-help")!;
  const dialButtons = Array.from(stage.querySelectorAll<HTMLButtonElement>(".wm-dial-zone"));
  let dials = initialDials;
  const positions = [...initialDials];
  const targets = [...initialDials];
  const velocities = [0, 0, 0, 0];
  let mirrorClarity = !hasBronzeKey && isWardrobeMirrorSolved(initialDials) ? 1 : 0;
  let portalClarity = hasBronzeKey && isMirrorWorldTuned(initialDials) ? 1 : 0;
  let latchProgress = !hasBronzeKey && isWardrobeMirrorSolved(initialDials) ? 1 : portalClarity;
  const litGears = [0, 0, 0, 0];
  let closed = false;
  let releasing = false;
  let leaving = false;
  let mirrorRaised = !hasBronzeKey || startRaised || !isWardrobeMirrorSolved(initialDials);
  let recessClueSeen = options.recessClueSeen;
  recess.inert = true;
  let dustCleared = false;
  let portalReady = hasBronzeKey && isMirrorWorldTuned(initialDials);
  let raf = 0;
  let enterTimer = 0;
  let leaveTimer = 0;
  let pauseTimer = 0;
  let mirrorSlide = mirrorRaised ? 0 : 1;
  let mirrorSlideTarget = mirrorSlide;
  let mirrorMoving = false;
  let unlockUntil = 0;
  let impactAt = 0;
  let lastTooth = Math.floor(mirrorSlide * 8);
  let toggleGlow = 0;
  const toggleLabel = mirrorToggle.querySelector("span")!;
  let lastFrame = performance.now();
  let lastScratch = 0;
  let audio: AudioContext | null = null;
  let audioBlocked = false;
  let noise: AudioBuffer;
  const sharpMemory = document.createElement("canvas");
  sharpMemory.width = MIRROR_W;
  sharpMemory.height = MIRROR_H;
  const veiledMemory = document.createElement("canvas");
  veiledMemory.width = MIRROR_W;
  veiledMemory.height = MIRROR_H;
  const portalMemory = document.createElement("canvas");
  portalMemory.width = MIRROR_W;
  portalMemory.height = MIRROR_H;
  let hasPortalMemory = false;
  const agedSymbols = document.createElement("canvas");
  agedSymbols.width = 1536;
  agedSymbols.height = 1024;
  let bronzePattern: CanvasPattern | null = null;
  let symbolsReady = false;

  const symbolsImage = new Image();
  symbolsImage.onload = () => {
    const actx = agedSymbols.getContext("2d")!;
    actx.filter = "saturate(0.52) brightness(0.72) contrast(1.14) sepia(0.24)";
    actx.drawImage(symbolsImage, 0, 0);
    actx.filter = "none";
    actx.fillStyle = "rgba(26, 16, 7, 0.16)";
    actx.fillRect(0, 0, 1536, 1024);
    symbolsReady = true;
    const patch = document.createElement("canvas");
    patch.width = 96;
    patch.height = 96;
    patch.getContext("2d")!.drawImage(agedSymbols, 448, 448, 96, 96, 0, 0, 96, 96);
    bronzePattern = brass.createPattern(patch, "repeat");
  };
  symbolsImage.src = "/ui/wardrobe-brass-symbols.webp";

  const paintedGlass = document.createElement("canvas");
  paintedGlass.width = MIRROR_W;
  paintedGlass.height = MIRROR_H;
  let hasPaintedGlass = false;

  function paintDustBase(stageImg?: HTMLImageElement): void {
    dustCtx.globalCompositeOperation = "source-over";
    dustCtx.clearRect(0, 0, MIRROR_W, MIRROR_H);
    if (stageImg) {
      const pctx = paintedGlass.getContext("2d")!;
      pctx.clearRect(0, 0, MIRROR_W, MIRROR_H);
      pctx.drawImage(stageImg, MIRROR_X, MIRROR_Y, MIRROR_W, MIRROR_H, 0, 0, MIRROR_W, MIRROR_H);
      hasPaintedGlass = true;
      dustCtx.drawImage(paintedGlass, 0, 0);
    } else {
      const base = dustCtx.createRadialGradient(
        MIRROR_W * 0.56,
        MIRROR_H * 0.34,
        MIRROR_W * 0.08,
        MIRROR_W * 0.48,
        MIRROR_H * 0.54,
        MIRROR_H * 0.58,
      );
      base.addColorStop(0, "#515f5a");
      base.addColorStop(0.55, "#333c39");
      base.addColorStop(1, "#181d1b");
      dustCtx.fillStyle = base;
      dustCtx.fillRect(0, 0, MIRROR_W, MIRROR_H);
    }
    dustCtx.save();
    // Delicate antique mercury dust & silvering oxidation around oval rim
    dustCtx.globalAlpha = 0.12;
    for (let x = 18; x < MIRROR_W - 18; x += 22) {
      const h = 60 + ((x * 53) % 160);
      const y = (x * 97) % (MIRROR_H - h);
      const streak = dustCtx.createLinearGradient(0, y, 0, y + h);
      streak.addColorStop(0, "#cfd5cf00");
      streak.addColorStop(0.45, "#cfd5cf55");
      streak.addColorStop(1, "#cfd5cf00");
      dustCtx.fillStyle = streak;
      dustCtx.fillRect(x, y, 1.5, h);
    }
    dustCtx.translate(MIRROR_W * 0.5, MIRROR_H * 0.5);
    dustCtx.scale(MIRROR_W * 0.5, MIRROR_H * 0.5);
    const ovalFoxing = dustCtx.createRadialGradient(0, 0, 0.56, 0, 0, 1.04);
    ovalFoxing.addColorStop(0, "#0b100e00");
    ovalFoxing.addColorStop(0.76, "#11161452");
    ovalFoxing.addColorStop(1, "#070908e4");
    dustCtx.globalAlpha = 1;
    dustCtx.fillStyle = ovalFoxing;
    dustCtx.fillRect(-1, -1, 2, 2);
    dustCtx.restore();
  }

  paintDustBase();
  let initialDust = 1;
  function dustAmount(): number {
    const data = dustCtx.getImageData(0, 0, MIRROR_W, MIRROR_H).data;
    let amount = 0;
    for (let i = 3; i < data.length; i += 64) amount += data[i]!;
    return amount;
  }
  initialDust = dustAmount();

  const stageImage = new Image();
  stageImage.onload = () => {
    if (!dustCleared && wipeDistance === 0) {
      paintDustBase(stageImage);
      initialDust = dustAmount();
    }
  };
  stageImage.src = "/ui/wardrobe-mirror-stage.webp";

  // 首次手势才创建音频；浏览器限制声音时只跳过声音，不改变机关进度。
  function sound(kind: "dust" | "gear" | "latch" | "slide" | "portal" | "ratchet" | "impact"): void {
    if (audioBlocked || options.isMuted() || document.hidden) return;
    try {
      if (!audio) {
        audio = new AudioContext();
        noise = audio.createBuffer(1, audio.sampleRate * 1.2, audio.sampleRate);
        const samples = noise.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      }
      if (audio.state === "suspended") void audio.resume().catch(() => { audioBlocked = true; });
      if (audio.state !== "running") return;
      const now = audio.currentTime;
      const duration = kind === "portal" ? 1.5 : kind === "slide" ? 1.35 : kind === "impact" ? .2 : kind === "ratchet" ? .055 : kind === "dust" ? 0.09 : 0.13;
      const gain = audio.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(kind === "portal" ? 0.065 : kind === "impact" ? .075 : kind === "ratchet" ? .038 : kind === "slide" ? .03 : 0.025, now + (kind === "portal" ? 0.04 : 0.012));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      gain.connect(audio.destination);
      if (kind === "portal") {
        for (const [freq, ratio] of [[196, 1], [294, 0.52], [392, 0.28]] as const) {
          const osc = audio.createOscillator();
          const subGain = audio.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(freq, now);
          osc.frequency.exponentialRampToValueAtTime(freq * 0.985, now + duration);
          subGain.gain.value = ratio;
          osc.connect(subGain).connect(gain);
          osc.start(now);
          osc.stop(now + duration);
        }
      } else if (kind === "dust" || kind === "ratchet" || kind === "slide") {
        const source = audio.createBufferSource();
        source.buffer = noise;
        source.loop = kind === "slide";
        const filter = audio.createBiquadFilter();
        filter.type = "bandpass";
        filter.frequency.value = kind === "dust" ? 1800 : kind === "slide" ? 170 : 210;
        filter.Q.value = 0.7;
        source.connect(filter).connect(gain);
        source.start(now);
        source.stop(now + duration);
      } else {
        const source = audio.createOscillator();
        source.type = kind === "impact" ? "sine" : "triangle";
        source.frequency.setValueAtTime(kind === "impact" ? 95 : kind === "latch" ? 1250 : 520, now);
        source.frequency.exponentialRampToValueAtTime(kind === "impact" ? 38 : 160, now + duration);
        source.connect(gain);
        source.start(now);
        source.stop(now + duration);
      }
    } catch {
      audioBlocked = true;
    }
  }

  const portalImage = new Image();
  if (hasBronzeKey) {
    portalImage.onload = () => {
      const pctx = portalMemory.getContext("2d")!;
      drawCover(pctx, portalImage, MIRROR_W, MIRROR_H);
      hasPortalMemory = true;
    };
    portalImage.src = "/scenes/mirror-hallway.webp";
  }

  const memoryImage = new Image();
  memoryImage.onload = () => {
    // 整面镜子统一虚焦，不再通过局部显影透露单枚刻轮是否对齐。
    drawCover(sharpMemory.getContext("2d")!, memoryImage, MIRROR_W, MIRROR_H);
    const ctx = veiledMemory.getContext("2d")!;
    ctx.filter = "blur(6.8px) saturate(.34) brightness(.48)";
    drawCover(ctx, memoryImage, MIRROR_W, MIRROR_H);
    ctx.globalAlpha = 0.32;
    ctx.filter = "blur(3.2px) saturate(.38) brightness(.52)";
    drawCover(ctx, memoryImage, MIRROR_W, MIRROR_H);
    ctx.filter = "none";
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#22292730";
    ctx.fillRect(0, 0, MIRROR_W, MIRROR_H);
  };
  memoryImage.src = "/ui/wardrobe-mirror-memory.webp";

  const brush = document.createElement("canvas");
  brush.width = 96;
  brush.height = 56;
  const brushCtx = brush.getContext("2d")!;
  for (const [bx, by, rx, ry, alpha] of [
    [48, 28, 42, 18, 0.92],
    [40, 21, 34, 11, 0.72],
    [56, 35, 32, 10, 0.68],
  ] as const) {
    brushCtx.save();
    brushCtx.translate(bx, by);
    brushCtx.scale(rx, ry);
    const feather = brushCtx.createRadialGradient(0, 0, 0.12, 0, 0, 1);
    feather.addColorStop(0, `rgba(0,0,0,${alpha})`);
    feather.addColorStop(1, "rgba(0,0,0,0)");
    brushCtx.fillStyle = feather;
    brushCtx.beginPath();
    brushCtx.arc(0, 0, 1, 0, Math.PI * 2);
    brushCtx.fill();
    brushCtx.restore();
  }

  function clearDust(): void {
    if (dustCleared) return;
    dustCleared = true;
    stage.classList.add("wm-dust-cleared");
    if (document.activeElement === wipe) dialButtons[0]!.focus({ preventScroll: true });
    wipe.disabled = true;
    status.textContent = "浮灰散开，镜里的旧夜仍不甚分明。";
  }

  let wiping: number | null = null;
  let lastWipe = { x: 0, y: 0 };
  let wipeDistance = 0;
  function wipePoint(event: PointerEvent): { x: number; y: number } {
    const rect = dust.getBoundingClientRect();
    return { x: (event.clientX - rect.left) / rect.width * MIRROR_W, y: (event.clientY - rect.top) / rect.height * MIRROR_H };
  }
  function brushBetween(from: { x: number; y: number }, to: { x: number; y: number }): void {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const distance = Math.hypot(dx, dy);
    const angle = distance > 0.5 ? Math.atan2(dy, dx) : -0.35;
    const steps = Math.max(1, Math.ceil(distance / 8));
    dustCtx.globalCompositeOperation = "destination-out";
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      dustCtx.save();
      dustCtx.translate(from.x + dx * t, from.y + dy * t);
      dustCtx.rotate(angle);
      dustCtx.drawImage(brush, -48, -28);
      dustCtx.restore();
    }
    dustCtx.globalCompositeOperation = "source-over";
    if (performance.now() - lastScratch > 85) {
      sound("dust");
      lastScratch = performance.now();
    }
  }
  wipe.addEventListener("pointerdown", event => {
    if (event.button !== 0 || wiping !== null) return;
    wiping = event.pointerId;
    wipeDistance = 0;
    lastWipe = wipePoint(event);
    wipe.setPointerCapture(event.pointerId);
    brushBetween(lastWipe, lastWipe);
  });
  wipe.addEventListener("pointermove", event => {
    if (event.pointerId !== wiping) return;
    const next = wipePoint(event);
    wipeDistance += Math.hypot(next.x - lastWipe.x, next.y - lastWipe.y);
    brushBetween(lastWipe, next);
    lastWipe = next;
    if (dustAmount() <= initialDust * 0.6) clearDust();
  });
  wipe.addEventListener("pointerup", event => {
    if (event.pointerId !== wiping) return;
    wiping = null;
    if (wipeDistance < 6) clearDust();
  });
  wipe.addEventListener("pointercancel", () => { wiping = null; });
  wipe.addEventListener("click", event => {
    if (event.detail === 0) { sound("dust"); clearDust(); }
  });

  function updateDialLabels(): void {
    dialButtons.forEach((button, i) => {
      const symbol = WARDROBE_SYMBOLS[dials[i]!]!;
      button.setAttribute("aria-label", `第${i + 1}枚黄铜刻轮`);
      button.setAttribute("aria-valuenow", String(dials[i]));
      button.setAttribute("aria-valuetext", symbol.label);
      button.title = `${symbol.label} · 上拨 / 下拨`;
    });
  }

  function finishMirrorTravel(): void {
    mirrorMoving = false;
    mirrorToggle.disabled = false;
    pane.inert = !mirrorRaised;
    recess.inert = mirrorRaised;
    recessClue.hidden = !hasBronzeKey || mirrorRaised;
    stage.classList.toggle("wm-recess-revealed", !mirrorRaised);
    dialButtons.forEach(button => { button.disabled = !mirrorRaised || releasing; });
    toggleLabel.textContent = mirrorRaised ? "拉下铜栓 · 露出暗槽" : "推上铜栓 · 升起银镜";
    mirrorToggle.setAttribute("aria-label", toggleLabel.textContent);
    syncPortalState(false);
    if (!mirrorRaised && !hasBronzeKey) {
      key.disabled = false;
      status.textContent = "暗槽里悬着一把古铜色钥匙。";
      if (!note.open) key.focus({ preventScroll: true });
    } else {
      status.textContent = mirrorRaised ? "银镜在上端卡位落稳，铜轮仍能转动。" : "银镜降下，胡桃木背板上的旧刀痕露了出来。";
      if (!note.open) mirrorToggle.focus({ preventScroll: true });
    }
  }

  function moveMirror(target: 0 | 1): void {
    mirrorRaised = target === 0;
    mirrorSlideTarget = target;
    mirrorMoving = true;
    unlockUntil = performance.now() + 50;
    impactAt = 0;
    lastTooth = Math.floor(mirrorSlide * 8);
    mirrorToggle.disabled = true;
    if (!note.open) back.focus({ preventScroll: true });
    dialButtons.forEach(button => { button.disabled = true; });
    pane.inert = true;
    recess.inert = true;
    recessClue.hidden = true;
    key.disabled = true;
    syncPortalState(false);
    sound("ratchet");
    if (!reducedMotion) sound("slide");
    if (reducedMotion) {
      mirrorSlide = target;
      sound("impact");
      pane.style.transform = `translate3d(0, ${mirrorSlide * 102}%, 0)`;
      finishMirrorTravel();
    }
  }

  function lowerMirror(): void {
    releasing = true;
    clearDust();
    dialButtons.forEach(button => { button.disabled = true; });
    if (!note.open) back.focus({ preventScroll: true });
    status.textContent = "四枚卡舌同时落稳，旧夜浮现。";
    pauseTimer = window.setTimeout(() => moveMirror(1), reducedMotion ? 0 : 650);
  }

  function raiseMirror(): void {
    if (mirrorRaised || mirrorMoving) return;
    clearDust();
    moveMirror(0);
  }

  function updateMirrorTravel(now: number, dt: number): void {
    let rattleX = 0;
    let slideY = mirrorSlide * 102;
    if (mirrorMoving) {
      if (now < unlockUntil) {
        rattleX = Math.sin(now * .16) * .6;
      } else if (!impactAt) {
        const direction = mirrorSlideTarget === 1 ? 1 : -1;
        const speed = .38 + .62 * Math.pow(Math.abs(Math.sin(mirrorSlide * Math.PI * 8)), .7);
        const next = mirrorSlide + direction * dt * speed * 1.15;
        mirrorSlide = direction > 0 ? Math.min(1, next) : Math.max(0, next);
        const tooth = Math.floor(mirrorSlide * 8);
        if (tooth !== lastTooth) { sound("ratchet"); lastTooth = tooth; }
        rattleX = Math.sin(now * .12) * .6;
        slideY = mirrorSlide * 102;
        if (mirrorSlide === mirrorSlideTarget) { impactAt = now; sound("impact"); }
      } else {
        const t = (now - impactAt) / 1000;
        const direction = mirrorSlideTarget === 1 ? 1 : -1;
        slideY += direction * Math.sin(t * 48) * Math.exp(-t * 20) * 2.3;
        rattleX = Math.sin(t * 70) * Math.exp(-t * 24) * .6;
        if (t >= .18) finishMirrorTravel();
      }
    }
    pane.style.transform = `translate3d(${rattleX.toFixed(3)}px, ${slideY.toFixed(3)}%, 0)`;
  }

  function syncPortalState(triggeredNow: boolean): void {
    const tuned = hasBronzeKey && mirrorRaised && !mirrorMoving && isMirrorWorldTuned(dials);
    portalReady = tuned;
    portalEnter.hidden = !tuned;
    stage.classList.toggle("wm-portal-ready", tuned);
    if (tuned && triggeredNow) {
      sound("portal");
      status.textContent = "黄铜低鸣，银镜里荡开暖琥珀色涟漪——镜面已通向那一夜。";
    }
  }

  function turn(index: number, delta: 1 | -1): void {
    if (releasing || mirrorMoving || !mirrorRaised) return;
    clearDust();
    const before = dials;
    const result = onTurn(index, delta);
    dials = result.dials;
    for (const coupled of DIAL_COUPLINGS[index]!) {
      if (dials[coupled] !== before[coupled]) {
        targets[coupled]! += delta;
        litGears[coupled] = 1;
      }
    }
    sound("gear");
    updateDialLabels();
    warning.hidden = !result.warning;
    warning.textContent = result.warning || "";
    if (hasBronzeKey) {
      const matchedPortal = dials.filter((value, i) => value === MIRROR_WORLD_DIALS[i]).length;
      if (matchedPortal === 4) {
        syncPortalState(true);
      } else {
        syncPortalState(false);
        status.textContent = matchedPortal === 3
          ? "银镜微微发热，镜面深处仿佛有烛火与远厅的回声将要浮现。"
          : "铜齿咬合轻响，相邻刻轮随之一同转动。";
      }
      return;
    }
    const matched = dials.filter((value, i) => value === TARGET_WARDROBE_DIALS[i]).length;
    status.textContent = matched === 4 ? "四枚卡舌同时落稳，旧夜浮现。"
      : matched === 3 ? "镜面深处微微一震，似乎只差最后一点契合。"
      : "铜齿咬合轻响，相邻刻轮随之一同转动。";
    if (matched === 4) {
      sound("latch");
      lowerMirror();
    }
  }

  dialButtons.forEach((button, index) => {
    let pointer: number | null = null;
    let anchorY = 0;
    let dragged = false;
    button.addEventListener("pointerdown", event => {
      if (event.button !== 0 || pointer !== null) return;
      pointer = event.pointerId;
      anchorY = event.clientY;
      dragged = false;
      button.setPointerCapture(pointer);
      button.focus({ preventScroll: true });
    });
    button.addEventListener("pointermove", event => {
      if (event.pointerId !== pointer) return;
      const steps = Math.trunc((event.clientY - anchorY) / 22);
      if (steps === 0) return;
      dragged = true;
      anchorY += steps * 22;
      for (let i = 0; i < Math.abs(steps); i++) turn(index, steps > 0 ? 1 : -1);
    });
    button.addEventListener("pointerup", () => { pointer = null; });
    button.addEventListener("pointercancel", () => { pointer = null; dragged = true; });
    button.addEventListener("click", event => {
      if (dragged && event.detail !== 0) { dragged = false; return; }
      const rect = button.getBoundingClientRect();
      turn(index, event.detail === 0 || event.clientY >= rect.top + rect.height / 2 ? 1 : -1);
    });
    button.addEventListener("wheel", event => {
      event.preventDefault();
      if (event.deltaY !== 0) turn(index, event.deltaY > 0 ? 1 : -1);
    }, { passive: false });
  });

  function drawBrass(): void {
    brass.clearRect(0, 0, 1536, 1024);
    brass.save();
    brass.beginPath();
    brass.rect(944, 754, 278, 100);
    brass.clip();

    // Oiled wrought-iron drive axle inside the compact recessed plinth slot
    const shaft = brass.createLinearGradient(0, DIAL_Y - 2.5, 0, DIAL_Y + 2.5);
    shaft.addColorStop(0, "#4f473e");
    shaft.addColorStop(0.45, "#262019");
    shaft.addColorStop(1, "#090705");
    brass.fillStyle = shaft;
    brass.fillRect(966, DIAL_Y - 2.5, 234, 5);

    for (let i = 0; i < 3; i++) {
      drawGear(brass, DIAL_X[i]! + 30, -((positions[i]! + positions[i + 1]!) * 0.5) * Math.PI / 3,
        Math.max(litGears[i]!, litGears[i + 1]!), bronzePattern);
    }

    const halfW = DIAL_W * 0.5;
    const halfH = DIAL_H * 0.5;
    const dialTop = DIAL_Y - halfH;
    const winXOff = halfW - 3;
    const winW = DIAL_W - 6;
    const winH = DIAL_H - 6;
    const winTop = DIAL_Y - winH * 0.5;

    DIAL_X.forEach((x, i) => {
      const p = positions[i]!;
      const seated = latchProgress;

      // 1. Half-size matte oxidized bronze dial casing with darkened corner rivets
      brass.save();
      brass.shadowColor = "rgba(3, 2, 1, 0.92)";
      brass.shadowBlur = 6;
      brass.shadowOffsetX = 1.5;
      brass.shadowOffsetY = 3;
      brass.fillStyle = bronzePattern ?? "#352817";
      brass.beginPath();
      brass.roundRect(x - halfW, dialTop, DIAL_W, DIAL_H, 2.5);
      brass.fill();
      brass.shadowBlur = 0;
      brass.shadowOffsetX = 0;
      brass.shadowOffsetY = 0;

      const bezelGrad = brass.createLinearGradient(x - halfW, dialTop, x + halfW, dialTop + DIAL_H);
      bezelGrad.addColorStop(0, `rgba(176, 142, 92, ${0.26 + seated * 0.18})`);
      bezelGrad.addColorStop(0.5, "rgba(48, 34, 18, 0.16)");
      bezelGrad.addColorStop(1, "rgba(7, 5, 3, 0.76)");
      brass.fillStyle = bezelGrad;
      brass.beginPath();
      brass.roundRect(x - halfW, dialTop, DIAL_W, DIAL_H, 2.5);
      brass.fill();
      brass.strokeStyle = `rgba(166, 134, 86, ${0.32 + seated * 0.24})`;
      brass.lineWidth = 1;
      brass.stroke();

      for (const [rx, ry] of [[-halfW + 2.2, dialTop + 2.2], [halfW - 2.2, dialTop + 2.2], [-halfW + 2.2, dialTop + DIAL_H - 2.2], [halfW - 2.2, dialTop + DIAL_H - 2.2]] as const) {
        brass.fillStyle = "#100b06";
        brass.beginPath();
        brass.arc(x + rx, ry, 1.2, 0, Math.PI * 2);
        brass.fill();
      }

      brass.fillStyle = "#0b0805";
      brass.fillRect(x - winXOff, winTop, winW, winH);

      // 2. Half-size weathered drum relief & darkened 3px knurled edge strips
      brass.save();
      brass.beginPath();
      brass.rect(x - winXOff + 0.5, winTop + 0.5, winW - 1, winH - 1);
      brass.clip();

      brass.fillStyle = bronzePattern ?? "#3a2c19";
      brass.fillRect(x - winXOff, winTop, winW, winH);

      if (symbolsReady) {
        for (let slot = Math.floor(p) - 1; slot <= Math.ceil(p) + 1; slot++) {
          const offset = slot - p;
          if (Math.abs(offset) > 1.25) continue;
          const symbol = WARDROBE_SYMBOLS[((slot % SYMBOL_COUNT) + SYMBOL_COUNT) % SYMBOL_COUNT]!;
          const crop = SYMBOL_CROPS[symbol.id];
          const vScale = Math.max(0.32, Math.cos(offset * 0.96));
          const dw = 34;
          const dh = 34 * vScale;
          const dy = DIAL_Y + offset * 28 - dh * 0.5;
          brass.save();
          brass.globalAlpha = Math.max(0.28, 1 - Math.abs(offset) * 0.55);
          brass.drawImage(
            agedSymbols,
            crop.cx - crop.s * 0.5,
            crop.cy - crop.s * 0.5,
            crop.s,
            crop.s,
            x - dw * 0.5,
            dy,
            dw,
            dh,
          );
          brass.restore();
        }
      }

      for (const sideX of [x - winXOff + 0.5, x + winXOff - 3.5]) {
        const rimBase = brass.createLinearGradient(0, winTop, 0, winTop + winH);
        rimBase.addColorStop(0, "#120d07");
        rimBase.addColorStop(0.32, "#4c3b22");
        rimBase.addColorStop(0.5, "#6e5633");
        rimBase.addColorStop(0.75, "#3d2f1a");
        rimBase.addColorStop(1, "#0f0a05");
        brass.fillStyle = rimBase;
        brass.fillRect(sideX, winTop, 3, winH);

        const drift = ((p * 6) % 5 + 5) % 5;
        for (let y = winTop - drift; y < winTop + winH + 2; y += 5) {
          brass.fillStyle = "#0c0905d8";
          brass.fillRect(sideX, y, 3, 2);
          brass.fillStyle = "#8d744d38";
          brass.fillRect(sideX, y + 2, 3, 0.8);
        }
      }

      const cylShade = brass.createLinearGradient(0, winTop, 0, winTop + winH);
      cylShade.addColorStop(0, "rgba(5, 4, 2, 0.94)");
      cylShade.addColorStop(0.22, "rgba(7, 5, 3, 0.45)");
      cylShade.addColorStop(0.48, `rgba(164, 138, 92, ${0.04 + seated * 0.06})`);
      cylShade.addColorStop(0.8, "rgba(7, 5, 3, 0.52)");
      cylShade.addColorStop(1, "rgba(5, 4, 2, 0.95)");
      brass.fillStyle = cylShade;
      brass.fillRect(x - winXOff, winTop, winW, winH);

      const sideAo = brass.createLinearGradient(x - winXOff + 3.5, 0, x + winXOff - 3.5, 0);
      sideAo.addColorStop(0, "rgba(5, 4, 2, 0.7)");
      sideAo.addColorStop(0.16, "rgba(5, 4, 2, 0)");
      sideAo.addColorStop(0.84, "rgba(5, 4, 2, 0)");
      sideAo.addColorStop(1, "rgba(5, 4, 2, 0.72)");
      brass.fillStyle = sideAo;
      brass.fillRect(x - winXOff + 3.5, winTop, winW - 7, winH);

      brass.strokeStyle = "#100c07";
      brass.lineWidth = 1;
      for (const divX of [x - winXOff + 3.5, x + winXOff - 3.5]) {
        brass.beginPath();
        brass.moveTo(divX, winTop);
        brass.lineTo(divX, winTop + winH);
        brass.stroke();
      }
      brass.restore();
      brass.restore();

      // 3. Compact tarnished bronze keeper lug & oxidized plunger pin embedded into upper plinth collar
      const pinTop = 770 + latchProgress * 5;
      brass.save();
      brass.fillStyle = bronzePattern ?? "#362918";
      brass.strokeStyle = "#7a633f66";
      brass.lineWidth = 0.8;
      brass.beginPath();
      brass.roundRect(x - 8, 768, 16, 8, 1.5);
      brass.fill();
      brass.stroke();
      for (const rx of [x - 5.8, x + 5.8]) {
        brass.fillStyle = "#120d07";
        brass.beginPath();
        brass.arc(rx, 772, 0.9, 0, Math.PI * 2);
        brass.fill();
      }

      const boltGrad = brass.createLinearGradient(x - 4, 0, x + 4, 0);
      boltGrad.addColorStop(0, "#2a1f11");
      boltGrad.addColorStop(0.4, "#7a633d");
      boltGrad.addColorStop(0.75, "#4c3b22");
      boltGrad.addColorStop(1, "#1c140b");
      brass.fillStyle = boltGrad;
      brass.shadowColor = seated > 0.2 ? "rgba(168, 134, 78, 0.36)" : "rgba(4, 3, 2, 0.85)";
      brass.shadowBlur = 3 + seated * 4;
      brass.beginPath();
      brass.roundRect(x - 4, pinTop, 8, 9, 1.5);
      brass.fill();
      brass.strokeStyle = seated > 0.5 ? "#a78c5d99" : "#6b553488";
      brass.lineWidth = 0.8;
      brass.stroke();
      brass.restore();
    });
    brass.restore();
    if (hasBronzeKey) {
      brass.save();
      brass.translate(1266, 408);
      brass.shadowColor = "#070503e8";
      brass.shadowBlur = 5;
      brass.shadowOffsetY = 3;
      brass.fillStyle = bronzePattern ?? "#42331e";
      brass.beginPath();
      brass.roundRect(-20, 0, 40, 128, 7);
      brass.fill();
      const rim = brass.createLinearGradient(-20, 0, 20, 0);
      rim.addColorStop(0, "#1b140d");
      rim.addColorStop(.2, "#92784b");
      rim.addColorStop(.5, "#302418");
      rim.addColorStop(.85, "#6b5635");
      rim.addColorStop(1, "#160f09");
      brass.fillStyle = rim;
      brass.globalAlpha = .63;
      brass.fill();
      brass.globalAlpha = 1;
      brass.shadowBlur = 0;
      brass.shadowOffsetY = 0;
      brass.lineWidth = 1;
      brass.strokeStyle = "#9e81514a";
      brass.stroke();
      brass.fillStyle = "#0c0906";
      brass.fillRect(-5, 15, 10, 98);
      brass.strokeStyle = "#6c5530";
      for (let y = 18; y <= 111; y += 12) {
        brass.beginPath();
        brass.moveTo(-5, y); brass.lineTo(-9, y + 3);
        brass.moveTo(5, y); brass.lineTo(9, y + 3);
        brass.stroke();
      }
      for (const x of [-13, 13]) for (const y of [8, 120]) {
        brass.beginPath(); brass.arc(x, y, 2.4, 0, Math.PI * 2);
        brass.fillStyle = "#21190f"; brass.fill();
        brass.strokeStyle = "#70593688"; brass.stroke();
        brass.strokeStyle = "#0e0a06";
        brass.beginPath(); brass.moveTo(x - 1.3, y + .5); brass.lineTo(x + 1.3, y - .5); brass.stroke();
      }
      const handleY = 23 + mirrorSlide * 82;
      brass.shadowBlur = 7 + toggleGlow * 5;
      brass.shadowOffsetY = 3;
      brass.shadowColor = toggleGlow ? "#b28b4259" : "#050302e8";
      brass.fillStyle = bronzePattern ?? "#66502d";
      brass.beginPath(); brass.arc(0, handleY, 15, 0, Math.PI * 2); brass.fill();
      const handle = brass.createRadialGradient(-5, handleY - 6, 1, 0, handleY, 16);
      handle.addColorStop(0, `rgba(184, 151, 92, ${.48 + toggleGlow * .2})`);
      handle.addColorStop(.53, "#5a452965");
      handle.addColorStop(.8, "#23190fc9");
      handle.addColorStop(1, "#0c0805");
      brass.fillStyle = handle; brass.fill();
      brass.shadowBlur = 0; brass.shadowOffsetY = 0;
      brass.strokeStyle = toggleGlow ? "#b89a62b0" : "#87704788";
      brass.lineWidth = 1.3; brass.stroke();
      brass.beginPath(); brass.arc(0, handleY, 10, 0, Math.PI * 2);
      brass.strokeStyle = "#a68a555c"; brass.stroke();
      brass.beginPath(); brass.arc(-3, handleY - 3, 6, Math.PI * 1.08, Math.PI * 1.75);
      brass.strokeStyle = "#d5bd8052"; brass.stroke();
      brass.restore();
    }
  }

  function glow(x: number, y: number, radius: number, color: string, strength: number): void {
    const gradient = memoryCtx.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, "#0000");
    memoryCtx.globalAlpha = strength;
    memoryCtx.fillStyle = gradient;
    memoryCtx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  function drawMemory(time: number): void {
    memoryCtx.globalAlpha = 1;
    memoryCtx.globalCompositeOperation = "source-over";
    memoryCtx.fillStyle = "#121817";
    memoryCtx.fillRect(0, 0, MIRROR_W, MIRROR_H);
    memoryCtx.save();
    memoryCtx.globalCompositeOperation = "lighter";
    memoryCtx.globalAlpha = (1 - mirrorClarity) * (1 - portalClarity * 0.85);
    memoryCtx.drawImage(veiledMemory, 0, 0);
    memoryCtx.globalAlpha = mirrorClarity * (1 - portalClarity);
    memoryCtx.drawImage(sharpMemory, 0, 0);
    memoryCtx.restore();

    if (portalClarity > 0.01) {
      memoryCtx.save();
      if (hasPortalMemory) {
        memoryCtx.globalAlpha = portalClarity;
        memoryCtx.drawImage(portalMemory, 0, 0);
      }
      const portalTint = memoryCtx.createRadialGradient(
        MIRROR_W * 0.5, MIRROR_H * 0.52, MIRROR_W * 0.08,
        MIRROR_W * 0.5, MIRROR_H * 0.52, MIRROR_H * 0.56,
      );
      portalTint.addColorStop(0, `rgba(244, 198, 126, ${0.26 * portalClarity})`);
      portalTint.addColorStop(0.6, `rgba(180, 126, 62, ${0.14 * portalClarity})`);
      portalTint.addColorStop(1, `rgba(18, 24, 24, ${0.42 * portalClarity})`);
      memoryCtx.fillStyle = portalTint;
      memoryCtx.fillRect(0, 0, MIRROR_W, MIRROR_H);
      if (!reducedMotion) {
        for (let ring = 0; ring < 3; ring++) {
          const phase = ((time * 0.38 + ring / 3) % 1);
          const rx = (0.14 + phase * 0.44) * MIRROR_W;
          const ry = (0.14 + phase * 0.44) * MIRROR_H;
          memoryCtx.strokeStyle = `rgba(242, 214, 162, ${(1 - phase) * 0.42 * portalClarity})`;
          memoryCtx.lineWidth = 1.4;
          memoryCtx.beginPath();
          memoryCtx.ellipse(MIRROR_W * 0.5, MIRROR_H * 0.52, rx, ry, 0, 0, Math.PI * 2);
          memoryCtx.stroke();
        }
      }
      memoryCtx.restore();
    }

    // Subtle painted antique mercury glass haze over still-defocused clues
    if (hasPaintedGlass) {
      memoryCtx.save();
      memoryCtx.globalAlpha = (1 - mirrorClarity) * 0.24;
      memoryCtx.drawImage(paintedGlass, 0, 0);
      memoryCtx.restore();
    }

    memoryCtx.save();
    memoryCtx.save();
    memoryCtx.translate(MIRROR_W * 0.5, MIRROR_H * 0.5);
    memoryCtx.scale(MIRROR_W * 0.5, MIRROR_H * 0.5);
    const borderPatina = memoryCtx.createRadialGradient(0, 0, 0.62, 0, 0, 1.0);
    borderPatina.addColorStop(0, "#0b100e00");
    borderPatina.addColorStop(0.82, "#131b182e");
    borderPatina.addColorStop(1, "#141d1a7a");
    memoryCtx.fillStyle = borderPatina;
    memoryCtx.fillRect(-1, -1, 2, 2);
    memoryCtx.restore();

    const sheen = memoryCtx.createLinearGradient(0, 0, MIRROR_W, MIRROR_H * 0.72);
    sheen.addColorStop(0.28, "#b7c8c200");
    sheen.addColorStop(0.45, "#d8e6e012");
    sheen.addColorStop(0.56, "#b7c8c200");
    memoryCtx.fillStyle = sheen;
    memoryCtx.fillRect(0, 0, MIRROR_W, MIRROR_H);
    memoryCtx.restore();
    if (reducedMotion) return;
    memoryCtx.save();
    memoryCtx.globalCompositeOperation = "screen";
    memoryCtx.fillStyle = "#d7e3df";
    for (let i = 0; i < 16; i++) {
      const x = (0.14 + ((i * 0.131 + time * 0.004) % 0.30)) * MIRROR_W;
      const y = (0.14 + ((i * 0.071 + time * 0.022) % 0.30)) * MIRROR_H;
      memoryCtx.globalAlpha = mirrorClarity * (0.08 + (i % 3) * 0.035);
      memoryCtx.fillRect(x, y, 0.8, 1.6);
    }
    glow(0.041 * MIRROR_W, 0.627 * MIRROR_H, 22, "#d2a15d", mirrorClarity * (0.085 + Math.sin(time * 3.7) * 0.025));
    glow(0.963 * MIRROR_W, 0.585 * MIRROR_H, 24, "#c89653", mirrorClarity * (0.075 + Math.sin(time * 2.3) * 0.02));
    memoryCtx.globalAlpha = mirrorClarity * Math.max(0, Math.sin(time * 0.85)) * 0.16;
    memoryCtx.strokeStyle = "#c4d6db";
    memoryCtx.lineWidth = 0.7;
    memoryCtx.beginPath();
    memoryCtx.ellipse(0.830 * MIRROR_W, 0.663 * MIRROR_H, 6 + Math.sin(time) * 1.4, 1.3, 0, 0, Math.PI * 2);
    memoryCtx.stroke();
    glow(0.492 * MIRROR_W, 0.386 * MIRROR_H, 5, "#e9c078", mirrorClarity * (0.15 + Math.sin(time * 1.6) * 0.08));
    memoryCtx.restore();
  }

  function animate(now: number): void {
    const dt = Math.min(64, now - lastFrame) / 1000;
    lastFrame = now;
    if (document.hidden) { raf = requestAnimationFrame(animate); return; }
    updateMirrorTravel(now, dt);
    for (let i = 0; i < 4; i++) {
      if (reducedMotion) positions[i] = targets[i]!;
      else {
        velocities[i]! += (targets[i]! - positions[i]!) * 125 * dt;
        velocities[i]! *= Math.exp(-19 * dt);
        positions[i]! += velocities[i]! * dt;
      }
      litGears[i]! *= Math.exp(-dt * 3);
    }
    const matchedCount = dials.filter((value, i) => value === TARGET_WARDROBE_DIALS[i]).length;
    const portalCount = hasBronzeKey ? dials.filter((value, i) => value === MIRROR_WORLD_DIALS[i]).length : 0;
    const clarityTarget = hasBronzeKey ? (portalCount === 3 ? 0.28 : 0.14) : matchedCount === 4 ? 1 : matchedCount === 3 ? 0.26 : 0;
    const portalTarget = hasBronzeKey && mirrorRaised ? (portalCount === 4 ? 1 : portalCount === 3 ? 0.22 : 0) : 0;
    const latchTarget = hasBronzeKey ? (portalCount === 4 ? 1 : 0) : matchedCount === 4 ? 1 : 0;
    const blend = reducedMotion ? 1 : 1 - Math.exp(-dt * 7);
    mirrorClarity += (clarityTarget - mirrorClarity) * blend;
    portalClarity += (portalTarget - portalClarity) * blend;
    latchProgress += (latchTarget - latchProgress) * blend;
    drawBrass();
    drawMemory(now / 1000);
    raf = requestAnimationFrame(animate);
  }

  function closeNote(): void {
    note.close();
    pocket.focus({ preventScroll: true });
  }
  pocket.addEventListener("click", () => {
    note.showModal();
    noteClose.focus({ preventScroll: true });
  });
  noteClose.addEventListener("click", closeNote);
  note.addEventListener("click", event => { if (event.target === note) closeNote(); });
  note.addEventListener("cancel", event => { event.preventDefault(); closeNote(); });
  details.addEventListener("click", () => {
    help.hidden = !help.hidden;
    details.setAttribute("aria-expanded", String(!help.hidden));
  });
  key.addEventListener("click", () => {
    key.disabled = true;
    destroy();
    onSolved();
  });
  recessClue.addEventListener("click", () => {
    if (!recessClueSeen) options.onInspectRecessClue?.();
    recessClueSeen = true;

    status.textContent = "胡桃木背板上留着四道很浅的旧刀痕，由上至下像匆匆记下的几幕旧事，几乎融在木纹里。";
  });
  mirrorToggle.addEventListener("pointerenter", () => { toggleGlow = 1; });
  mirrorToggle.addEventListener("pointerleave", () => { toggleGlow = 0; });
  mirrorToggle.addEventListener("focus", () => { toggleGlow = 1; });
  mirrorToggle.addEventListener("blur", () => { toggleGlow = 0; });
  mirrorToggle.addEventListener("click", () => {
    if (mirrorMoving) return;
    if (mirrorRaised) moveMirror(1); else raiseMirror();
  });
  portalEnter.addEventListener("click", () => {
    if (!portalReady) return;
    portalEnter.disabled = true;
    destroy();
    options.onEnterMirror?.();
  });

  function destroy(): void {
    if (closed) return;
    closed = true;
    cancelAnimationFrame(raf);
    window.clearTimeout(enterTimer);
    window.clearTimeout(leaveTimer);
    window.clearTimeout(pauseTimer);
    document.removeEventListener("keydown", onKeyDown, true);
    memoryImage.onload = null;
    portalImage.onload = null;
    stageImage.onload = null;
    symbolsImage.onload = null;
    if (note.open) note.close();
    if (audio) void audio.close().catch(() => {});
    delete shell.dataset.wardrobeStage;
    stage.remove();
    background.forEach(({ element, inert }) => { element.inert = inert; });
  }

  function finishClose(): void {
    if (closed || leaving) return;
    if (reducedMotion) {
      destroy();
      onClose();
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus({ preventScroll: true });
      return;
    }
    leaving = true;
    stage.inert = true;
    window.clearTimeout(enterTimer);
    shell.dataset.wardrobeStage = "leaving";
    leaveTimer = window.setTimeout(() => {
      destroy();
      onClose();
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus({ preventScroll: true });
    }, 400);
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (leaving) { event.preventDefault(); event.stopImmediatePropagation(); return; }
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (note.open) closeNote(); else finishClose();
      return;
    }
    if (note.open) return;
    if (event.key === "Tab") {
      const buttons = Array.from(stage.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"))
        .filter(button => !button.closest("[hidden], [inert], dialog:not([open])"));
      const first = buttons[0]!;
      const last = buttons[buttons.length - 1]!;
      if (event.shiftKey && (document.activeElement === first || document.activeElement === stage)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
      event.stopImmediatePropagation();
      return;
    }
    // 拦截原场景的翻页、数字选项与 H 键；舞台按钮保留原生 Tab / 空格激活。
    const sceneKey = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Enter", " ", "h", "H"].includes(event.key) || /^[1-9]$/.test(event.key);
    if (!sceneKey) return;
    event.stopImmediatePropagation();
    const target = event.target;
    if (target instanceof HTMLButtonElement && target.classList.contains("wm-dial-zone") && !target.disabled
      && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
      event.preventDefault();
      turn(Number(target.dataset.dial), event.key === "ArrowUp" ? -1 : 1);
    } else if (event.key.startsWith("Arrow") || (event.key === " " && !(target instanceof HTMLButtonElement))) {
      event.preventDefault();
    }
  }

  stage.addEventListener("click", event => { event.stopPropagation(); });
  back.addEventListener("click", finishClose);
  document.addEventListener("keydown", onKeyDown, true);
  frame.append(stage);
  if (!reducedMotion) {
    enterTimer = window.setTimeout(() => {
      if (!closed && !leaving) shell.dataset.wardrobeStage = "active";
    }, 620);
  }
  updateDialLabels();
  if (hasBronzeKey) {
    recessClue.hidden = mirrorRaised;
    toggleLabel.textContent = mirrorRaised ? "拉下铜栓 · 露出暗槽" : "推上铜栓 · 升起银镜";
    mirrorToggle.setAttribute("aria-label", toggleLabel.textContent);
    help.textContent = "暗槽四格浅刻留下了另一夜的线索。重新升起老银镜后，可拖动、滚轮或用 ↑ / ↓ 拨动四枚相邻咬合的黄铜刻轮。暖光贯穿银镜时，点击镜面踏入。";

    clearDust();
    if (!mirrorRaised) {
      pane.style.transform = "translate3d(0, 102%, 0)";
      pane.inert = true;
      recess.inert = false;
      stage.classList.add("wm-recess-revealed");
      dialButtons.forEach(button => { button.disabled = true; });
      status.textContent = recessClueSeen ? "暗槽已空，四格浅刻仍在。重新升起老银镜，试着寻找另一夜。" : "暗槽已空，背板留着四格浅刻；细看后可重新升起老银镜。";
      mirrorToggle.focus({ preventScroll: true });
    } else {
      syncPortalState(false);
      status.textContent = portalReady
        ? "暖琥珀色涟漪在银镜里轻轻荡开，点击镜面可踏入那一夜。"
        : "老银镜已升起。对照暗槽四格浅刻，重新拨动黄铜刻轮。";
      (portalReady ? portalEnter : dialButtons[0]!).focus({ preventScroll: true });
    }
  } else {
    status.textContent = "老银镜蒙灰，左面旧大衣衣兜微微鼓起。";
    wipe.focus({ preventScroll: true });
    if (isWardrobeMirrorSolved(dials)) lowerMirror();
  }
  raf = requestAnimationFrame(animate);
  return { destroy };
}
