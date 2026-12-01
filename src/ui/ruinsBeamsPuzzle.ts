import {
  BEAM_CONTACT_X,
  INITIAL_POS,
  LINTEL_MAX_LIFT_DEG,
  beamAction,
  beamLiftRatio,
  canInsertWedge,
  createBeamPuzzle,
  fulcrumGroundY,
  isMoundCleared,
  poleTailAnchor,
  solveInsertedPoleKinematics,
  type BeamAction,
  type BeamPuzzleState,
} from "../game/ruinsBeams.ts";
import "./ruinsBeamsPuzzle.css";

const W = 1536;
const H = 1024;
const VFX_W = 960;
const VFX_H = 640;

interface Point {
  x: number;
  y: number;
}

interface FlyingClod {
  img: HTMLImageElement;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vRot: number;
  groundY: number;
  bounced: boolean;
  alpha: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
  decay: number;
  groundY: number;
  kind: "snow" | "dust" | "spark";
}

export interface RuinPrySnapshot {
  state: BeamPuzzleState;
}

export interface RuinPryHandle {
  destroy: () => void;
}

const LINTEL_PIVOT: Point = { x: 90.5, y: 73.5 };
const LINTEL_REST_CENTER: Point = { x: 70.0, y: 75.5 };
const LINTEL_REST_DEG = 3.0;
const POLE_HOME: Point = { x: 28.5, y: 61.5 };
const RING_POS: Point = { x: 69.5, y: 78.2 };

const MOUND_CONFIG: ReadonlyArray<{
  index: 0 | 1 | 2;
  nightSrc: string;
  morningSrc: string;
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
}> = [
  {
    index: 0,
    nightSrc: "/ui/ruin-snow-cap.webp",
    morningSrc: "/ui/ruin-snow-cap-morning.webp",
    x: 23.70,
    y: 59.96,
    w: 25.39,
    h: 15.43,
    label: "积雪",
  },
  {
    index: 1,
    nightSrc: "/ui/ruin-snow-drift.webp",
    morningSrc: "/ui/ruin-snow-drift-morning.webp",
    x: 54.88,
    y: 77.83,
    w: 23.31,
    h: 20.51,
    label: "积雪",
  },
  {
    index: 2,
    nightSrc: "/ui/ruin-snow-bank.webp",
    morningSrc: "/ui/ruin-snow-bank-morning.webp",
    x: 70.28,
    y: 73.54,
    w: 22.72,
    h: 16.02,
    label: "积雪",
  },
];

function rotatePointAroundPivot(point: Point, pivot: Point, cssDeg: number): Point {
  const rad = (cssDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = ((point.x - pivot.x) / 100) * W;
  const dy = ((point.y - pivot.y) / 100) * H;
  const nx = dx * cos - dy * sin;
  const ny = dx * sin + dy * cos;
  return {
    x: pivot.x + (nx / W) * 100,
    y: pivot.y + (ny / H) * 100,
  };
}

function distPct(a: Point, b: Point): number {
  const dx = a.x - b.x;
  const dy = ((a.y - b.y) * H) / W;
  return Math.hypot(dx, dy);
}

function makePropButton(className: string, ariaLabel: string, src: string): HTMLButtonElement {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = `ruin-prop ${className}`;
  btn.setAttribute("aria-label", ariaLabel);
  const img = document.createElement("img");
  img.src = src;
  img.alt = "";
  img.draggable = false;
  img.decoding = "async";
  btn.append(img);
  return btn;
}

export function mountRuinsRingStage(options: {
  shell: HTMLElement;
  frame: HTMLElement;
  time: "night" | "morning";
  initial?: RuinPrySnapshot;
  onProgress?: (snapshot: RuinPrySnapshot) => void;
  onSolved: () => void;
}): RuinPryHandle {
  const { shell, frame, time, initial, onProgress, onSolved } = options;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  let state: BeamPuzzleState = initial?.state
    ? {
        ...initial.state,
        snowMounds: [...initial.state.snowMounds] as [number, number, number],
        shutterPos: { ...initial.state.shutterPos },
        heavyPos: { ...initial.state.heavyPos },
        flatPos: { ...initial.state.flatPos },
        roundPos: { ...initial.state.roundPos },
        handPress: 0,
      }
    : createBeamPuzzle();

  let destroyed = false;
  let finishing = false;
  let rafId = 0;
  let finishTimer = 0;
  let demoTimer = 0;

  // Spring-driven physical animation states (60fps smooth physical feedback!)
  let animLift = beamLiftRatio(state);
  let animLiftVel = 0;
  let frameShakeY = 0;
  let frameShakeVel = 0;
  let beamTugOffset = 0;
  let ringRattleY = 0;
  let ringRattleVel = 0;
  let poleRattleDeg = 0;
  let boulderRockDeg = 0;
  let shutterRattleDeg = 0;
  let wedgeBumpOffset = 0;
  let cobbleRollPhase = 0; // >0 while cobble is visibly spinning/rolling out after a slip!
  let cobbleSlipOrigin: Point = { x: 47, y: 77 };

  const moundShear = [
    { dx: 0, dy: 0, rot: 0 },
    { dx: 0, dy: 0, rot: 0 },
    { dx: 0, dy: 0, rot: 0 },
  ];

  const stageEl = document.createElement("div");
  stageEl.className = "ruin-pry-stage";
  stageEl.dataset.time = time;

  const viewport = document.createElement("div");
  viewport.className = "ruin-pry-viewport";

  const bgImg = document.createElement("img");
  bgImg.className = "ruin-pry-bg";
  bgImg.src = time === "morning" ? "/scenes/ruins-crevice-morning.webp" : "/scenes/ruins-crevice-night.webp";
  bgImg.alt = "";
  bgImg.decoding = "async";

  const controls = document.createElement("div");
  controls.className = "ruin-pry-controls";

  const ringBtn = makePropButton("ruin-ring-btn", "石缝中的戒指", "/ui/ruin-ring.webp");
  const flatBtn = makePropButton("ruin-stone-flat", "平顶石块", "/ui/ruin-stone-flat.webp");
  const roundBtn = makePropButton("ruin-stone-round", "圆滑卵石", "/ui/ruin-stone-round.webp");
  const poleBtn = makePropButton("ruin-pole", "断木椽", "/ui/ruin-pole.webp");
  const heavyBtn = makePropButton("ruin-stone-heavy", "沉重石块", "/ui/ruin-stone-heavy.webp");
  const wedgeBtn = makePropButton("ruin-stone-wedge", "尖头石楔", "/ui/ruin-stone-wedge.webp");
  const lintelBtn = makePropButton("ruin-lintel", "坍塌的橡木横梁", "/ui/ruin-lintel.webp");
  const shutterBtn = makePropButton("ruin-shutter", "破旧木门板", "/ui/ruin-shutter.webp");

  controls.append(ringBtn, flatBtn, roundBtn, poleBtn, heavyBtn, wedgeBtn, lintelBtn, shutterBtn);

  // Three scene-conforming snowdrifts rendered on live <canvas> layers for real jagged snow scraping!
  interface MoundLayer {
    btn: HTMLButtonElement;
    canvas: HTMLCanvasElement;
    ctx: CanvasRenderingContext2D;
    ready: boolean;
  }

  function carveJaggedSnowBite(
    mCtx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    radius: number,
  ): void {
    mCtx.save();
    mCtx.globalCompositeOperation = "destination-out";
    mCtx.fillStyle = "#000";
    // Irregular 9-vertex jagged snow-fracture polygon (opaque removal, no ghostly fog fade!)
    mCtx.beginPath();
    const lobes = 9;
    for (let i = 0; i < lobes; i++) {
      const a = (i / lobes) * Math.PI * 2;
      const r = radius * (0.68 + Math.sin(i * 2.7 + cx * 0.13) * 0.24 + Math.cos(i * 4.1 + cy * 0.11) * 0.16);
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r * 0.82;
      if (i === 0) mCtx.moveTo(px, py);
      else mCtx.lineTo(px, py);
    }
    mCtx.closePath();
    mCtx.fill();

    // Scattered granular crumbles around the fracture rim
    for (let k = 0; k < 5; k++) {
      const ka = (k * 1.35) + (cx + cy) * 0.05;
      const kd = radius * (0.78 + (k % 3) * 0.16);
      mCtx.beginPath();
      mCtx.arc(cx + Math.cos(ka) * kd, cy + Math.sin(ka) * kd * 0.8, radius * 0.22, 0, Math.PI * 2);
      mCtx.fill();
    }

    // Subtle cool-blue inner snow-cliff edge on remaining snow right above the fracture
    mCtx.globalCompositeOperation = "source-atop";
    mCtx.strokeStyle = time === "night" ? "#4e627888" : "#8ba0b688";
    mCtx.lineWidth = 2.2;
    mCtx.beginPath();
    mCtx.arc(cx, cy - 1.5, radius * 0.82, Math.PI * 1.05, Math.PI * 1.95);
    mCtx.stroke();
    mCtx.restore();
  }

  const moundLayers: MoundLayer[] = MOUND_CONFIG.map(cfg => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "ruin-snow-mound";
    btn.dataset.mound = String(cfg.index);
    btn.setAttribute("aria-label", cfg.label);

    const canvas = document.createElement("canvas");
    canvas.width = 360;
    canvas.height = 180;
    const mCtx = canvas.getContext("2d")!;
    btn.append(canvas);

    const layer: MoundLayer = { btn, canvas, ctx: mCtx, ready: false };
    const srcImg = new Image();
    srcImg.decoding = "async";
    srcImg.onload = () => {
      if (destroyed) return;
      canvas.width = srcImg.naturalWidth || 360;
      canvas.height = srcImg.naturalHeight || 180;
      mCtx.clearRect(0, 0, canvas.width, canvas.height);
      mCtx.drawImage(srcImg, 0, 0);
      layer.ready = true;
      // If resumed from memory with partial snow cleared, carve proportional bites
      const h = state.snowMounds[cfg.index];
      if (h < 0.99 && h > 0.25) {
        const bites = Math.max(1, Math.round((1 - h) * 4));
        for (let b = 0; b < bites; b++) {
          carveJaggedSnowBite(
            mCtx,
            canvas.width * (0.3 + b * 0.18),
            canvas.height * (0.48 + (b % 2) * 0.14),
            Math.min(canvas.width, canvas.height) * 0.28,
          );
        }
      }
    };
    srcImg.src = time === "morning" ? cfg.morningSrc : cfg.nightSrc;
    return layer;
  });
  const moundEls = moundLayers.map(m => m.btn);

  // High-FPS VFX Canvas for real tumbling snow clods, snow spray, dust, and ring specular glints
  const vfxCanvas = document.createElement("canvas");
  vfxCanvas.className = "ruin-vfx-canvas";
  vfxCanvas.width = VFX_W;
  vfxCanvas.height = VFX_H;
  vfxCanvas.setAttribute("aria-hidden", "true");
  const ctx = vfxCanvas.getContext("2d")!;

  // Preload real broken snow clod sprites for physical snow-breakup animation
  const clodImgA = new Image();
  clodImgA.src = "/ui/ruin-snow-clod-a.webp";
  const clodImgB = new Image();
  clodImgB.src = "/ui/ruin-snow-clod-b.webp";

  const clods: FlyingClod[] = [];
  const particles: Particle[] = [];

  viewport.append(bgImg, controls, ...moundEls, vfxCanvas);
  stageEl.append(viewport);

  stageEl.addEventListener("click", event => {
    if (!shell.dataset.textHidden) {
      event.stopPropagation();
    }
  });

  function framePct(clientX: number, clientY: number): Point {
    const rect = viewport.getBoundingClientRect();
    return {
      x: Math.max(2, Math.min(98, ((clientX - rect.left) / Math.max(1, rect.width)) * 100)),
      y: Math.max(4, Math.min(97, ((clientY - rect.top) / Math.max(1, rect.height)) * 100)),
    };
  }

  function spawnSnowClods(cxPct: number, cyPct: number, pushVx: number, pushVy: number, count: number): void {
    if (reducedMotion.matches) return;
    const x = (cxPct / 100) * VFX_W;
    const y = (cyPct / 100) * VFX_H;
    const groundY = Math.min(VFX_H * 0.95, y + (0.09 + Math.random() * 0.08) * VFX_H);
    for (let i = 0; i < count; i++) {
      const sprite = (i + Math.floor(Math.random() * 2)) % 2 === 0 ? clodImgA : clodImgB;
      clods.push({
        img: sprite,
        x: x + (Math.random() - 0.5) * 48,
        y: y + (Math.random() - 0.5) * 24,
        vx: pushVx * (0.6 + Math.random() * 0.7) + (Math.random() - 0.5) * 3.2,
        vy: Math.min(2.2, pushVy * 0.4) - 1.2 - Math.random() * 2.4,
        size: 18 + Math.random() * 26,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.24,
        groundY,
        bounced: false,
        alpha: 0.95,
      });
    }
    spawnParticles(cxPct, cyPct, count * 7, "snow", pushVx * 0.4);
    ensureLoop();
  }

  function spawnParticles(
    cxPct: number,
    cyPct: number,
    count: number,
    kind: Particle["kind"],
    biasVx = 0,
  ): void {
    if (reducedMotion.matches) return;
    const bx = (cxPct / 100) * VFX_W;
    const by = (cyPct / 100) * VFX_H;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = kind === "spark" ? 0.8 + Math.random() * 2.4 : 0.5 + Math.random() * 2.8;
      particles.push({
        x: bx + (Math.random() - 0.5) * (kind === "spark" ? 8 : 30),
        y: by + (Math.random() - 0.5) * (kind === "spark" ? 6 : 16),
        vx: Math.cos(a) * spd + biasVx,
        vy: Math.sin(a) * spd * 0.65 - (kind === "spark" ? 1.2 : 0.8),
        r: kind === "spark" ? 1.1 + Math.random() * 1.3 : kind === "dust" ? 1.2 + Math.random() * 1.9 : 1.3 + Math.random() * 2.5,
        alpha: 0.85 + Math.random() * 0.15,
        decay: kind === "spark" ? 0.045 : 0.018 + Math.random() * 0.015,
        groundY: Math.min(VFX_H * 0.96, by + 32 + Math.random() * 38),
        kind,
      });
    }
    ensureLoop();
  }

  function triggerReaction(stepReaction: ReturnType<typeof beamAction>["reaction"], prevState: BeamPuzzleState): void {
    switch (stepReaction) {
      case "ring-clink":
        ringRattleVel = -5.5;
        beamTugOffset = -1.4;
        spawnParticles(RING_POS.x, RING_POS.y - 1.2, 8, "spark");
        spawnParticles(RING_POS.x, RING_POS.y - 2.0, 7, "dust");
        break;
      case "beam-heavy-thud":
        frameShakeVel = 3.2;
        beamTugOffset = 0;
        spawnParticles(64, 77, 16, "dust");
        spawnParticles(71, 75, 10, "snow");
        break;
      case "pole-pinned-rattle":
        poleRattleDeg = 5.5;
        boulderRockDeg = -3.6;
        spawnParticles(INITIAL_POS.heavyPinning.x, INITIAL_POS.heavyPinning.y + 3, 10, "snow");
        break;
      case "boulder-thud":
        frameShakeVel = 2.4;
        spawnParticles(state.heavyPos.x, state.heavyPos.y + 4, 16, "snow");
        break;
      case "fulcrum-set":
        spawnParticles(state.fulcrumX, fulcrumGroundY(state.fulcrumX) + 2, 10, "dust");
        break;
      case "pole-inserted":
        if (!state.shutterCleared) {
          shutterRattleDeg = 4.2;
        }
        spawnParticles(BEAM_CONTACT_X - 2, 76, 10, "dust");
        break;
      case "lever-strain":
        poleRattleDeg = 1.8;
        if (!state.shutterCleared) shutterRattleDeg = 3.6;
        break;
      case "cobble-slip":
        cobbleSlipOrigin = { x: prevState.fulcrumX, y: fulcrumGroundY(prevState.fulcrumX) };
        cobbleRollPhase = 1.0;
        frameShakeVel = 4.0;
        spawnSnowClods(cobbleSlipOrigin.x, cobbleSlipOrigin.y, 4.5, -1.5, 2);
        spawnParticles(64, 77, 18, "dust");
        break;
      case "beam-rebound":
        frameShakeVel = 3.0;
        spawnParticles(65, 77, 14, "dust");
        break;
      case "boulder-anchored":
        frameShakeVel = 2.0;
        spawnParticles(state.heavyPos.x, state.heavyPos.y + 3, 14, "snow");
        spawnParticles(62, 74, 10, "dust");
        break;
      case "wedge-bump":
        wedgeBumpOffset = 1.0;
        spawnParticles(INITIAL_POS.wedgeSlot.x - 2, INITIAL_POS.wedgeSlot.y + 2, 12, "dust");
        break;
      case "wedge-locked":
        frameShakeVel = 2.2;
        spawnParticles(INITIAL_POS.wedgeSlot.x, INITIAL_POS.wedgeSlot.y, 16, "dust");
        spawnParticles(RING_POS.x, RING_POS.y, 12, "spark");
        break;
      case "ring-taken":
        ringBtn.classList.add("is-picking-up");
        spawnParticles(RING_POS.x, RING_POS.y, 18, "spark");
        break;
      default:
        break;
    }
    ensureLoop();
  }

  function dispatch(action: BeamAction): ReturnType<typeof beamAction> {
    const prev = state;
    const step = beamAction(state, action);
    state = step.state;
    if (step.reaction !== "none") {
      triggerReaction(step.reaction, prev);
    }
    syncStaticDOM();
    if (step.changed) {
      onProgress?.({ state: { ...state, handPress: 0 } });
    }
    if (step.solved && !finishing) {
      finishing = true;
      finishTimer = window.setTimeout(() => {
        if (!destroyed) onSolved();
      }, reducedMotion.matches ? 40 : 520);
    }
    ensureLoop();
    return step;
  }

  function updateDynamicPoses(nowMs: number): void {
    // 1. Oak lintel beam rotation around right stone jamb (90.5%, 73.5%)
    const tensionQuiver =
      state.counterweightSet && !state.wedgeLocked && !reducedMotion.matches
        ? Math.sin(nowMs * 0.018) * 0.18
        : 0;
    const deltaDeg = animLift * LINTEL_MAX_LIFT_DEG + tensionQuiver;
    const lintelCenter = rotatePointAroundPivot(LINTEL_REST_CENTER, LINTEL_PIVOT, deltaDeg);
    lintelBtn.style.left = `${lintelCenter.x}%`;
    lintelBtn.style.top = `calc(${lintelCenter.y}% + ${beamTugOffset.toFixed(2)}px)`;
    lintelBtn.style.width = "45%";
    lintelBtn.style.transform = `rotate(${(LINTEL_REST_DEG + deltaDeg).toFixed(2)}deg)`;
    lintelBtn.style.zIndex = "12";

    // 2. Pry-pole pose: right wedge tip is kinematically locked to the beam underside at all lift angles!
    if (!poleBtn.classList.contains("is-dragging-free")) {
      if (!state.poleInserted) {
        poleBtn.style.left = `${POLE_HOME.x}%`;
        poleBtn.style.top = `${POLE_HOME.y}%`;
        poleBtn.style.width = "41%";
        poleBtn.style.transform = `rotate(${(-11 + poleRattleDeg).toFixed(2)}deg)`;
        poleBtn.style.zIndex = "6";
      } else {
        const effectiveLift = animLift + tensionQuiver / LINTEL_MAX_LIFT_DEG;
        const pose = solveInsertedPoleKinematics(
          state.fulcrum,
          state.fulcrumX,
          effectiveLift,
          state.counterweightSet ? 1 : state.handPress,
        );
        const poleDeg = pose.deg + poleRattleDeg;
        poleBtn.style.left = `${pose.centerX}%`;
        poleBtn.style.top = `${pose.centerY}%`;
        poleBtn.style.width = "41%";
        poleBtn.style.transform = `rotate(${poleDeg.toFixed(2)}deg)`;
        poleBtn.style.zIndex = "8";

        // If heavy boulder is anchored on the pole tail, ride smoothly with the pole's left tail!
        if (state.counterweightSet && !heavyBtn.classList.contains("is-dragging")) {
          heavyBtn.style.left = `${pose.tailX}%`;
          heavyBtn.style.top = `${pose.tailY}%`;
          heavyBtn.style.transform = "rotate(-4deg)";
        }
      }
    }

    // 3. Heavy boulder rocking when pole rattles against it
    if (!state.heavyStoneFreed && !heavyBtn.classList.contains("is-dragging")) {
      heavyBtn.style.left = `${INITIAL_POS.heavyPinning.x}%`;
      heavyBtn.style.top = `${INITIAL_POS.heavyPinning.y}%`;
      heavyBtn.style.transform = `rotate(${(3 + boulderRockDeg).toFixed(2)}deg)`;
    }

    // 4. Round cobble spin-out animation when slipped
    if (!roundBtn.classList.contains("is-dragging")) {
      if (cobbleRollPhase > 0.01) {
        const t = 1 - cobbleRollPhase;
        const rx = cobbleSlipOrigin.x + (INITIAL_POS.roundHome.x - cobbleSlipOrigin.x) * t + Math.sin(t * Math.PI) * 7.5;
        const ry = cobbleSlipOrigin.y + (INITIAL_POS.roundHome.y - cobbleSlipOrigin.y) * t + Math.sin(t * Math.PI) * 5.0;
        roundBtn.style.left = `${rx}%`;
        roundBtn.style.top = `${ry}%`;
        roundBtn.style.transform = `rotate(${(4 + t * 380).toFixed(1)}deg)`;
      } else {
        roundBtn.style.left = `${state.roundPos.x}%`;
        roundBtn.style.top = `${state.roundPos.y}%`;
        roundBtn.style.transform = "rotate(4deg)";
      }
    }

    // 5. Broken shutter rattle if bumped
    if (!shutterBtn.classList.contains("is-dragging")) {
      const baseDeg = state.shutterCleared ? -15 : -7;
      shutterBtn.style.left = `${state.shutterPos.x}%`;
      shutterBtn.style.top = `${state.shutterPos.y}%`;
      shutterBtn.style.transform = `rotate(${(baseDeg + shutterRattleDeg).toFixed(2)}deg)`;
    }

    // 6. Stone wedge recoil bump if gap was too narrow
    if (!wedgeBtn.classList.contains("is-dragging")) {
      const base = state.wedgeLocked ? INITIAL_POS.wedgeSlot : INITIAL_POS.wedgeHome;
      const bumpX = wedgeBumpOffset * 3.8;
      const bumpY = wedgeBumpOffset * 4.2;
      wedgeBtn.style.left = `${base.x - bumpX}%`;
      wedgeBtn.style.top = `${base.y + bumpY}%`;
      wedgeBtn.style.transform = `rotate(${state.wedgeLocked ? -5 : 6 + wedgeBumpOffset * 14}deg)`;
    }

    // 7. Gold ring rattle & exposure
    if (!ringBtn.classList.contains("is-picking-up")) {
      ringBtn.style.left = `${RING_POS.x}%`;
      ringBtn.style.top = `calc(${RING_POS.y}% + ${ringRattleY.toFixed(2)}px)`;
      ringBtn.style.width = "3.1%";
      ringBtn.style.transform = "rotate(-10deg)";
    }

    // 8. Snow mounds: stay 100% opaque & anchored to background snow (no ghost fade!), only subtle tremor when scraped
    for (const cfg of MOUND_CONFIG) {
      const el = moundEls[cfg.index]!;
      const health = state.snowMounds[cfg.index];
      if (health <= 0.25) {
        el.hidden = true;
        continue;
      }
      el.hidden = false;
      const sh = moundShear[cfg.index]!;
      el.style.left = `calc(${cfg.x}% + ${(sh.dx * 0.35).toFixed(2)}%)`;
      el.style.top = `calc(${cfg.y}% + ${(sh.dy * 0.35).toFixed(2)}%)`;
      el.style.width = `${cfg.w}%`;
      el.style.transform = Math.abs(sh.rot) > 0.04 ? `rotate(${(sh.rot * 0.25).toFixed(2)}deg)` : "";
      el.style.opacity = "1";
    }

    // 9. Heavy impact frame thud
    viewport.style.transform = Math.abs(frameShakeY) > 0.08 ? `translateY(${frameShakeY.toFixed(2)}px)` : "";
  }

  function syncStaticDOM(): void {
    // Flat granite
    if (!flatBtn.classList.contains("is-dragging")) {
      flatBtn.style.left = `${state.flatPos.x}%`;
      flatBtn.style.top = `${state.flatPos.y}%`;
      flatBtn.style.width = "9.6%";
      flatBtn.style.transform = state.fulcrum === "flat" ? "rotate(-2deg)" : "rotate(-3deg)";
      flatBtn.style.zIndex = state.fulcrum === "flat" ? "7" : "6";
    }

    // Heavy stone when freed & not anchored
    if (state.heavyStoneFreed && !state.counterweightSet && !heavyBtn.classList.contains("is-dragging")) {
      heavyBtn.style.left = `${state.heavyPos.x}%`;
      heavyBtn.style.top = `${state.heavyPos.y}%`;
    }
    heavyBtn.style.width = "12.2%";
    heavyBtn.style.zIndex = state.counterweightSet ? "11" : !state.heavyStoneFreed ? "9" : "7";

    roundBtn.style.width = "7.2%";
    roundBtn.style.zIndex = state.fulcrum === "round" ? "7" : "6";

    shutterBtn.style.width = state.shutterCleared ? "22%" : "23.5%";
    shutterBtn.style.zIndex = state.shutterCleared ? "4" : "14";

    wedgeBtn.style.width = "9.2%";
    wedgeBtn.style.zIndex = state.wedgeLocked ? "10" : "13";
    wedgeBtn.style.opacity = state.shutterCleared ? "1" : "0.5";

    // Local snow mound occlusion determines what can be grabbed directly
    const leftOpen = isMoundCleared(state, 0);
    const frontOpen = isMoundCleared(state, 1);
    const beamOpen = isMoundCleared(state, 2);

    heavyBtn.classList.toggle("is-passive", !leftOpen || state.wedgeLocked);
    poleBtn.classList.toggle("is-passive", !leftOpen || state.wedgeLocked || state.counterweightSet);
    shutterBtn.classList.toggle("is-passive", !frontOpen || state.wedgeLocked);
    flatBtn.classList.toggle("is-passive", (!leftOpen && !frontOpen) || state.wedgeLocked || (state.counterweightSet && state.fulcrum === "flat"));
    roundBtn.classList.toggle("is-passive", (!leftOpen && !frontOpen) || state.wedgeLocked || (state.counterweightSet && state.fulcrum === "round"));
    wedgeBtn.classList.toggle("is-passive", !state.shutterCleared || state.wedgeLocked);
    lintelBtn.classList.toggle("is-passive", !beamOpen || state.wedgeLocked);
    ringBtn.classList.toggle("is-passive", !beamOpen && !state.wedgeLocked);
    ringBtn.classList.toggle("is-exposed", state.wedgeLocked || animLift > 0.72);
  }

  let lastGlintPeriod = 0;

  function tick(nowMs: number): void {
    rafId = 0;
    if (destroyed) return;

    let active = false;
    const goalLift = beamLiftRatio(state);

    // Spring-damper on beam lift
    const liftDiff = goalLift - animLift;
    if (Math.abs(liftDiff) > 0.0015 || Math.abs(animLiftVel) > 0.0015) {
      animLiftVel = animLiftVel * 0.72 + liftDiff * 0.14;
      animLift = Math.max(0, Math.min(1.06, animLift + animLiftVel));
      active = true;
    } else {
      animLift = goalLift;
      animLiftVel = 0;
    }

    // Keep subtle live wood-tension oscillation running while boulder holds beam without wedge
    if (state.counterweightSet && !state.wedgeLocked && !reducedMotion.matches) {
      active = true;
    }

    // Decay transient physical impulses
    if (Math.abs(frameShakeY) > 0.05 || Math.abs(frameShakeVel) > 0.05) {
      frameShakeY += frameShakeVel;
      frameShakeVel = frameShakeVel * 0.55 - frameShakeY * 0.42;
      active = true;
    } else {
      frameShakeY = 0;
      frameShakeVel = 0;
    }

    if (Math.abs(ringRattleY) > 0.06 || Math.abs(ringRattleVel) > 0.06) {
      ringRattleY += ringRattleVel;
      ringRattleVel = ringRattleVel * 0.62 - ringRattleY * 0.38;
      active = true;
    } else {
      ringRattleY = 0;
      ringRattleVel = 0;
    }

    if (Math.abs(poleRattleDeg) > 0.06) {
      poleRattleDeg *= -0.68;
      active = true;
    } else poleRattleDeg = 0;

    if (Math.abs(boulderRockDeg) > 0.06) {
      boulderRockDeg *= -0.66;
      active = true;
    } else boulderRockDeg = 0;

    if (Math.abs(shutterRattleDeg) > 0.06) {
      shutterRattleDeg *= -0.68;
      active = true;
    } else shutterRattleDeg = 0;

    if (wedgeBumpOffset > 0.01) {
      wedgeBumpOffset *= 0.80;
      active = true;
    } else wedgeBumpOffset = 0;

    if (cobbleRollPhase > 0.01) {
      cobbleRollPhase *= 0.86;
      active = true;
    } else cobbleRollPhase = 0;

    for (const sh of moundShear) {
      if (Math.abs(sh.dx) > 0.03 || Math.abs(sh.dy) > 0.03 || Math.abs(sh.rot) > 0.05) {
        sh.dx *= 0.78;
        sh.dy *= 0.78;
        sh.rot *= 0.78;
        active = true;
      } else {
        sh.dx = sh.dy = sh.rot = 0;
      }
    }

    updateDynamicPoses(nowMs);

    // Render VFX canvas: tumbling real snow clods + granular particles + subtle ring specular star
    ctx.clearRect(0, 0, VFX_W, VFX_H);

    // Subtle natural metallic star-reflection on the gold ring in the fissure
    if (!state.ringTaken && !reducedMotion.matches) {
      const cycle = (nowMs % 3200) / 3200;
      if (cycle < 0.24) {
        active = true;
        const pulse = Math.sin((cycle / 0.24) * Math.PI);
        const visibility = isMoundCleared(state, 2) ? (state.wedgeLocked ? 0.95 : 0.65) : 0.28;
        const gx = (RING_POS.x / 100) * VFX_W;
        const gy = (RING_POS.y / 100) * VFX_H;
        const len = (5 + pulse * 9) * (state.wedgeLocked ? 1.25 : 0.85);
        ctx.save();
        ctx.globalAlpha = pulse * visibility;
        ctx.strokeStyle = "#fff1c9";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(gx - len, gy);
        ctx.lineTo(gx + len, gy);
        ctx.moveTo(gx, gy - len * 0.75);
        ctx.lineTo(gx, gy + len * 0.75);
        ctx.stroke();
        ctx.restore();
      } else if (Math.floor(nowMs / 3200) !== lastGlintPeriod) {
        lastGlintPeriod = Math.floor(nowMs / 3200);
      }
    }

    // Update & draw real tumbling snow clods
    if (clods.length > 0) {
      active = true;
      for (let i = clods.length - 1; i >= 0; i--) {
        const c = clods[i]!;
        c.x += c.vx;
        c.y += c.vy;
        c.vy += 0.36;
        c.rot += c.vRot;
        if (c.y >= c.groundY) {
          if (!c.bounced) {
            c.bounced = true;
            c.y = c.groundY;
            c.vy = -Math.abs(c.vy) * 0.28;
            c.vx *= 0.62;
            c.size *= 0.78;
            // Shatter clod on stone impact into fine snow grains!
            spawnParticles((c.x / VFX_W) * 100, (c.y / VFX_H) * 100, 9, "snow", c.vx * 0.3);
          } else {
            c.alpha -= 0.08;
          }
        }
        if (c.alpha <= 0.03 || c.y > VFX_H + 40) {
          clods.splice(i, 1);
          continue;
        }
        if (c.img.complete && c.img.naturalWidth > 0) {
          ctx.save();
          ctx.globalAlpha = c.alpha * (time === "night" ? 0.82 : 0.96);
          ctx.translate(c.x, c.y);
          ctx.rotate(c.rot);
          ctx.drawImage(c.img, -c.size / 2, -c.size / 2, c.size, c.size);
          ctx.restore();
        }
      }
    }

    // Update & draw granular snow, bark dust, and metallic clink sparks
    if (particles.length > 0) {
      active = true;
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i]!;
        p.x += p.vx;
        p.y += p.vy;
        p.vy += p.kind === "spark" ? 0.14 : 0.16;
        p.vx *= 0.98;
        if (p.kind !== "spark" && p.y >= p.groundY) {
          p.y = p.groundY;
          p.vy = -Math.abs(p.vy) * 0.2;
          p.vx *= 0.65;
          p.alpha -= 0.035;
        } else {
          p.alpha -= p.decay;
        }
        if (p.alpha <= 0.02) {
          particles.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle =
          p.kind === "spark"
            ? "#ffe7aa"
            : p.kind === "dust"
              ? time === "night"
                ? "#6e685f"
                : "#8a8277"
              : time === "night"
                ? "#b6c7d8"
                : "#eef4f8";
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    if (active) {
      rafId = window.requestAnimationFrame(tick);
    }
  }

  function ensureLoop(): void {
    if (!rafId && !destroyed) {
      rafId = window.requestAnimationFrame(tick);
    }
  }

  // Periodic subtle ring glint wakeup every 3.2s
  const glintInterval = window.setInterval(() => {
    if (!destroyed && !state.ringTaken && !reducedMotion.matches) {
      ensureLoop();
    }
  }, 3200);

  // ---- 1. Real Snow Mound Scraping, Canvas Fracture & Clod Breakup ----
  function carveAtFramePct(index: 0 | 1 | 2, ptPct: Point, radiusScale = 1.0): void {
    const cfg = MOUND_CONFIG[index]!;
    const layer = moundLayers[index]!;
    if (!layer.ready) return;
    const u = (ptPct.x - (cfg.x - cfg.w / 2)) / cfg.w;
    const v = (ptPct.y - (cfg.y - cfg.h / 2)) / cfg.h;
    const cx = Math.max(0.12, Math.min(0.88, u)) * layer.canvas.width;
    const cy = Math.max(0.15, Math.min(0.85, v)) * layer.canvas.height;
    const baseR = Math.min(layer.canvas.width, layer.canvas.height) * 0.25 * radiusScale;
    carveJaggedSnowBite(layer.ctx, cx, cy, baseR);
  }

  function shearMound(index: 0 | 1 | 2, atPt: Point, vxPx: number, vyPx: number, delta: number, biteScale = 1.0): void {
    if (isMoundCleared(state, index)) return;
    carveAtFramePct(index, atPt, biteScale);
    const sh = moundShear[index]!;
    sh.dx = Math.max(-1.8, Math.min(1.8, sh.dx + vxPx * 0.08));
    sh.dy = Math.max(-0.8, Math.min(2.2, sh.dy + Math.max(0.5, vyPx * 0.09)));
    sh.rot += vxPx * 0.18;
    const prevHealth = state.snowMounds[index];
    dispatch({ type: "rub-snow", index, delta });
    const clearedNow = isMoundCleared(state, index);
    spawnSnowClods(
      atPt.x + (Math.random() - 0.5) * 4,
      atPt.y + 1.5,
      vxPx * 0.28,
      Math.max(1.5, vyPx * 0.25),
      clearedNow && prevHealth > 0.25 ? 5 : 2,
    );
  }

  for (const cfg of MOUND_CONFIG) {
    const el = moundEls[cfg.index]!;
    let sweeping = false;
    let prevPt: Point | null = null;
    let accumDist = 0;
    let movedAny = false;
    let lastUp = 0;
    let tapStep = 0;

    el.addEventListener("pointerdown", event => {
      if (destroyed || finishing || event.button !== 0 || isMoundCleared(state, cfg.index)) return;
      event.preventDefault();
      el.setPointerCapture(event.pointerId);
      sweeping = true;
      movedAny = false;
      accumDist = 0;
      prevPt = framePct(event.clientX, event.clientY);
    });

    el.addEventListener("pointermove", event => {
      if (!sweeping || !prevPt) return;
      const pt = framePct(event.clientX, event.clientY);
      const vx = pt.x - prevPt.x;
      const vy = pt.y - prevPt.y;
      const stepDist = Math.hypot(vx, vy);
      prevPt = pt;
      if (stepDist < 0.25) return;
      movedAny = true;
      accumDist += stepDist;
      // Continuously carve visual snow trail right under the pointer!
      for (const targetCfg of MOUND_CONFIG) {
        if (isMoundCleared(state, targetCfg.index)) continue;
        const insideTarget =
          Math.abs(pt.x - targetCfg.x) <= targetCfg.w * 0.54 &&
          Math.abs(pt.y - targetCfg.y) <= targetCfg.h * 0.58;
        if (targetCfg.index === cfg.index || insideTarget) {
          carveAtFramePct(targetCfg.index, pt, 0.72);
          if (accumDist >= 3.8) {
            accumDist = 0;
            shearMound(targetCfg.index, pt, vx * 2.2, vy * 2.2, 0.34, 0.95);
          }
        }
      }
    });

    const endSweep = (event: PointerEvent) => {
      if (!sweeping) return;
      sweeping = false;
      const releasePt = framePct(event.clientX, event.clientY);
      prevPt = null;
      lastUp = performance.now();
      if (!movedAny && !isMoundCleared(state, cfg.index)) {
        shearMound(cfg.index, releasePt, (Math.random() - 0.5) * 3.5, 3.2, 0.42, 1.25);
      }
    };
    el.addEventListener("pointerup", endSweep);
    el.addEventListener("pointercancel", endSweep);

    el.addEventListener("click", () => {
      if (destroyed || finishing || performance.now() - lastUp < 300) return;
      tapStep += 1;
      const bitePt: Point = {
        x: cfg.x + ((tapStep % 2 === 0 ? 1 : -1) * cfg.w * 0.16),
        y: cfg.y + ((tapStep % 3) - 1) * cfg.h * 0.12,
      };
      shearMound(cfg.index, bitePt, 2.0, 3.5, 0.45, 1.3);
    });
  }

  // ---- Helper for direct 1:1 physical dragging ----
  function bindPhysicalProp(
    el: HTMLButtonElement,
    handlers: {
      onMove?: (pt: Point, start: Point) => void;
      onDrop: (pt: Point, start: Point) => void;
      onTap: () => void;
    },
  ): void {
    let lastUp = 0;
    el.addEventListener("pointerdown", event => {
      if (destroyed || finishing || event.button !== 0 || el.classList.contains("is-passive")) return;
      event.preventDefault();
      el.setPointerCapture(event.pointerId);
      const start = framePct(event.clientX, event.clientY);
      const rect = viewport.getBoundingClientRect();
      const elRect = el.getBoundingClientRect();
      const grabOffset: Point = {
        x: ((elRect.left + elRect.width / 2 - rect.left) / Math.max(1, rect.width)) * 100 - start.x,
        y: ((elRect.top + elRect.height / 2 - rect.top) / Math.max(1, rect.height)) * 100 - start.y,
      };
      let moved = false;
      el.classList.add("is-dragging");

      const onMove = (me: PointerEvent) => {
        const raw = framePct(me.clientX, me.clientY);
        if (!moved && distPct(start, raw) > 1.0) moved = true;
        if (!moved) return;
        const pt: Point = {
          x: Math.max(6, Math.min(94, raw.x + grabOffset.x)),
          y: Math.max(10, Math.min(95, raw.y + grabOffset.y)),
        };
        if (handlers.onMove) {
          handlers.onMove(pt, start);
        } else {
          el.style.left = `${pt.x}%`;
          el.style.top = `${pt.y}%`;
        }
      };

      const onUp = (ue: PointerEvent) => {
        const raw = framePct(ue.clientX, ue.clientY);
        const pt: Point = {
          x: Math.max(6, Math.min(94, raw.x + grabOffset.x)),
          y: Math.max(10, Math.min(95, raw.y + grabOffset.y)),
        };
        el.classList.remove("is-dragging");
        el.removeEventListener("pointermove", onMove);
        el.removeEventListener("pointerup", onUp);
        el.removeEventListener("pointercancel", onUp);
        lastUp = performance.now();
        if (moved) handlers.onDrop(pt, start);
        else handlers.onTap();
      };

      el.addEventListener("pointermove", onMove);
      el.addEventListener("pointerup", onUp);
      el.addEventListener("pointercancel", onUp);
    });

    el.addEventListener("click", () => {
      if (destroyed || finishing || el.classList.contains("is-passive")) return;
      if (performance.now() - lastUp < 300) return;
      handlers.onTap();
    });
  }

  // ---- 2. Broken Iron-Ringed Door Shutter (Continuous snow-scraping drag) ----
  let shutterDustTick = 0;
  bindPhysicalProp(shutterBtn, {
    onMove: pt => {
      const cx = Math.max(10, Math.min(72, pt.x));
      const cy = Math.max(70, Math.min(94, pt.y));
      shutterBtn.style.left = `${cx}%`;
      shutterBtn.style.top = `${cy}%`;
      shutterDustTick++;
      if (shutterDustTick % 4 === 0) {
        spawnParticles(cx, cy + 4, 4, "snow");
      }
    },
    onDrop: pt => {
      dispatch({ type: "drag-shutter", x: pt.x, y: pt.y });
    },
    onTap: () => {
      if (!state.shutterCleared) {
        spawnParticles(36, 86, 16, "snow", -2.2);
        dispatch({ type: "drag-shutter", x: 16.0, y: 90.0 });
      }
    },
  });

  // ---- 3. Heavy Craggy Boulder (Free off pole, or drop onto pole tail as counterweight) ----
  bindPhysicalProp(heavyBtn, {
    onDrop: pt => {
      dispatch({ type: "drop-heavy", x: pt.x, y: pt.y });
    },
    onTap: () => {
      if (!state.heavyStoneFreed) {
        dispatch({ type: "drop-heavy", x: INITIAL_POS.heavyRest.x, y: INITIAL_POS.heavyRest.y });
      } else if (state.counterweightSet) {
        dispatch({ type: "drop-heavy", x: INITIAL_POS.heavyRest.x, y: INITIAL_POS.heavyRest.y });
      } else if (state.poleInserted) {
        const tail = poleTailAnchor(state);
        dispatch({ type: "drop-heavy", x: tail.x, y: tail.y });
      } else {
        frameShakeVel = 1.6;
        spawnParticles(state.heavyPos.x, state.heavyPos.y + 3, 8, "snow");
        ensureLoop();
      }
    },
  });

  // ---- 4. Flat Granite Block & Round Cobble (Continuous ground fulcrum placement) ----
  bindPhysicalProp(flatBtn, {
    onDrop: pt => {
      dispatch({ type: "drop-stone", stone: "flat", x: pt.x, y: pt.y });
    },
    onTap: () => {
      if (!state.shutterCleared) {
        shutterRattleDeg = 3.5;
        ensureLoop();
        return;
      }
      // Progressive physical nudge: home -> mid -> close to beam
      const nextX = state.fulcrum !== "flat" ? 41.0 : state.fulcrumX < 45.5 ? 48.5 : 33.0;
      const nextY = nextX < 35 ? 70.0 : fulcrumGroundY(nextX);
      dispatch({ type: "drop-stone", stone: "flat", x: nextX, y: nextY });
    },
  });

  bindPhysicalProp(roundBtn, {
    onDrop: pt => {
      dispatch({ type: "drop-stone", stone: "round", x: pt.x, y: pt.y });
    },
    onTap: () => {
      if (!state.shutterCleared) {
        shutterRattleDeg = 3.5;
        ensureLoop();
        return;
      }
      const nextX = state.fulcrum === "round" ? 42.0 : 47.5;
      const nextY = state.fulcrum === "round" ? 66.0 : fulcrumGroundY(47.5);
      dispatch({ type: "drop-stone", stone: "round", x: nextX, y: nextY });
    },
  });

  // ---- 5. Wooden Pry-Pole (Drag into beam gap, then continuous downward lever pull!) ----
  let lastPoleUp = 0;
  poleBtn.addEventListener("pointerdown", event => {
    if (destroyed || finishing || event.button !== 0 || poleBtn.classList.contains("is-passive")) return;
    event.preventDefault();
    window.clearTimeout(demoTimer);
    poleBtn.setPointerCapture(event.pointerId);
    const start = framePct(event.clientX, event.clientY);
    let moved = false;

    if (!state.poleInserted) {
      if (!state.heavyStoneFreed) {
        dispatch({ type: "insert-pole" });
        return;
      }
      poleBtn.classList.add("is-dragging", "is-dragging-free");
      const onMove = (me: PointerEvent) => {
        const pt = framePct(me.clientX, me.clientY);
        if (!moved && distPct(start, pt) > 1.0) moved = true;
        if (!moved) return;
        poleBtn.style.left = `${pt.x}%`;
        poleBtn.style.top = `${pt.y}%`;
      };
      const onUp = (ue: PointerEvent) => {
        const pt = framePct(ue.clientX, ue.clientY);
        poleBtn.classList.remove("is-dragging", "is-dragging-free");
        poleBtn.removeEventListener("pointermove", onMove);
        poleBtn.removeEventListener("pointerup", onUp);
        poleBtn.removeEventListener("pointercancel", onUp);
        lastPoleUp = performance.now();
        if (!moved || pt.x > 33) {
          dispatch({ type: "insert-pole" });
        } else {
          ensureLoop();
        }
      };
      poleBtn.addEventListener("pointermove", onMove);
      poleBtn.addEventListener("pointerup", onUp);
      poleBtn.addEventListener("pointercancel", onUp);
      return;
    }

    // Inserted mode: pulling downward levers the oak lintel up; pulling far up-left withdraws the pole!
    let slipped = false;
    poleBtn.classList.add("is-dragging");
    const onMove = (me: PointerEvent) => {
      if (slipped) return;
      const pt = framePct(me.clientX, me.clientY);
      if (!moved && Math.hypot(pt.x - start.x, pt.y - start.y) > 0.8) moved = true;
      if (!moved) return;
      if (pt.x - start.x < -14 && pt.y - start.y < -6) {
        slipped = true;
        dispatch({ type: "pull-pole-out" });
        return;
      }
      const dy = Math.max(0, pt.y - start.y);
      const force = Math.min(1, dy / 14.0);
      const prevSlips = state.slipCount;
      dispatch({ type: "press-pole", force });
      if (state.slipCount > prevSlips) {
        slipped = true;
      }
    };
    const onUp = () => {
      poleBtn.classList.remove("is-dragging");
      poleBtn.removeEventListener("pointermove", onMove);
      poleBtn.removeEventListener("pointerup", onUp);
      poleBtn.removeEventListener("pointercancel", onUp);
      lastPoleUp = performance.now();
      if (!moved) {
        runShortLeverTest();
      } else if (!slipped && state.handPress > 0) {
        dispatch({ type: "release-pole" });
      }
    };
    poleBtn.addEventListener("pointermove", onMove);
    poleBtn.addEventListener("pointerup", onUp);
    poleBtn.addEventListener("pointercancel", onUp);
  });

  function runShortLeverTest(): void {
    window.clearTimeout(demoTimer);
    const prevSlips = state.slipCount;
    dispatch({ type: "press-pole", force: 0.9 });
    if (state.slipCount > prevSlips) return;
    demoTimer = window.setTimeout(() => {
      if (!destroyed && !finishing && !state.counterweightSet) {
        dispatch({ type: "release-pole" });
      }
    }, reducedMotion.matches ? 60 : 620);
  }

  poleBtn.addEventListener("click", () => {
    if (destroyed || finishing || poleBtn.classList.contains("is-passive")) return;
    if (performance.now() - lastPoleUp < 300) return;
    if (!state.poleInserted) dispatch({ type: "insert-pole" });
    else runShortLeverTest();
  });

  // ---- 6. Split Slate Triangular Wedge ----
  bindPhysicalProp(wedgeBtn, {
    onDrop: pt => {
      dispatch({ type: "try-wedge", x: pt.x, y: pt.y });
    },
    onTap: () => {
      dispatch({ type: "try-wedge", x: INITIAL_POS.wedgeSlot.x, y: INITIAL_POS.wedgeSlot.y });
    },
  });

  // ---- 7. Massive Oak Lintel Beam (Direct hand tug weight feedback!) ----
  let lastBeamUp = 0;
  lintelBtn.addEventListener("pointerdown", event => {
    if (destroyed || finishing || event.button !== 0 || lintelBtn.classList.contains("is-passive")) return;
    event.preventDefault();
    lintelBtn.setPointerCapture(event.pointerId);
    const startY = event.clientY;
    const onMove = (me: PointerEvent) => {
      const pullUp = Math.max(0, Math.min(28, startY - me.clientY));
      beamTugOffset = -(pullUp / 28) * 3.8 + Math.sin(performance.now() * 0.06) * 0.4;
      ensureLoop();
    };
    const onUp = () => {
      lintelBtn.removeEventListener("pointermove", onMove);
      lintelBtn.removeEventListener("pointerup", onUp);
      lintelBtn.removeEventListener("pointercancel", onUp);
      lastBeamUp = performance.now();
      dispatch({ type: "tug-beam" });
    };
    lintelBtn.addEventListener("pointermove", onMove);
    lintelBtn.addEventListener("pointerup", onUp);
    lintelBtn.addEventListener("pointercancel", onUp);
  });

  lintelBtn.addEventListener("click", () => {
    if (destroyed || finishing || lintelBtn.classList.contains("is-passive")) return;
    if (performance.now() - lastBeamUp < 300) return;
    dispatch({ type: "tug-beam" });
  });

  // ---- 8. Gold Ring in the Flagstone Fissure (Trapped clink vs Direct pickup!) ----
  bindPhysicalProp(ringBtn, {
    onMove: (pt, start) => {
      if (!state.wedgeLocked) {
        ringRattleY = Math.max(-5, Math.min(1, (pt.y - start.y) * 0.6));
        ensureLoop();
      } else {
        ringBtn.style.left = `${pt.x}%`;
        ringBtn.style.top = `${pt.y}%`;
      }
    },
    onDrop: () => {
      if (state.wedgeLocked) {
        dispatch({ type: "grab-ring" });
      } else {
        dispatch({ type: "touch-trapped-ring" });
      }
    },
    onTap: () => {
      if (state.counterweightSet && !canInsertWedge(state)) {
        dispatch({ type: "touch-trapped-ring" });
      } else if (state.wedgeLocked) {
        dispatch({ type: "grab-ring" });
      } else {
        dispatch({ type: "touch-trapped-ring" });
      }
    },
  });

  // Sync inert attribute with H "Hide UI" mode
  function syncHiddenMode(): void {
    const hidden = Boolean(shell.dataset.textHidden);
    for (const el of [controls, ...moundEls]) {
      if (hidden) el.setAttribute("inert", "");
      else el.removeAttribute("inert");
    }
  }
  const observer = new MutationObserver(syncHiddenMode);
  observer.observe(shell, { attributes: true, attributeFilter: ["data-text-hidden"] });

  shell.dataset.ruinPry = "active";
  frame.append(stageEl);
  syncHiddenMode();
  syncStaticDOM();
  updateDynamicPoses(performance.now());

  const reveal = () => {
    if (destroyed) return;
    stageEl.classList.add("is-ready");
    ensureLoop();
  };
  if (bgImg.complete && bgImg.naturalWidth > 0) reveal();
  else {
    bgImg.addEventListener("load", reveal, { once: true });
    bgImg.addEventListener("error", reveal, { once: true });
  }

  return {
    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      observer.disconnect();
      window.clearInterval(glintInterval);
      if (rafId) window.cancelAnimationFrame(rafId);
      window.clearTimeout(finishTimer);
      window.clearTimeout(demoTimer);
      delete shell.dataset.ruinPry;
      stageEl.remove();
    },
  };
}
