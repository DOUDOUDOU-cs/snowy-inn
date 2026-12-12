import { getScene } from "./game/engine";
import { knownClues } from "./game/state";
import type { GameState, ItemId } from "./game/types";
import { items } from "./story/items";
import { openRecordStore, startJourney, recordChoice, recordItemInspection, recordWardrobeDial, recordMirrorRecessClue, recordLloydBoxTurn, saveManualSlot, loadManualSlot, replayCheckpoint } from "./game/records";
import type { GameRecords, JourneyRecord } from "./game/records";
import { ENDINGS_CATALOG, unlockedEndingsFromRecords } from "./game/endings";
import { normalizeWardrobeDials } from "./game/wardrobeMirror";
import { normalizeLloydBoxDials } from "./game/lloydBox";
import { mountRuinsRingStage, type RuinPryHandle, type RuinPrySnapshot } from "./ui/ruinsBeamsPuzzle";
import { openWardrobeMirror, type WardrobeStageHandle } from "./ui/wardrobeMirror";
import { openLloydBoxStage, type LloydBoxStageHandle } from "./ui/lloydBox";
import { openReceptionBehindDesk, openReceptionCabinet, openReceptionDrawer, type BehindDeskStageHandle, type CabinetStageHandle, type DrawerStageHandle } from "./ui/receptionCabinet";
import { openRegistryBook, type RegistryStageHandle } from "./ui/registryBook";
import { loadJourneySignature, saveJourneySignature } from "./ui/inkSignature";
import { BASEMENT_LANTERN_SCENES, mountBasementLantern, type BasementLanternHandle } from "./ui/basementLantern";
import { mountSceneAtmosphere, type AtmosphereHandle } from "./ui/sceneAtmosphere";
import { mountMirrorCrowdMotion, type CrowdMotionHandle } from "./ui/mirrorCrowdMotion";
import { mountSceneSensory, type SensoryHandle } from "./ui/sceneSensory";
import { mountBanquetTableLayer, type BanquetTableHandle } from "./ui/banquetTable";
import { createAmbientAudio } from "./ui/ambientAudio";
import { audioProfileForScene } from "./ui/sceneAudio";
import { artForScene, MIRROR_REALM_SCENES } from "./ui/sceneArt";
import { presentationForScene } from "./ui/scenePresentation";
import { createSceneView, type SceneTransition } from "./ui/sceneView";
import { itemArt } from "./ui/itemArt";
import { mountItemViewer } from "./ui/itemViewer";
import { wellPuzzleAction, wellPuzzleView } from "./game/wellPuzzle";
import { openWellPuzzle, type WellStageHandle } from "./ui/wellPuzzle";
import { renderCheckpointTree } from "./ui/checkpointTree";
import "./ui/sceneView.css";
import "./ui/systemFolios.css";

const root = document.querySelector<HTMLElement>("#app");
if (!root) throw new Error("找不到游戏显示区域 #app。");
const app: HTMLElement = root;
const recordStore = openRecordStore(() => window.localStorage);
const ambientAudio = createAmbientAudio();
let records = recordStore.data;
let game: GameState | null = records.current?.state ?? null;
let feedback = "";
const shellElement = document.querySelector<HTMLElement>(".game-shell");
const scenery = document.querySelector<HTMLElement>(".scenery");
const frame = scenery?.querySelector<HTMLElement>(".scene-frame");
const sceneImage = frame?.querySelector<HTMLImageElement>(".scene-art-image");
const backdrop = scenery?.querySelector<HTMLImageElement>(".scene-backdrop");
if (!shellElement || !scenery || !frame || !sceneImage || !backdrop) throw new Error("找不到场景舞台。");
const shell: HTMLElement = shellElement;
const stage = createSceneView({ shell, frame, image: sceneImage, backdrop });
let viewEpoch = 0;
let lastPresentation: { space: string; mode: string; scene: GameState["scene"] } | null = null;
// In-memory only: returning from the inventory resumes the same page of the same text.
let readingMark: { key: string; page: number } | undefined;
let activeRuinStage: RuinPryHandle | null = null;
let activeWellStage: WellStageHandle | null = null;
let activeWardrobeStage: WardrobeStageHandle | null = null;
let activeLloydStage: LloydBoxStageHandle | null = null;
let activeCabinetStage: CabinetStageHandle | null = null;
let activeDrawerStage: DrawerStageHandle | null = null;
let activeBehindDeskStage: BehindDeskStageHandle | null = null;
let activeRegistryStage: RegistryStageHandle | null = null;
let returnToBehindDesk = false;
let activeBasementLantern: BasementLanternHandle | null = null;
let activeAtmosphere: AtmosphereHandle | null = null;
let activeCrowdMotion: CrowdMotionHandle | null = null;
let activeSensory: SensoryHandle | null = null;
let activeBanquetTable: BanquetTableHandle | null = null;
let ruinPryMemory: { journeyId: string; snapshot: RuinPrySnapshot } | null = null;
let activeSystemBack: (() => void) | null = null;
let heldItem: ItemId | null = null;
let disposeTopTray: (() => void) | null = null;

const SEAL_NUMERALS = ["壹", "贰", "叁"] as const;
const HAN_NUMS = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十"] as const;

function clueOrdinal(index: number): string {
  const n = index + 1;
  if (n <= 10) return `其${HAN_NUMS[n]}`;
  if (n < 20) return `其十${HAN_NUMS[n - 10]}`;
  const tens = Math.floor(n / 10);
  const rem = n % 10;
  return `其${HAN_NUMS[tens]}十${rem ? HAN_NUMS[rem] : ""}`;
}

function flipFromOrigin(target: HTMLElement, originRect: DOMRect, startRotDeg: number, durationMs = 460): void {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const endRect = target.getBoundingClientRect();
  if (!endRect.width || !originRect.width) return;
  const dx = originRect.left + originRect.width / 2 - (endRect.left + endRect.width / 2);
  const dy = originRect.top + originRect.height / 2 - (endRect.top + endRect.height / 2);
  const scale = Math.max(0.18, Math.min(1, originRect.width / endRect.width));
  target.style.transition = "none";
  target.style.transform = `translate(${dx}px, ${dy}px) scale(${scale}) rotate(${startRotDeg}deg)`;
  target.getBoundingClientRect();
  target.style.transition = `transform ${durationMs}ms cubic-bezier(.18, .88, .24, 1)`;
  target.style.transform = "";
}

function beginView(view: "story" | "system" | "title"): number {
  disposeTopTray?.();
  disposeTopTray = null;
  if (view !== "story") heldItem = null;
  activeRuinStage?.destroy();
  activeRuinStage = null;
  activeWellStage?.destroy();
  activeWellStage = null;
  activeWardrobeStage?.destroy();
  activeWardrobeStage = null;
  activeLloydStage?.destroy();
  activeLloydStage = null;
  activeCabinetStage?.destroy();
  activeCabinetStage = null;
  activeDrawerStage?.destroy();
  activeDrawerStage = null;
  activeBehindDeskStage?.destroy();
  activeBehindDeskStage = null;
  activeRegistryStage?.destroy();
  activeRegistryStage = null;
  activeBasementLantern?.destroy();
  activeBasementLantern = null;
  activeAtmosphere?.destroy();
  activeAtmosphere = null;
  activeCrowdMotion?.destroy();
  activeCrowdMotion = null;
  activeSensory?.destroy();
  activeSensory = null;
  activeBanquetTable?.destroy();
  activeBanquetTable = null;
  delete shell.dataset.holdingItem;
  activeSystemBack = null;
  stage.cancel();
  viewEpoch += 1;
  shell.dataset.view = view;
  return viewEpoch;
}

document.addEventListener("keydown", event => {
  if (shell.dataset.view !== "system" || event.key !== "Escape" || event.defaultPrevented || document.querySelector("dialog[open]")) return;
  if (activeSystemBack) {
    event.preventDefault();
    const back = activeSystemBack;
    activeSystemBack = null;
    back();
  }
});

app.addEventListener("click", event => {
  if (shell.dataset.view !== "system" || event.target !== app || !activeSystemBack) return;
  const back = activeSystemBack;
  activeSystemBack = null;
  back();
});

function updateScenery(state: GameState | null): void {
  const art = artForScene(state);
  scenery!.dataset.age = state?.scene === "escape" ? "gone" : String(art.age);
  shell.dataset.tone = art.tone;
  shell.dataset.realm = state && MIRROR_REALM_SCENES.has(state.scene) ? "mirror" : "real";
  // Story views swap the picture themselves once it has loaded.
  if (shell.dataset.view !== "story") stage.setStill(art);
}

const FONT_SCALE_KEY = "snowy-inn-font-scale";
const FONT_SCALES = [
  { id: "sm", label: "小字", scale: 0.88 },
  { id: "md", label: "标准", scale: 1 },
  { id: "lg", label: "大字", scale: 1.18 },
  { id: "xl", label: "特大", scale: 1.36 },
] as const;

let fontScaleIndex = 1;
try {
  const savedFont = window.localStorage.getItem(FONT_SCALE_KEY);
  const found = FONT_SCALES.findIndex(item => item.id === savedFont);
  if (found >= 0) fontScaleIndex = found;
} catch { /* ignore storage access failures */ }

function applyFontScale(): void {
  const preset = FONT_SCALES[fontScaleIndex] ?? FONT_SCALES[1];
  shell.style.setProperty("--narration-scale", String(preset.scale));
  shell.dataset.fontScale = preset.id;
  const button = app.querySelector<HTMLButtonElement>("#font-size-toggle");
  if (button) {
    button.setAttribute("aria-label", `旁白字号：${preset.label}，点击切换（- / =）`);
    button.title = `旁白字号：${preset.label}（点击切换，或按 - / =）`;
    button.querySelector<HTMLElement>(".hud-action-label")!.textContent = preset.label;
    button.querySelectorAll<SVGCircleElement>(".font-pip").forEach((pip, index) => {
      pip.setAttribute("opacity", index <= fontScaleIndex ? "1" : "0.26");
    });
  }
}

function stepFontScale(delta: number, wrap = false): void {
  const next = wrap
    ? (fontScaleIndex + delta + FONT_SCALES.length) % FONT_SCALES.length
    : Math.max(0, Math.min(FONT_SCALES.length - 1, fontScaleIndex + delta));
  if (next === fontScaleIndex) return;
  fontScaleIndex = next;
  try { window.localStorage.setItem(FONT_SCALE_KEY, FONT_SCALES[fontScaleIndex]!.id); } catch { /* ignore */ }
  applyFontScale();
  const toastEl = app.querySelector<HTMLElement>(".top-tray-toast");
  if (toastEl) {
    toastEl.textContent = `旁白字号：${FONT_SCALES[fontScaleIndex]!.label}`;
    toastEl.classList.add("is-visible");
    window.setTimeout(() => toastEl.classList.remove("is-visible"), 1600);
  }
}
applyFontScale();

function refreshAudioToggle(): void {
  const button = app.querySelector<HTMLButtonElement>("#audio-toggle");
  if (!button) return;
  const muted = ambientAudio.isMuted();
  button.setAttribute("aria-pressed", String(muted));
  button.setAttribute("aria-label", muted ? "已静音，开启声音（M）" : "声音开启，静音（M）");
  button.title = muted ? "开启声音（M）" : "静音（M）";
  button.querySelector<HTMLElement>(".hud-action-label")!.textContent = muted ? "静音" : "声音";
}

function toggleAudio(): void {
  ambientAudio.toggleMuted();
  refreshAudioToggle();
}

document.addEventListener("keydown", event => {
  if (event.repeat || event.ctrlKey || event.altKey || event.metaKey
    || document.querySelector('dialog[open], [role="dialog"]:not([hidden])')
    || (event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable]"))) return;
  if (event.key.toLowerCase() === "m") {
    event.preventDefault();
    toggleAudio();
  } else if (event.key === "-" || event.key === "_") {
    event.preventDefault();
    stepFontScale(-1);
  } else if (event.key === "=" || event.key === "+") {
    event.preventDefault();
    stepFontScale(1);
  }
}, { capture: true });

function commitRecords(next: GameRecords): void {
  if (next === records) return;
  if (records.current && next.current?.id === records.current.id
    && next.current.state.inventory.some(item => !records.current!.state.inventory.includes(item))) {
    ambientAudio.playSfx("item");
  }
  records = next;
  game = records.current?.state ?? null;
  recordStore.save(records);
}
// 记录只随实际选择写入；标题、回看和物品页重绘不会增加剧情条目。
function startGame(): void { commitRecords(startJourney(records)); feedback = ""; lastPresentation = null; renderStory(); }
function focusHeading(): void {
  if (recordStore.message) {
    const warning = document.createElement("p");
    warning.className = "save-warning";
    warning.setAttribute("role", "status");
    warning.textContent = recordStore.message;
    app.querySelector(".screen")!.prepend(warning);
  }
  window.scrollTo({ top: 0, behavior: "instant" });
  app.querySelector<HTMLElement>("h1")!.focus({ preventScroll: true });
}
function textButton(text: string, action: () => void, className = "text-button"): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  button.textContent = text;
  const epoch = viewEpoch;
  button.addEventListener("click", () => { if (epoch === viewEpoch && button.isConnected) action(); });
  return button;
}
function addParagraphs(target: HTMLElement, paragraphs: string[]): void {
  for (const text of paragraphs) {
    const paragraph = document.createElement("p");
    paragraph.textContent = text;
    target.append(paragraph);
  }
}

function renderTitle(): void {
  beginView("title");
  ambientAudio.setZone("wind");
  ambientAudio.setMusicMood("title");
  updateScenery(null);
  activeAtmosphere = mountSceneAtmosphere(shell, frame!, { scene: "arrival", tone: "frost", time: "night" });
  const canResume = game !== null && !getScene(game).ending;
  const unlockedCount = unlockedEndingsFromRecords(records).size;
  app.innerHTML = `
    <section class="title-screen screen title-folio" aria-labelledby="game-title">
      <p class="title-era">一八六〇年 · 冬</p>
      <h1 id="game-title" tabindex="-1">雪夜旅馆</h1>
      <p class="title-verse">漫长的风雪里，<br>终于有一扇窗，还亮着灯。</p>
      <div class="title-primary"></div>
      <div class="title-links"></div>
      <p class="title-colophon">行踪自动落笔 · 三封火漆书简 · 六则残章可寻</p>
    </section>`;
  const primary = app.querySelector<HTMLElement>(".title-primary")!;
  const startBtn = textButton("", canResume ? renderStory : startGame, "title-enter-btn");
  const startLabel = document.createElement("span");
  startLabel.textContent = canResume ? "继续探索" : "踏入风雪";
  const startArrow = document.createElement("span");
  startArrow.className = "title-enter-arrow";
  startArrow.setAttribute("aria-hidden", "true");
  startArrow.textContent = "⟶";
  startBtn.append(startLabel, startArrow);
  primary.append(startBtn);

  const links = app.querySelector<HTMLElement>(".title-links")!;
  if (canResume) links.append(textButton("重新启程", renderRestartPrompt, "title-link"));
  if (game && !canResume) links.append(textButton("回看本次终局", renderStory, "title-link"));
  if (game || records.saves?.length) links.append(textButton("火漆封缄与回溯", () => renderSaveShelf(renderTitle), "title-link"));
  if (records.current || records.archives.length) links.append(textButton("往昔旅途手札", () => renderRecordShelf(renderTitle), "title-link"));
  links.append(textButton(`六则残章 · ${unlockedCount} / ${ENDINGS_CATALOG.length}`, () => renderEndingsGallery(renderTitle), "title-link"));
  focusHeading();
}

function renderRestartPrompt(): void {
  beginView("system");
  activeSystemBack = renderTitle;
  app.innerHTML = `
    <section class="story-screen screen folio-slip" aria-labelledby="restart-title">
      <div class="vellum-slip">
        <p class="slip-ornament">— ◇ 重新启程 ◇ —</p>
        <h1 id="restart-title" tabindex="-1">再走一次这条风雪路？</h1>
        <div class="slip-prose">
          <p>眼下的行踪会收进往昔手札，日后仍可翻阅。</p>
          <p>新的旅途将回到风雪初起之时，旧物与抉择不会随行。</p>
        </div>
        <div class="slip-actions"></div>
      </div>
    </section>`;
  const buttons = app.querySelector<HTMLElement>(".slip-actions")!;
  buttons.append(
    textButton("保留行踪", renderTitle, "slip-btn"),
    textButton("重新出发", startGame, "slip-btn slip-btn--primary"),
  );
  focusHeading();
}

function renderStory(): void {
  if (!game) return renderTitle();
  const epoch = beginView("story");
  const snapshot = game;
  if (heldItem !== null && !snapshot.inventory.includes(heldItem)) heldItem = null;
  updateScenery(snapshot);
  const scene = getScene(snapshot);
  const art = artForScene(snapshot);
  const audioProfile = audioProfileForScene(snapshot, art.tone, Boolean(scene.ending));
  ambientAudio.setZone(audioProfile.zone, { nightChop: audioProfile.nightChop });
  ambientAudio.setMusicMood(audioProfile.musicMood);
  const presentation = presentationForScene(snapshot, scene, art);
  const previous = lastPresentation;
  const transition: SceneTransition = scene.ending ? "ending" : previous?.space !== presentation.space ? "move"
    : presentation.mode === "detail" && previous?.scene !== snapshot.scene ? "inspect"
    : previous?.mode === "detail" && presentation.mode !== "detail" ? "return" : "dialogue";
  lastPresentation = { space: presentation.space, mode: presentation.mode, scene: snapshot.scene };
  app.innerHTML = `
    <section class="story-screen scene-overlay" aria-labelledby="scene-title">
      <header class="scene-hud">
        <p class="scene-hud-place"><span class="scene-hud-time"></span><span class="scene-hud-location"></span></p>
        <h1 id="scene-title" class="visually-hidden" tabindex="-1"></h1>
        <div class="top-tray-sensor" aria-hidden="true"></div>
        <div class="top-tray-dock">
          <div class="top-tray">
            <button type="button" class="top-tray-handle" aria-controls="top-tray-content" aria-expanded="false" aria-pressed="false"></button>
            <div class="top-tray-content" id="top-tray-content" inert>
              <div class="top-tray-items" role="group" aria-label="随身物品快取"></div>
              <span class="top-tray-sep" aria-hidden="true"></span>
              <nav class="top-tray-actions" aria-label="游戏菜单"></nav>
            </div>
            <p class="top-tray-toast" role="status"></p>
          </div>
        </div>
      </header>
      <img class="held-item-cursor" alt="" hidden />
    </section>`;
  app.querySelector<HTMLElement>(".scene-hud-time")!.textContent = snapshot.scene === "mirrorEscapeEnding"
    ? "1682 年 · 冬"
    : MIRROR_REALM_SCENES.has(snapshot.scene)
      ? "镜中 · 婚宴雪夜"
      : snapshot.day === 1 && snapshot.time === "night"
        ? "雪夜" : `第 ${snapshot.day} 天 · ${snapshot.time === "night" ? "夜" : "晨"}`;
  app.querySelector<HTMLElement>(".scene-hud-location")!.textContent = scene.location;
  app.querySelector<HTMLElement>("h1")!.textContent = scene.title;
  const hudActions: ReadonlyArray<{ id: string; label: string; aria: string; art: string; title?: string }> = [
    { id: "inventory", label: "细看", aria: "随身物品", art: "/ui/hud-inventory.webp" },
    { id: "history", label: "日记", aria: "旅途日记", art: "/ui/hud-journal.webp" },
    { id: "save-slots", label: "存档", aria: "存档与回溯", art: "/ui/hud-save.webp" },
    { id: "hide-text", label: "观景", aria: "隐藏文字", art: "/ui/hud-hide-text.webp", title: "隐去文字，单独看画面（H）" },
    { id: "back-title", label: "标题", aria: "返回标题", art: "/ui/hud-title.webp" },
  ];
  const hud = app.querySelector<HTMLElement>(".top-tray-actions")!;
  for (const action of hudActions) {
    const button = document.createElement("button");
    button.type = "button";
    button.id = action.id;
    button.className = "hud-action";
    button.setAttribute("aria-label", action.aria);
    if (action.title) button.title = action.title;
    const image = document.createElement("img");
    image.className = "hud-action-art";
    image.src = action.art;
    image.alt = "";
    image.draggable = false;
    image.decoding = "async";
    const caption = document.createElement("span");
    caption.className = "hud-action-label";
    caption.setAttribute("aria-hidden", "true");
    caption.textContent = action.label;
    button.append(image, caption);
    hud.append(button);
  }
  const fontToggle = document.createElement("button");
  fontToggle.type = "button";
  fontToggle.id = "font-size-toggle";
  fontToggle.className = "hud-action";
  fontToggle.innerHTML = `<svg class="hud-action-svg" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
    <defs><radialGradient id="font-bronze" cx="32%" cy="24%" r="80%"><stop stop-color="#b19a69"/><stop offset=".6" stop-color="#736044"/><stop offset="1" stop-color="#302a23"/></radialGradient></defs>
    <circle cx="32" cy="32" r="25" fill="url(#font-bronze)" stroke="#b59a67" stroke-width="1.5"/>
    <circle cx="32" cy="32" r="21" fill="none" stroke="#392f22"/>
    <text x="32" y="38" text-anchor="middle" fill="#f4e0b2" stroke="#302314" stroke-width="2" paint-order="stroke" font-family="Songti SC, STSong, SimSun, serif" font-size="25" font-weight="700">字</text>
    <circle class="font-pip" cx="23" cy="48" r="2.1" fill="#e5cfa0"/>
    <circle class="font-pip" cx="29" cy="48" r="2.1" fill="#e5cfa0"/>
    <circle class="font-pip" cx="35" cy="48" r="2.1" fill="#e5cfa0"/>
    <circle class="font-pip" cx="41" cy="48" r="2.1" fill="#e5cfa0"/>
    </svg><span class="hud-action-label" aria-hidden="true"></span>`;
  fontToggle.addEventListener("click", () => stepFontScale(1, true));
  hud.append(fontToggle);
  applyFontScale();
  const audioToggle = document.createElement("button");
  audioToggle.type = "button";
  audioToggle.id = "audio-toggle";
  audioToggle.className = "hud-action";
  audioToggle.innerHTML = `<svg class="hud-action-svg" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
    <defs><radialGradient id="audio-bronze" cx="32%" cy="24%" r="80%"><stop stop-color="#b19a69"/><stop offset=".6" stop-color="#736044"/><stop offset="1" stop-color="#302a23"/></radialGradient></defs>
    <circle cx="32" cy="32" r="25" fill="url(#audio-bronze)" stroke="#b59a67" stroke-width="1.5"/>
    <circle cx="32" cy="32" r="21" fill="none" stroke="#392f22"/>
    <path d="M19 27h7l8-6v22l-8-6h-7z" fill="#d0b982" stroke="#493a25" stroke-width="1.5"/>
    <path class="audio-waves" d="M39 26q6 6 0 12m4-17q11 11 0 22" fill="none" stroke="#d0b982" stroke-width="2" stroke-linecap="round"/>
    <path class="audio-slash" d="M17 46l30-28" fill="none" stroke="#e0c18e" stroke-width="3" stroke-linecap="round"/>
    </svg><span class="hud-action-label" aria-hidden="true"></span>`;
  audioToggle.addEventListener("click", toggleAudio);
  hud.append(audioToggle);
  refreshAudioToggle();
  const inventoryButton = app.querySelector<HTMLButtonElement>("#inventory")!;
  if (snapshot.inventory.length > 0) {
    const badge = document.createElement("span");
    badge.className = "hud-action-badge";
    badge.setAttribute("aria-hidden", "true");
    badge.textContent = String(snapshot.inventory.length);
    inventoryButton.append(badge);
  }
  inventoryButton.setAttribute("aria-label", snapshot.inventory.length ? `随身物品，${snapshot.inventory.length} 件` : "随身物品");
  inventoryButton.addEventListener("click", () => renderInventory());
  app.querySelector<HTMLButtonElement>("#history")!.addEventListener("click", () => renderJourneyHistory(records.current!.id, undefined, renderStory));
  app.querySelector<HTMLButtonElement>("#save-slots")!.addEventListener("click", () => renderSaveShelf(renderStory));
  app.querySelector<HTMLButtonElement>("#hide-text")!.addEventListener("click", () => stage.toggleText());
  app.querySelector<HTMLButtonElement>("#back-title")!.addEventListener("click", renderTitle);
  const tray = app.querySelector<HTMLElement>(".top-tray")!;
  const trayContent = app.querySelector<HTMLElement>(".top-tray-content")!;
  const trayHandle = app.querySelector<HTMLButtonElement>(".top-tray-handle")!;
  const trayItems = app.querySelector<HTMLElement>(".top-tray-items")!;
  const traySensor = app.querySelector<HTMLElement>(".top-tray-sensor")!;
  const toast = app.querySelector<HTMLElement>(".top-tray-toast")!;
  const cursor = app.querySelector<HTMLImageElement>(".held-item-cursor")!;
  const trayEvents = new AbortController();
  const followPointer = window.matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");
  let pinned = false;
  let hovering = false;
  let closeTimer = 0;
  let toastTimer = 0;
  let pointerPosition: { x: number; y: number } | null = null;
  const slots = new Map<ItemId, HTMLButtonElement>();

  const setTrayOpen = (open: boolean): void => {
    tray.classList.toggle("is-open", open);
    trayContent.inert = !open;
    trayHandle.setAttribute("aria-expanded", String(open));
  };
  const openTray = (): void => {
    window.clearTimeout(closeTimer);
    setTrayOpen(true);
  };
  const scheduleClose = (): void => {
    window.clearTimeout(closeTimer);
    closeTimer = window.setTimeout(() => {
      if (!hovering && !pinned && !tray.contains(document.activeElement)) setTrayOpen(false);
    }, 180);
  };
  const updateHeld = (): void => {
    if (heldItem) shell.dataset.holdingItem = heldItem;
    else delete shell.dataset.holdingItem;
    trayHandle.replaceChildren();
    if (heldItem !== null) {
      const icon = document.createElement("img");
      icon.src = itemArt[heldItem].deskFront;
      icon.alt = "";
      icon.draggable = false;
      trayHandle.append(icon, `手持：${items[heldItem].name} · 右键放下`);
      cursor.src = itemArt[heldItem].deskFront;
    } else {
      trayHandle.textContent = snapshot.inventory.length ? `行囊 · ${snapshot.inventory.length}` : "行囊空着";
    }
    cursor.hidden = heldItem === null || !followPointer.matches || pointerPosition === null;
    for (const [id, slot] of slots) slot.setAttribute("aria-pressed", String(id === heldItem));
  };
  const putDown = (): void => {
    heldItem = null;
    updateHeld();
  };
  for (const id of snapshot.inventory) {
    const slot = document.createElement("button");
    slot.type = "button";
    slot.className = "top-tray-slot";
    slot.setAttribute("aria-label", `${items[id].name}，单击手持，双击或右键细看`);
    const icon = document.createElement("img");
    icon.src = itemArt[id].deskFront;
    icon.alt = "";
    icon.draggable = false;
    const label = document.createElement("span");
    label.className = "top-tray-slot-label";
    label.textContent = items[id].name;
    slot.append(icon, label);
    slot.addEventListener("pointerdown", event => {
      if (event.pointerType === "mouse") event.preventDefault();
    });
    slot.addEventListener("click", () => {
      heldItem = heldItem === id ? null : id;
      if (heldItem !== null) ambientAudio.playSfx("item");
      stage.closeMenu();
      updateHeld();
    });
    slot.addEventListener("dblclick", () => renderInventory(id));
    slot.addEventListener("contextmenu", event => {
      event.preventDefault();
      event.stopPropagation();
      renderInventory(id);
    });
    slots.set(id, slot);
    trayItems.append(slot);
  }
  if (!snapshot.inventory.length) {
    const empty = document.createElement("span");
    empty.className = "top-tray-empty";
    empty.textContent = "行囊空着";
    trayItems.append(empty);
  }
  for (const surface of [traySensor, tray]) {
    surface.addEventListener("pointerenter", event => {
      if (event.pointerType !== "mouse") return;
      hovering = true;
      openTray();
    });
    surface.addEventListener("pointerleave", event => {
      if (event.pointerType !== "mouse") return;
      hovering = false;
      scheduleClose();
    });
  }
  tray.addEventListener("focusin", openTray);
  tray.addEventListener("focusout", scheduleClose);
  tray.addEventListener("keydown", event => {
    if (event.key !== "Escape") event.stopPropagation();
  });
  trayHandle.addEventListener("click", () => {
    pinned = !pinned;
    trayHandle.setAttribute("aria-pressed", String(pinned));
    if (pinned) openTray();
    else {
      trayHandle.blur();
      scheduleClose();
    }
  });
  document.addEventListener("pointermove", event => {
    if (event.pointerType !== "mouse" || !followPointer.matches) return;
    pointerPosition = { x: event.clientX, y: event.clientY };
    cursor.style.left = `${pointerPosition.x + 14}px`;
    cursor.style.top = `${pointerPosition.y + 14}px`;
    cursor.hidden = heldItem === null;
  }, { signal: trayEvents.signal });
  document.documentElement.addEventListener("pointerleave", () => {
    pointerPosition = null;
    cursor.hidden = true;
  }, { signal: trayEvents.signal });
  followPointer.addEventListener("change", updateHeld, { signal: trayEvents.signal });
  document.addEventListener("contextmenu", event => {
    if (heldItem === null) return;
    event.preventDefault();
    putDown();
  }, { signal: trayEvents.signal });
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape" || heldItem === null || document.querySelector("dialog[open], .scene-menu")
      || activeRuinStage || (activeWellStage && shell.dataset.wellStage === "active") || activeWardrobeStage || activeLloydStage || activeCabinetStage || activeDrawerStage || activeBehindDeskStage || activeRegistryStage) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    putDown();
  }, { capture: true, signal: trayEvents.signal });
  disposeTopTray = () => {
    trayEvents.abort();
    window.clearTimeout(closeTimer);
    window.clearTimeout(toastTimer);
  };
  updateHeld();
  if (recordStore.message) {
    const warning = document.createElement("p");
    warning.className = "save-warning";
    warning.setAttribute("role", "status");
    warning.textContent = recordStore.message;
    app.querySelector(".scene-hud")!.after(warning);
  }

  const lead: HTMLElement[] = [];
  if (feedback) {
    const message = document.createElement("p");
    message.className = "item-feedback";
    message.setAttribute("role", "status");
    message.textContent = feedback;
    lead.push(message);
    feedback = "";
  }
  const tail: HTMLElement[] = [];
  if (scene.previewEnd || scene.ending) {
    const note = document.createElement("aside");
    note.className = "preview-end";
    addParagraphs(note, [scene.previewEnd ?? scene.ending!]);
    if (scene.ending) {
      const unlocked = unlockedEndingsFromRecords(records);
      const badge = document.createElement("p");
      badge.className = "ending-tally-badge";
      badge.textContent = `◇ 残章已录 · 已收 ${unlocked.size} / ${ENDINGS_CATALOG.length} 则`;
      note.append(badge);
      note.append(textButton("翻阅六则残章 →", () => renderEndingsGallery(renderStory)));
      if (records.current?.checkpoints?.length) note.append(textButton("从关键节点重玩 →", () => renderCheckpointShelf(renderStory)));
      note.append(textButton("重新踏上旅程 →", startGame));
    }
    tail.push(note);
  }

  let acted = false;
  let puzzleOpen = false;
  const onChoose = (choiceId: string, button: HTMLButtonElement, followupChoice?: string): void => {
      // Allow leaving cleanly from the inline well stage even after direct rope interaction advanced well -> rope* / silverKey.
      if (choiceId === "leave-well" && activeWellStage && shell.dataset.wellStage === "inline" && !acted && epoch === viewEpoch && game) {
        acted = true;
        button.disabled = true;
        activeWellStage.destroy();
        activeWellStage = null;
        if (getScene(game).choices.some(candidate => candidate.id === "leave-rope")) {
          commitRecords(recordChoice(records, "leave-rope"));
        }
        if (game && getScene(game).choices.some(candidate => candidate.id === "leave-well")) {
          commitRecords(recordChoice(records, "leave-well"));
        }
        renderStory();
        return;
      }
      const choice = scene.choices.find(candidate => candidate.id === choiceId);
      // 校验视图和当前规则产物；视觉回调永不补写选择。
      if (!choice || acted || puzzleOpen || epoch !== viewEpoch || game !== snapshot) return;
      if (choice.id === "drink-neighbor-water") ambientAudio.playSfx("sip");
      if (activeBasementLantern?.playWalk(choice.id, () => {
        if (epoch !== viewEpoch || game !== snapshot) return;
        commitRecords(recordChoice(records, choice.id));
        renderStory();
      })) {
        acted = true;
        button.disabled = true;
        return;
      }
      const openRegisterOverlay = (checkInMode: boolean): void => {
        const registryState = game!;
        const journeyId = records.current?.id;
        activeRegistryStage = openRegistryBook(shell, frame!, {
          day: registryState.day,
          checkedIn: registryState.flags.checkedIn,
          checkInMode,
          checkoutHintSeen: registryState.flags.checkoutHintSeen,
          mondExodusDone: !!registryState.flags.mondExodusDone,
          fusion: registryState.fusion,
          playerSignatureDataUrl: loadJourneySignature(journeyId, window.localStorage),
          onStartCheckIn: () => {
            returnToBehindDesk = false;
            activeRegistryStage = null;
            commitRecords(recordChoice(records, "start-check-in"));
            openRegisterOverlay(true);
          },
          onFinishCheckIn: signatureDataUrl => {
            returnToBehindDesk = false;
            activeRegistryStage = null;
            if (signatureDataUrl) saveJourneySignature(journeyId, signatureDataUrl, window.localStorage);
            commitRecords(recordChoice(records, "finish-check-in"));
            renderStory();
          },
          onCheckout: () => {
            returnToBehindDesk = false;
            activeRegistryStage = null;
            commitRecords(recordChoice(records, "write-checkout"));
            renderStory();
          },
          onFarewellCheckout: () => {
            returnToBehindDesk = false;
            activeRegistryStage = null;
            commitRecords(recordChoice(records, "farewell-checkout"));
            renderStory();
          },
          onClose: () => {
            activeRegistryStage = null;
            if ((game?.scene === "registry" || game?.scene === "checkIn")
              && getScene(game).choices.some(candidate => candidate.id === "back-reception")) {
              commitRecords(recordChoice(records, "back-reception"));
            }
            renderStory();
          },
        });
      };

      if (choice.id === "look-registry" || choice.id === "open-registry" || choice.id === "start-check-in" || choice.id === "finish-check-in") {
        ambientAudio.playSfx("page");
        puzzleOpen = true;
        stage.closeMenu();
        if (choice.id !== "finish-check-in") {
          commitRecords(recordChoice(records, choice.id));
        }
        openRegisterOverlay(choice.id === "start-check-in" || choice.id === "finish-check-in");
        return;
      }
      if (choice.id === "search-desk" && !snapshot.inventory.includes("oldLedger")) {
        puzzleOpen = true;
        stage.closeMenu();
        activeDrawerStage = openReceptionDrawer(shell, frame!, {
          onTakeLedger: () => {
            activeDrawerStage = null;
            commitRecords(recordChoice(records, "search-desk"));
            feedback = "已收好：旧账本";
            renderStory();
          },
          onClose: () => { activeDrawerStage = null; renderStory(); },
        });
        return;
      }
      if (choice.id === "inspect-cabinet" || choice.id === "unlock-cabinet") {
        puzzleOpen = true;
        stage.closeMenu();
        activeCabinetStage = openReceptionCabinet(shell, frame!, {
          hasBronzeKey: snapshot.inventory.includes("bronzeKey"),
          alreadyHasPhoto: snapshot.inventory.includes("adultPhoto"),
          startWithKeyInserted: heldItem === "bronzeKey",
          onTakePhoto: () => {
            activeCabinetStage = null;
            const inspected = game!.scene === "reception" ? recordChoice(records, "inspect-cabinet") : records;
            commitRecords(recordChoice(inspected, "unlock-cabinet"));
            feedback = "已收好：旧合影";
            heldItem = null;
            renderStory();
          },
          onClose: () => { activeCabinetStage = null; renderStory(); },
        });
        return;
      }
      const currentWell = wellPuzzleView(snapshot);
      const resumesWell = currentWell && currentWell.stage !== 5
        && ["set-windlass", "wrap-rope", "turn-windlass", "lift-bucket"].includes(choice.id);
      if (choice.id === "pull-rope" || resumesWell) {
        puzzleOpen = true;
        // The first pull is the actual authored action. Merely reopening an
        // unfinished mechanism must not execute its next step automatically.
        if (choice.id === "pull-rope") commitRecords(recordChoice(records, choice.id));
        const initial = game && wellPuzzleView(game);
        if (!initial) { puzzleOpen = false; renderStory(); return; }
        const journeyId = records.current?.id;
        activeWellStage = openWellPuzzle(shell, frame!, initial, snapshot.time, interaction => {
          if (epoch !== viewEpoch || records.current?.id !== journeyId || !game || !wellPuzzleView(game)) return null;
          const before = game;
          const proposal = wellPuzzleAction(before, interaction);
          // The adapter only proposes a known choice; re-check against the
          // latest state before invoking the sole rule/save gate.
          if (proposal.choiceId && getScene(before).choices.some(candidate => candidate.id === proposal.choiceId)) {
            commitRecords(recordChoice(records, proposal.choiceId));
          }
          const view = wellPuzzleView(game!);
          if (!view) return null;
          if (!before.inventory.includes("silverKey") && game!.inventory.includes("silverKey")) feedback = "已收好：银白色钥匙";
          return { view, feedback: proposal.feedback, warning: recordStore.message || undefined };
        }, () => {
          if (epoch !== viewEpoch || records.current?.id !== journeyId) return;
          activeWellStage = null;
          puzzleOpen = false;
          renderStory();
        }, recordStore.message || undefined);
        return;
      }
      if (choice.id === "leave-ring") {
        ruinPryMemory = null;
      }
      if (["inspect-ropes", "untangle-wardrobe", "open-mirror-stage"].includes(choice.id)) {
        puzzleOpen = true;
        const journeyId = records.current?.id;
        const hasBronzeKey = snapshot.inventory.includes("bronzeKey");
        activeWardrobeStage = openWardrobeMirror(shell, frame!, normalizeWardrobeDials(snapshot), (dialIndex, delta) => {
          commitRecords(recordWardrobeDial(records, dialIndex, delta));
          return { dials: normalizeWardrobeDials(game!), warning: recordStore.message || undefined };
        }, () => {
          if (epoch !== viewEpoch || records.current?.id !== journeyId || game?.scene !== "wardrobe" || acted) return;
          acted = true;
          activeWardrobeStage = null;
          puzzleOpen = false;
          const untangled = recordChoice(records, "untangle-wardrobe");
          commitRecords(recordChoice(untangled, "take-bronze-key"));
          feedback = "已收好：古铜色钥匙";
          renderStory();
        }, () => {
          if (epoch === viewEpoch) {
            activeWardrobeStage = null;
            puzzleOpen = false;
            renderStory();
          }
        }, {
          hasBronzeKey,
          isMuted: ambientAudio.isMuted,
          recessClueSeen: !!snapshot.flags.mirrorRecessClueSeen,
          startRaised: choice.id === "open-mirror-stage",
          onInspectRecessClue: () => {
            if (epoch !== viewEpoch || records.current?.id !== journeyId || !game) return;
            commitRecords(recordMirrorRecessClue(records));
          },
          onEnterMirror: () => {
            if (epoch !== viewEpoch || records.current?.id !== journeyId || game?.scene !== "wardrobe" || acted) return;
            if (!getScene(game).choices.some(candidate => candidate.id === "enter-mirror")) return;
            acted = true;
            activeWardrobeStage = null;
            puzzleOpen = false;
            commitRecords(recordChoice(records, "enter-mirror"));
            renderStory();
          },
        });
        return;
      }
      if (choice.id === "adjust-lloyd-box" || choice.id === "take-door-wedge") {
        puzzleOpen = true;
        const journeyId = records.current?.id;
        activeLloydStage = openLloydBoxStage(shell, frame!, {
          initialDials: normalizeLloydBoxDials(snapshot),
          alreadyHasWedge: snapshot.inventory.includes("doorWedge"),
          mapSeen: !!snapshot.flags.lloydMapSeen,
          isMuted: ambientAudio.isMuted,
          onTurn: (slotIndex, delta) => {
            commitRecords(recordLloydBoxTurn(records, slotIndex, delta));
            return { dials: normalizeLloydBoxDials(game!), warning: recordStore.message || undefined };
          },
          onTakeWedge: () => {
            if (epoch !== viewEpoch || records.current?.id !== journeyId || game?.scene !== "mirrorLloydBox" || acted) return;
            acted = true;
            activeLloydStage = null;
            puzzleOpen = false;
            commitRecords(recordChoice(records, "take-door-wedge"));
            feedback = "已收好：锻铁门楔";
            renderStory();
          },
          onClose: () => {
            if (epoch === viewEpoch) {
              activeLloydStage = null;
              puzzleOpen = false;
              renderStory();
            }
          },
        });
        return;
      }
      acted = true;
      button.disabled = true;
      const chosen = recordChoice(records, choice.id);
      commitRecords(followupChoice ? recordChoice(chosen, followupChoice) : chosen);
      const added = game!.inventory.filter(item => !snapshot.inventory.includes(item));
      feedback = added.length ? "已收好：" + added.map(item => items[item].name).join("、")
        : hasLostRing(snapshot, game!) ? "戒指已留在井里。" : "";
      renderStory();
  };

  const openBehindDeskHub = (triggerBtn?: HTMLButtonElement): void => {
    if (acted || puzzleOpen || epoch !== viewEpoch || game !== snapshot) return;
    puzzleOpen = true;
    stage.closeMenu();
    const fallbackBtn = triggerBtn ?? document.createElement("button");
    const hasChoice = (id: string) => scene.choices.some(candidate => candidate.id === id);
    activeBehindDeskStage = openReceptionBehindDesk(shell, frame!, {
      time: snapshot.time,
      canOpenRegistry: hasChoice("look-registry"),
      canSearchDrawer: hasChoice("search-desk"),
      alreadyHasLedger: snapshot.inventory.includes("oldLedger"),
      canInspectCabinet: hasChoice("inspect-cabinet"),
      alreadyHasPhoto: snapshot.inventory.includes("adultPhoto"),
      canSitBehindDesk: hasChoice("approach-empty-desk"),
      onOpenRegistry: () => {
        activeBehindDeskStage = null;
        puzzleOpen = false;
        returnToBehindDesk = true;
        onChoose("look-registry", fallbackBtn);
      },
      onOpenDrawer: () => {
        activeBehindDeskStage = null;
        puzzleOpen = false;
        returnToBehindDesk = true;
        onChoose("search-desk", fallbackBtn);
      },
      onOpenCabinet: () => {
        activeBehindDeskStage = null;
        puzzleOpen = false;
        returnToBehindDesk = true;
        onChoose("inspect-cabinet", fallbackBtn);
      },
      onSitBehindDesk: () => {
        activeBehindDeskStage = null;
        puzzleOpen = false;
        returnToBehindDesk = false;
        onChoose("approach-empty-desk", fallbackBtn);
      },
      onClose: () => {
        activeBehindDeskStage = null;
        puzzleOpen = false;
        returnToBehindDesk = false;
      },
    });
  };

  const readingKey = JSON.stringify([records.current?.id, snapshot.scene, scene.paragraphs]);
  const speaker = snapshot.scene === "wallVoice" || snapshot.scene === "wallVoiceReply" ? "wall"
    : snapshot.scene === "newGuest" ? "guest"
    : ["mirrorEdwardRoom", "mirrorEdwardTalk", "mirrorEdwardWhy", "mirrorLobbyDoor"].includes(snapshot.scene) ? "edward"
    : ["mirrorBanquet", "mirrorLobby", "mirrorMondTalk", "mirrorCouncil", "mirrorExodus"].includes(snapshot.scene) ? "mond" : "emily";
  void stage.present({
    art, mode: presentation.mode, groups: presentation.groups, transition,
    realm: MIRROR_REALM_SCENES.has(snapshot.scene) ? "mirror" : "real",
    title: scene.title, paragraphs: scene.paragraphs, lead, tail, onChoose,
    onActivateGroup: (group, trigger) => {
      if (group.id === "reception-counter") {
        openBehindDeskHub(trigger);
        return true;
      }
      return false;
    },
    speaker,
    onSpeak: (who, pitchShift) => ambientAudio.playSpeechBlip(who, pitchShift),
    onUseItemOnGroup: (group, trigger) => {
      if (heldItem === null) return false;
      const hasChoice = (id: string): boolean => scene.choices.some(choice => choice.id === id);
      const groupHas = (...ids: string[]): boolean => group.choices.some(choice => ids.includes(choice.id));
      let choiceId: string | undefined;
      let release = false;
      if (heldItem === "ring" && (group.id === "well" || groupHas("drop-ring", "well"))) {
        if (hasChoice("drop-ring")) choiceId = "drop-ring";
        else if (snapshot.scene === "entrance" && hasChoice("well")) choiceId = "well";
      } else if (heldItem === "bronzeKey" && (group.id === "desk-cabinet" || group.id === "reception-counter" || groupHas("unlock-cabinet", "inspect-cabinet"))) {
        if (snapshot.scene === "cabinet" && hasChoice("unlock-cabinet")) choiceId = "unlock-cabinet";
        else if (snapshot.scene === "reception" && hasChoice("inspect-cabinet")) choiceId = "inspect-cabinet";
      } else if (heldItem === "silverKey" && (group.id === "basement-door" || groupHas("unlock-basement", "basement-door"))) {
        if (hasChoice("unlock-basement")) { choiceId = "unlock-basement"; release = true; }
        else if (snapshot.scene === "groundHall" && hasChoice("basement-door")) choiceId = "basement-door";
      } else if (heldItem === "roomKey" && (group.id === "own-room" || groupHas("back-room"))) {
        if (hasChoice("back-room")) { choiceId = "back-room"; release = true; }
      } else if (heldItem === "doorWedge" && (group.id === "mirror-lobby-door" || groupHas("wedge-and-escape", "inspect-lobby-door"))) {
        if (hasChoice("wedge-and-escape")) { choiceId = "wedge-and-escape"; release = true; }
        else if (hasChoice("inspect-lobby-door")) choiceId = "inspect-lobby-door";
      } else if (heldItem === "doorWedge" && (group.id === "mirror-edward" || groupHas("ask-edward-why", "talk-mirror-edward"))) {
        if (hasChoice("ask-edward-why")) choiceId = "ask-edward-why";
        else if (hasChoice("talk-mirror-edward")) choiceId = "talk-mirror-edward";
      } else if (heldItem === "samTally" && (group.id === "front-desk" || snapshot.scene === "truthHub")) {
        choiceId = ["ask-sam-tally", "meet-mirror-evidence", "confront-basement"].find(hasChoice);
      } else if (heldItem === "edwardNote" && (group.id === "front-desk" || snapshot.scene === "truthHub")) {
        choiceId = ["ask-edward-night", "meet-mirror-evidence", "confront-basement"].find(hasChoice);
      } else if ((group.id === "front-desk" || snapshot.scene === "truthHub")
        && (heldItem === "adultPhoto" || heldItem === "portrait" || heldItem === "oldLedger" || heldItem === "ring")) {
        const evidenceChoice = { adultPhoto: "show-photo", portrait: "show-portrait", oldLedger: "show-ledger", ring: "show-ring" }[heldItem];
        choiceId = [evidenceChoice, "confront-basement", "ask-rescue"].find(hasChoice);
      }
      if (choiceId) {
        const followupChoice = choiceId === "meet-mirror-evidence"
          ? heldItem === "samTally" ? "ask-sam-tally" : "ask-edward-night"
          : undefined;
        if (release) putDown();
        onChoose(choiceId, trigger, followupChoice);
      } else {
        window.clearTimeout(toastTimer);
        toast.textContent = `“${items[heldItem].name}”在这里用不上。`;
        toast.classList.add("is-visible");
        toastTimer = window.setTimeout(() => toast.classList.remove("is-visible"), 1800);
      }
      return true;
    },
    initialPage: readingMark?.key === readingKey ? readingMark.page : undefined,
    onPageChange: page => {
      if (readingMark?.key === readingKey && readingMark.page !== page) ambientAudio.playSfx("page");
      readingMark = { key: readingKey, page };
    },
    onReady: () => {
      if (epoch !== viewEpoch || game !== snapshot) return;
      if (transition === "move" && !BASEMENT_LANTERN_SCENES.has(snapshot.scene)
        && !["underwater", "underwaterRescue", "drownedEnding"].includes(snapshot.scene)) ambientAudio.playSfx("step");
      if (BASEMENT_LANTERN_SCENES.has(snapshot.scene)) {
        activeBasementLantern = mountBasementLantern(shell, frame!, snapshot.scene);
      } else {
        activeAtmosphere = mountSceneAtmosphere(shell, frame!, { scene: snapshot.scene, tone: art.tone, time: snapshot.time, edwardDoorOpen: !!snapshot.flags.edwardReasonHeard });
      }
      if (!snapshot.flags.mondExodusDone && (snapshot.scene === "mirrorBanquet" || snapshot.scene === "mirrorLobby"
        || (snapshot.scene === "mirrorLobbyDoor" && !snapshot.flags.edwardReasonHeard))) {
        activeCrowdMotion = mountMirrorCrowdMotion(shell, frame!, snapshot.scene);
      }
      activeSensory = mountSceneSensory(shell, frame!, snapshot, {
        onTapDrip: () => ambientAudio.playSfx("drip"),
      });
      if (snapshot.scene === "banquetTable") {
        activeBanquetTable = mountBanquetTableLayer(frame!);
      }
      if (snapshot.scene === "reception" && returnToBehindDesk) {
        returnToBehindDesk = false;
        if (presentation.groups.some(group => group.id === "reception-counter")) {
          openBehindDeskHub();
        }
      }
      if (["well", "ropeSlips", "ropeOnWindlass", "ropeWrapped", "ropeWoundOnce", "ropeWoundTwice", "ringDropped", "silverKey"].includes(snapshot.scene)) {
        const journeyId = records.current?.id;
        const canPullRope = snapshot.scene === "well" && scene.choices.some(candidate => candidate.id === "pull-rope");
        const existingWell = wellPuzzleView(snapshot);
        const isIdleWell = !canPullRope && (!existingWell || existingWell.stage === 5);
        const initialWell = existingWell ?? {
          stage: 0 as const,
          title: "井绳与旧轱辘",
          description: isIdleWell
            ? "井绳垂在暗水里，木辘轳静静架在井口。"
            : "井绳似乎被什么东西拉得很紧。直接顺着木轴向左拨进凹槽，或握住右侧摇把试探。",
          hint: "先把湿滑的井绳向左拨进木轴中央凹槽，再握稳松绳头并摇转右侧铁摇把。",
        };
        activeWellStage = openWellPuzzle(shell, frame!, initialWell, snapshot.time, interaction => {
          if (epoch !== viewEpoch || records.current?.id !== journeyId || !game) return null;
          if (isIdleWell) {
            const idleMsg = interaction === "crank"
              ? "木辘轳空转了一圈，井底没有挂着重物。"
              : "湿麻绳在水里晃了晃，井底空荡荡的，只带起一圈冷波。";
            return { view: initialWell, feedback: idleMsg };
          }
          // If still on 'well', transparently commit 'pull-rope' on the player's very first physical gesture!
          if (game.scene === "well" && getScene(game).choices.some(candidate => candidate.id === "pull-rope")) {
            commitRecords(recordChoice(records, "pull-rope"));
          }
          if (!game || !wellPuzzleView(game)) return null;
          const before = game;
          const proposal = wellPuzzleAction(before, interaction);
          if (proposal.choiceId && getScene(before).choices.some(candidate => candidate.id === proposal.choiceId)) {
            commitRecords(recordChoice(records, proposal.choiceId));
          }
          const view = wellPuzzleView(game!);
          if (!view) return null;
          if (!before.inventory.includes("silverKey") && game!.inventory.includes("silverKey")) {
            feedback = "已收好：银白色钥匙";
            window.setTimeout(() => {
              if (epoch === viewEpoch && records.current?.id === journeyId) renderStory();
            }, 380);
          }
          return { view, feedback: proposal.feedback, warning: recordStore.message || undefined };
        }, () => {
          if (epoch !== viewEpoch || records.current?.id !== journeyId) return;
          activeWellStage = null;
          renderStory();
        }, recordStore.message || undefined, {
          inline: true,
          idle: isIdleWell,
          startQuiet: snapshot.scene === "well" || snapshot.scene === "ringDropped" || snapshot.scene === "silverKey",
        });
      }
      if (snapshot.scene === "ringFind" && !snapshot.flags.ringFound) {
        const journeyId = records.current?.id ?? "";
        const initial = ruinPryMemory?.journeyId === journeyId ? ruinPryMemory.snapshot : undefined;
        activeRuinStage = mountRuinsRingStage({
          shell,
          frame: frame!,
          time: snapshot.time,
          initial,
          onProgress: progress => {
            if (records.current?.id === journeyId) {
              ruinPryMemory = { journeyId, snapshot: progress };
            }
          },
          onSolved: () => {
            if (epoch !== viewEpoch || records.current?.id !== journeyId || game !== snapshot || acted) return;
            acted = true;
            ruinPryMemory = null;
            activeRuinStage?.destroy();
            activeRuinStage = null;
            const uncovered = recordChoice(records, "uncover-ring");
            commitRecords(recordChoice(uncovered, "take-ring"));
            feedback = "已收好：戒指";
            renderStory();
          },
        });
      }
    },
  });
}

function renderInventory(initialHold?: ItemId): void {
  if (!game) return renderTitle();
  beginView("system");
  activeSystemBack = renderStory;
  const snapshot = game;
  let notebookPage = 0;

  app.innerHTML = `
    <section class="story-screen screen folio-desk" aria-labelledby="inventory-title">
      <header class="artifact-bar">
        <button class="ink-back-btn" type="button">‹ 离开木案</button>
        <h1 id="inventory-title" tabindex="-1" class="visually-hidden">随身器物与手记木案</h1>
        <span class="artifact-whisper">器物 ${snapshot.inventory.length} 件 · 手记 ${knownClues(snapshot).length} 则</span>
      </header>
      <div class="desk-stage">
        <div class="desk-table-layer">
          <img class="desk-surface-bg" src="/ui/desk-surface.webp" alt="" aria-hidden="true" draggable="false" />
          <div class="desk-items-field" role="group" aria-label="摆放在木案上的随身物品"></div>
          <aside class="pocket-notebook" aria-label="摊开的随身夹页手记本">
            <img class="pocket-notebook-bg" src="/ui/pocket-notebook.webp" alt="" aria-hidden="true" draggable="false" />
            <button class="pocket-surface-hit" type="button" aria-label="拿近翻阅夹页手记"></button>
            <div class="pocket-spread"></div>
          </aside>
        </div>
        <div class="desk-hand-overlay" hidden></div>
      </div>
    </section>`;

  const deskStage = app.querySelector<HTMLElement>(".desk-stage")!;
  const itemsField = deskStage.querySelector<HTMLElement>(".desk-items-field")!;
  const pocketNotebook = deskStage.querySelector<HTMLElement>(".pocket-notebook")!;
  const pocketSpread = pocketNotebook.querySelector<HTMLElement>(".pocket-spread")!;
  const handOverlay = deskStage.querySelector<HTMLElement>(".desk-hand-overlay")!;
  const headerWhisper = app.querySelector<HTMLElement>(".artifact-whisper")!;
  const headingEl = app.querySelector<HTMLElement>("#inventory-title")!;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  let heldOrigin: HTMLElement | null = null;
  let heldStageTarget: HTMLElement | null = null;
  let heldRot = 0;
  let isAnimatingClose = false;

  app.querySelector<HTMLButtonElement>(".ink-back-btn")!.addEventListener("click", renderStory);

  function renderPocketPages(host: HTMLElement, page: number, interactive: boolean): void {
    const clues = knownClues(game!);
    const perPage = 4;
    const spreadSize = perPage * 2;
    const totalPages = Math.max(1, Math.ceil(clues.length / spreadSize));
    notebookPage = Math.max(0, Math.min(totalPages - 1, page));
    const slice = clues.slice(notebookPage * spreadSize, (notebookPage + 1) * spreadSize);
    const leftClues = slice.slice(0, perPage);
    const rightClues = slice.slice(perPage);

    headerWhisper.textContent = `器物 ${game!.inventory.length} 件 · 手记 ${clues.length} 则`;

    host.innerHTML = `
      <div class="pocket-leaf pocket-leaf--left">
        <div>
          <div class="pocket-head"><span>夹页手记</span><small>${clues.length ? `共 ${clues.length} 则` : "未记"}</small></div>
          <div class="pocket-clues pocket-clues--left"></div>
        </div>
        <div class="pocket-foot">
          <button class="pocket-mini-btn pocket-prev" type="button">‹ 前页</button>
          <span>${notebookPage * 2 + 1}</span>
        </div>
      </div>
      <div class="pocket-leaf pocket-leaf--right">
        <div>
          <div class="pocket-head"><span>疑点备忘</span><small>${totalPages > 1 ? `第 ${notebookPage + 1}/${totalPages} 折` : "折页"}</small></div>
          <div class="pocket-clues pocket-clues--right"></div>
        </div>
        <div class="pocket-foot">
          <span>${notebookPage * 2 + 2}</span>
          <button class="pocket-mini-btn pocket-next" type="button">后页 ›</button>
          <button class="pocket-mini-btn pocket-action" type="button"></button>
        </div>
      </div>`;

    const leftHost = host.querySelector<HTMLElement>(".pocket-clues--left")!;
    const rightHost = host.querySelector<HTMLElement>(".pocket-clues--right")!;

    if (!clues.length) {
      const empty = document.createElement("p");
      empty.className = "pocket-clue pocket-clue--empty";
      empty.textContent = "纸页尚空，沿途尚未记下可疑之处。";
      leftHost.append(empty);
    } else {
      leftClues.forEach((clue, idx) => {
        const p = document.createElement("p");
        p.className = "pocket-clue";
        p.textContent = `${clueOrdinal(notebookPage * spreadSize + idx)}、${clue}`;
        leftHost.append(p);
      });
      rightClues.forEach((clue, idx) => {
        const p = document.createElement("p");
        p.className = "pocket-clue";
        p.textContent = `${clueOrdinal(notebookPage * spreadSize + perPage + idx)}、${clue}`;
        rightHost.append(p);
      });
    }

    const prevBtn = host.querySelector<HTMLButtonElement>(".pocket-prev")!;
    const nextBtn = host.querySelector<HTMLButtonElement>(".pocket-next")!;
    const actBtn = host.querySelector<HTMLButtonElement>(".pocket-action")!;
    prevBtn.disabled = notebookPage === 0;
    nextBtn.disabled = notebookPage >= totalPages - 1;
    prevBtn.hidden = totalPages <= 1;
    nextBtn.hidden = totalPages <= 1;

    prevBtn.addEventListener("click", event => {
      event.stopPropagation();
      ambientAudio.playSfx("page");
      renderPocketPages(host, notebookPage - 1, interactive);
      if (interactive) renderPocketPages(pocketSpread, notebookPage, false);
    });
    nextBtn.addEventListener("click", event => {
      event.stopPropagation();
      ambientAudio.playSfx("page");
      renderPocketPages(host, notebookPage + 1, interactive);
      if (interactive) renderPocketPages(pocketSpread, notebookPage, false);
    });

    if (interactive) {
      actBtn.textContent = "放回木案";
      actBtn.addEventListener("click", event => {
        event.stopPropagation();
        putDownHeld();
      });
    } else {
      actBtn.textContent = "凑近翻阅";
      actBtn.addEventListener("click", event => {
        event.stopPropagation();
        focusPocketNotebook();
      });
    }
  }

  function finishClose(returnFocusEl: HTMLElement | null): void {
    isAnimatingClose = false;
    handOverlay.hidden = true;
    handOverlay.replaceChildren();
    delete deskStage.dataset.holding;
    heldOrigin?.classList.remove("is-held");
    heldOrigin = null;
    heldStageTarget = null;
    activeSystemBack = renderStory;
    if (returnFocusEl?.isConnected) returnFocusEl.focus({ preventScroll: true });
    else headingEl.focus({ preventScroll: true });
  }

  function putDownHeld(): void {
    if (!deskStage.dataset.holding || isAnimatingClose) return;
    const returnEl = heldOrigin;
    const stageEl = heldStageTarget;
    if (!reducedMotion.matches && returnEl && stageEl) {
      isAnimatingClose = true;
      const originRect = returnEl.getBoundingClientRect();
      const currentRect = stageEl.getBoundingClientRect();
      if (originRect.width > 0 && currentRect.width > 0) {
        const dx = originRect.left + originRect.width / 2 - (currentRect.left + currentRect.width / 2);
        const dy = originRect.top + originRect.height / 2 - (currentRect.top + currentRect.height / 2);
        const scale = Math.max(0.18, Math.min(1, originRect.width / currentRect.width));
        stageEl.style.transition = "transform 300ms cubic-bezier(.3, .7, .3, 1), opacity 240ms ease";
        stageEl.style.transform = `translate(${dx}px, ${dy}px) scale(${scale}) rotate(${heldRot}deg)`;
        const prose = handOverlay.querySelector<HTMLElement>(".hand-prose");
        if (prose) {
          prose.style.transition = "opacity 200ms ease, transform 220ms ease";
          prose.style.opacity = "0";
          prose.style.transform = "translateY(8px)";
        }
        window.setTimeout(() => {
          if (deskStage.isConnected) finishClose(returnEl);
        }, 290);
        return;
      }
    }
    finishClose(returnEl);
  }

  function pickUpDeskItem(item: ItemId, trigger: HTMLButtonElement | null, animate = true): void {
    if (isAnimatingClose) return;
    commitRecords(recordItemInspection(records, item));
    renderPocketPages(pocketSpread, notebookPage, false);

    const art = itemArt[item];
    const originRect = trigger?.getBoundingClientRect();
    heldOrigin = trigger;
    heldRot = art.deskPos.rot;
    trigger?.classList.add("is-held");
    deskStage.dataset.holding = item;
    activeSystemBack = putDownHeld;

    handOverlay.innerHTML = `
      <div class="hand-panel hand-panel--item">
        <div class="hand-stage-host"></div>
        <div class="hand-prose">
          <p class="wing-kicker">手中端详</p>
          <h2 tabindex="-1"></h2>
          <div class="hand-prose-divider" aria-hidden="true"></div>
          <div class="hand-prose-body"></div>
          <div class="hand-prose-actions">
            <button class="ink-back-btn hand-putback" type="button">放回桌面</button>
          </div>
        </div>
      </div>`;

    handOverlay.querySelector<HTMLElement>("h2")!.textContent = items[item].name;
    const stageHost = handOverlay.querySelector<HTMLElement>(".hand-stage-host")!;
    mountItemViewer(stageHost, {
      art,
      name: items[item].name,
      lines: items[item].description(game!),
      useDeskCutout: true,
    });
    const proseBody = handOverlay.querySelector<HTMLElement>(".hand-prose-body")!;
    const notesEl = stageHost.querySelector<HTMLElement>(".item-notes");
    const descEl = stageHost.querySelector<HTMLElement>(".item-description");
    if (notesEl) proseBody.append(notesEl);
    if (descEl) proseBody.append(descEl);

    const putBackBtn = handOverlay.querySelector<HTMLButtonElement>(".hand-putback")!;
    putBackBtn.addEventListener("click", putDownHeld);

    handOverlay.hidden = false;
    const itemStage = stageHost.querySelector<HTMLElement>(".item-stage")!;
    heldStageTarget = itemStage;
    if (animate && originRect && originRect.width > 0) {
      flipFromOrigin(itemStage, originRect, heldRot, 460);
    }
    handOverlay.querySelector<HTMLElement>("h2")!.focus({ preventScroll: true });
  }

  function focusPocketNotebook(): void {
    if (isAnimatingClose) return;
    const surfaceBtn = pocketNotebook.querySelector<HTMLButtonElement>(".pocket-surface-hit")!;
    const originRect = pocketNotebook.getBoundingClientRect();
    heldOrigin = pocketNotebook;
    heldRot = -1.6;
    pocketNotebook.classList.add("is-held");
    deskStage.dataset.holding = "notebook";
    activeSystemBack = putDownHeld;

    handOverlay.innerHTML = `
      <div class="hand-panel hand-panel--notebook" role="dialog" aria-label="夹页手记本">
        <img class="pocket-notebook-bg" src="/ui/pocket-notebook.webp" alt="" aria-hidden="true" draggable="false" />
        <div class="pocket-spread"></div>
      </div>`;

    const panel = handOverlay.querySelector<HTMLElement>(".hand-panel--notebook")!;
    const spreadHost = panel.querySelector<HTMLElement>(".pocket-spread")!;
    renderPocketPages(spreadHost, notebookPage, true);
    handOverlay.hidden = false;
    heldStageTarget = panel;
    if (originRect.width > 0) {
      flipFromOrigin(panel, originRect, -1.6, 440);
    }
    panel.querySelector<HTMLButtonElement>(".pocket-action")?.focus({ preventScroll: true });
    surfaceBtn.blur();
  }

  handOverlay.addEventListener("click", event => {
    if (event.target === handOverlay) putDownHeld();
  });

  pocketNotebook.querySelector<HTMLButtonElement>(".pocket-surface-hit")!.addEventListener("click", focusPocketNotebook);
  renderPocketPages(pocketSpread, 0, false);

  const deskButtons = new Map<ItemId, HTMLButtonElement>();
  if (snapshot.inventory.length === 0) {
    const empty = document.createElement("p");
    empty.className = "desk-empty-whisper";
    empty.textContent = "木案空空，风雪里还没有拾回旧物。";
    itemsField.append(empty);
  } else {
    for (const item of snapshot.inventory) {
      const art = itemArt[item];
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "desk-item";
      btn.dataset.item = item;
      btn.style.left = `${art.deskPos.x}%`;
      btn.style.top = `${art.deskPos.y}%`;
      btn.style.width = `${art.deskPos.w}%`;
      btn.style.setProperty("--desk-rot", `${art.deskPos.rot}deg`);
      btn.setAttribute("aria-label", `拿起查看${items[item].name}`);
      const img = document.createElement("img");
      img.src = art.deskFront;
      img.alt = "";
      img.draggable = false;
      img.decoding = "async";
      const tag = document.createElement("span");
      tag.className = "desk-item-tag";
      tag.setAttribute("aria-hidden", "true");
      tag.textContent = items[item].name;
      btn.append(img, tag);
      btn.addEventListener("click", () => pickUpDeskItem(item, btn, true));
      itemsField.append(btn);
      deskButtons.set(item, btn);
    }
  }

  if (initialHold && deskButtons.has(initialHold)) {
    pickUpDeskItem(initialHold, deskButtons.get(initialHold)!, false);
  } else {
    focusHeading();
  }
}

function renderEndingsGallery(back: () => void): void {
  beginView("system");
  activeSystemBack = back;
  const unlocked = unlockedEndingsFromRecords(records);
  app.innerHTML = `
    <section class="story-screen screen folio-seals folio-endings" aria-labelledby="endings-title">
      <header class="artifact-bar">
        <button class="ink-back-btn" type="button">‹ 离开书案</button>
        <span class="artifact-whisper">已收录 ${unlocked.size} / ${ENDINGS_CATALOG.length} 则残章</span>
      </header>
      <div class="seals-desk-stage">
        <img class="desk-surface-bg" src="/ui/desk-surface.webp" alt="" aria-hidden="true" draggable="false" />
        <div class="seals-desk-overlay">
          <div class="seals-header">
            <p class="wing-kicker">旅馆终章</p>
            <h1 id="endings-title" tabindex="-1">六则残章</h1>
            <p class="seals-sub">风雪深处藏着六种去向。已抵达的终局会落印成画；未启封者仅留一纸隐晦诗签，不泄谜底。</p>
          </div>
          <div class="endings-grid"></div>
        </div>
      </div>
    </section>`;
  app.querySelector<HTMLButtonElement>(".ink-back-btn")!.addEventListener("click", back);
  const grid = app.querySelector<HTMLElement>(".endings-grid")!;
  const tilts = [-1.4, 0.7, 1.5, -0.9, 0.8, -1.2];
  ENDINGS_CATALOG.forEach((entry, index) => {
    const isUnlocked = unlocked.has(entry.title);
    const card = document.createElement("article");
    card.className = `seal-envelope ending-folio-card ${isUnlocked ? "is-sealed" : "is-blank"}`;
    card.style.setProperty("--seal-tilt", `${tilts[index] ?? 0}deg`);

    const paperBg = document.createElement("img");
    paperBg.className = "seal-paper-bg";
    paperBg.src = "/ui/desk-paper-back.webp";
    paperBg.alt = "";
    paperBg.setAttribute("aria-hidden", "true");
    paperBg.draggable = false;

    const inner = document.createElement("div");
    inner.className = "seal-inner";

    const head = document.createElement("div");
    head.className = "seal-head";
    const num = document.createElement("p");
    num.className = "seal-numeral";
    num.textContent = isUnlocked ? entry.title : `残章 · ${["壹", "贰", "叁", "肆", "伍", "陆"][index]}`;
    const seal = document.createElement("div");
    seal.className = `wax-medallion ${isUnlocked ? "is-crimson" : "is-hollow"}`;
    seal.setAttribute("aria-hidden", "true");
    seal.textContent = isUnlocked ? entry.seal : "未";
    head.append(num, seal);

    const body = document.createElement("div");
    body.className = "seal-body";
    if (isUnlocked) {
      const thumb = document.createElement("figure");
      thumb.className = "seal-thumb ending-thumb";
      const img = document.createElement("img");
      img.src = entry.artSrc;
      img.alt = entry.title;
      img.draggable = false;
      img.decoding = "async";
      thumb.append(img);
      const epilogue = document.createElement("p");
      epilogue.className = "ending-verse";
      epilogue.textContent = entry.epilogue;
      body.append(thumb, epilogue);
    } else {
      const veil = document.createElement("div");
      veil.className = "ending-locked-veil";
      veil.setAttribute("aria-hidden", "true");
      veil.textContent = "— 尚未抵达 —";
      const hint = document.createElement("p");
      hint.className = "ending-verse ending-verse--hint";
      hint.textContent = `「${entry.hint}」`;
      body.append(veil, hint);
    }

    inner.append(head, body);
    card.append(paperBg, inner);
    grid.append(card);
  });
  focusHeading();
}

function renderSaveShelf(back: () => void, notice = ""): void {
  beginView("system");
  activeSystemBack = back;
  const checkpoints = records.current?.checkpoints ?? [];
  app.innerHTML = `
    <section class="story-screen screen folio-seals" aria-labelledby="save-title">
      <header class="artifact-bar">
        <button class="ink-back-btn" type="button">‹ 离开书案</button>
        <span class="artifact-whisper">行踪自动落笔 · 三封火漆书简</span>
      </header>
      <div class="seals-desk-stage">
        <img class="desk-surface-bg" src="/ui/desk-surface.webp" alt="" aria-hidden="true" draggable="false" />
        <div class="seals-desk-overlay">
          <div class="seals-header">
            <p class="wing-kicker">火漆封缄</p>
            <h1 id="save-title" tabindex="-1">封缄与回溯</h1>
            <p class="seals-sub">每一步抉择皆自动留痕；三封羊皮书简可封存不同时刻，启封旧信前，眼下的旅程会先收进手札。</p>
          </div>
          <div class="seal-triptych"></div>
          <div class="trail-host"></div>
        </div>
      </div>
    </section>`;
  app.querySelector<HTMLButtonElement>(".ink-back-btn")!.addEventListener("click", back);
  if (notice) {
    const status = document.createElement("p");
    status.className = "seal-notice";
    status.setAttribute("role", "status");
    status.textContent = `◇ ${notice}`;
    app.querySelector<HTMLElement>(".seals-header")!.append(status);
  }
  const triptych = app.querySelector<HTMLElement>(".seal-triptych")!;
  const tiltDeg = [-1.7, 0.5, 1.9];
  for (let slot = 1; slot <= 3; slot++) {
    const saved = records.saves?.find(item => item.slot === slot);
    const card = document.createElement("article");
    card.className = `seal-envelope ${saved ? "is-sealed" : "is-blank"}`;
    card.style.setProperty("--seal-tilt", `${tiltDeg[slot - 1]}deg`);

    const paperBg = document.createElement("img");
    paperBg.className = "seal-paper-bg";
    paperBg.src = "/ui/desk-paper-back.webp";
    paperBg.alt = "";
    paperBg.setAttribute("aria-hidden", "true");
    paperBg.draggable = false;

    const inner = document.createElement("div");
    inner.className = "seal-inner";

    const head = document.createElement("div");
    head.className = "seal-head";
    const num = document.createElement("p");
    num.className = "seal-numeral";
    num.textContent = `书简 · ${SEAL_NUMERALS[slot - 1]}`;
    const seal = document.createElement("div");
    seal.className = `wax-medallion ${saved ? "is-crimson" : "is-hollow"}`;
    seal.setAttribute("aria-hidden", "true");
    seal.textContent = saved ? SEAL_NUMERALS[slot - 1]! : "空";
    head.append(num, seal);

    const body = document.createElement("div");
    body.className = "seal-body";
    if (saved) {
      const snapState = saved.snapshot.state;
      const thumbWrap = document.createElement("figure");
      thumbWrap.className = "seal-thumb";
      const thumbImg = document.createElement("img");
      thumbImg.src = artForScene(snapState).src;
      thumbImg.alt = "";
      thumbImg.draggable = false;
      thumbImg.decoding = "async";
      const thumbMeta = document.createElement("figcaption");
      const timeLabel = snapState.scene === "mirrorEscapeEnding"
        ? "1682 年 · 冬"
        : MIRROR_REALM_SCENES.has(snapState.scene)
          ? "镜中 · 婚宴夜"
          : `第 ${snapState.day} 天 · ${snapState.time === "night" ? "夜" : "晨"}`;
      thumbMeta.textContent = `${timeLabel} · 随身 ${snapState.inventory.length} 件`;
      thumbWrap.append(thumbImg, thumbMeta);
      body.append(thumbWrap);
    } else {
      const blankOrnament = document.createElement("p");
      blankOrnament.className = "seal-blank-mark";
      blankOrnament.setAttribute("aria-hidden", "true");
      blankOrnament.textContent = "— ◇ —";
      body.append(blankOrnament);
    }

    const chapter = document.createElement("h2");
    chapter.className = "seal-chapter";
    chapter.textContent = saved ? `「${saved.title}」` : "空白信笺";

    const time = document.createElement("p");
    time.className = "seal-time";
    time.textContent = saved ? new Date(saved.savedAt).toLocaleString("zh-CN") : "尚未落印，可封存此刻风雪";
    body.append(chapter, time);

    const actions = document.createElement("div");
    actions.className = "seal-actions";
    if (saved) {
      actions.append(textButton("启封续行", () => renderSaveConfirm(slot, "load", back), "seal-ink-btn seal-ink-btn--primary"));
    }
    if (game) {
      actions.append(
        textButton(
          saved ? "重新落印" : "落印封存",
          () => {
            if (saved) return renderSaveConfirm(slot, "overwrite", back);
            commitRecords(saveManualSlot(records, slot));
            renderSaveShelf(back, recordStore.message ? "" : `已落印封存于「书简 · ${SEAL_NUMERALS[slot - 1]}」`);
          },
          saved ? "seal-ink-btn seal-ink-btn--muted" : "seal-ink-btn seal-ink-btn--primary",
        ),
      );
    }
    inner.append(head, body, actions);
    card.append(paperBg, inner);
    triptych.append(card);
  }

  if (checkpoints.length && records.current) {
    const trailHost = app.querySelector<HTMLElement>(".trail-host")!;
    const sec = document.createElement("section");
    sec.className = "trail-section";
    sec.setAttribute("aria-labelledby", "inline-trail-title");
    sec.innerHTML = `
      <div class="trail-header">
        <h2 id="inline-trail-title">沿途分岔脉络</h2>
        <span>点选任意圆点节点即可回溯重选 · 火漆书简不受影响</span>
      </div>`;
    const curState = records.current.state;
    sec.append(renderCheckpointTree(
      checkpoints,
      curState.scene,
      getScene(curState).title,
      curState.day,
      key => renderCheckpointConfirm(key, () => renderSaveShelf(back)),
    ));
    trailHost.append(sec);
  }
  focusHeading();
}

function renderSaveConfirm(slot: number, action: "load" | "overwrite", back: () => void): void {
  const saved = records.saves?.find(item => item.slot === slot);
  if (!saved) return renderSaveShelf(back);
  beginView("system");
  activeSystemBack = () => renderSaveShelf(back);
  const loading = action === "load";
  app.innerHTML = `
    <section class="story-screen screen folio-slip" aria-labelledby="confirm-title">
      <div class="vellum-slip">
        <p class="slip-ornament">— ◇ 封缄 · ${SEAL_NUMERALS[slot - 1]} ◇ —</p>
        <h1 id="confirm-title" tabindex="-1"></h1>
        <div class="slip-prose"></div>
        <div class="slip-actions"></div>
      </div>
    </section>`;
  app.querySelector<HTMLElement>("h1")!.textContent = loading ? "启封这封旧信？" : "重新落印封存？";
  addParagraphs(app.querySelector<HTMLElement>(".slip-prose")!, loading
    ? [`将回到「${saved.title}」继续前行。眼下的旅程会先收进往昔手札。`]
    : [`「封缄 · ${SEAL_NUMERALS[slot - 1]}」原本停在「${saved.title}」。重新落印后，将改为留存此刻的进度。`]);
  const choices = app.querySelector<HTMLElement>(".slip-actions")!;
  choices.append(textButton("暂且作罢", () => renderSaveShelf(back), "slip-btn"));
  choices.append(textButton(loading ? "启封续行" : "确认覆印", () => {
    commitRecords(loading ? loadManualSlot(records, slot) : saveManualSlot(records, slot));
    if (loading) { feedback = ""; renderStory(); }
    else renderSaveShelf(back, recordStore.message ? "" : `已重新落印于「封缄 · ${SEAL_NUMERALS[slot - 1]}」`);
  }, "slip-btn slip-btn--primary"));
  focusHeading();
}

function renderCheckpointShelf(back: () => void): void {
  beginView("system");
  activeSystemBack = back;
  const checkpoints = records.current?.checkpoints ?? [];
  app.innerHTML = `
    <section class="story-screen screen folio-seals" aria-labelledby="checkpoint-title">
      <header class="artifact-bar">
        <button class="ink-back-btn" type="button">‹ 返回</button>
        <span class="artifact-whisper">从另一刻再走</span>
      </header>
      <div class="seals-desk-stage">
        <img class="desk-surface-bg" src="/ui/desk-surface.webp" alt="" aria-hidden="true" draggable="false" />
        <div class="seals-desk-overlay">
          <div class="seals-header">
            <p class="wing-kicker">风雪足迹</p>
            <h1 id="checkpoint-title" tabindex="-1">关键分岔</h1>
            <p class="seals-sub">择一处曾驻足的分岔口重新抉择。当前旅程会留在往昔手札中，火漆书简不会改变。</p>
          </div>
          <div class="trail-section trail-section--solo">
            <div class="lantern-trail" role="group" aria-label="选择关键节点"></div>
          </div>
        </div>
      </div>
    </section>`;
  app.querySelector<HTMLButtonElement>(".ink-back-btn")!.addEventListener("click", back);
  const list = app.querySelector<HTMLElement>(".lantern-trail")!;
  if (!checkpoints.length || !records.current) {
    const empty = document.createElement("p");
    empty.className = "empty-whisper";
    empty.textContent = "尚未经过可回望的关键分岔。";
    list.append(empty);
  } else {
    const curState = records.current.state;
    list.append(renderCheckpointTree(
      checkpoints,
      curState.scene,
      getScene(curState).title,
      curState.day,
      key => renderCheckpointConfirm(key, back),
    ));
  }
  focusHeading();
}

function renderCheckpointConfirm(key: string, back: () => void): void {
  const point = records.current?.checkpoints?.find(item => item.key === key);
  if (!point) return renderCheckpointShelf(back);
  beginView("system");
  activeSystemBack = () => renderCheckpointShelf(back);
  app.innerHTML = `
    <section class="story-screen screen folio-slip" aria-labelledby="confirm-title">
      <div class="vellum-slip">
        <p class="slip-ornament">— ◇ 分岔回望 ◇ —</p>
        <h1 id="confirm-title" tabindex="-1">回到这一刻？</h1>
        <div class="slip-prose"></div>
        <div class="slip-actions"></div>
      </div>
    </section>`;
  addParagraphs(app.querySelector<HTMLElement>(".slip-prose")!, [`将回到「${point.title}」，重新选择后面的路。眼下的旅程会留在往昔手札中。`]);
  const choices = app.querySelector<HTMLElement>(".slip-actions")!;
  choices.append(textButton("暂且作罢", () => renderCheckpointShelf(back), "slip-btn"));
  choices.append(textButton("回望此刻", () => {
    commitRecords(replayCheckpoint(records, key));
    feedback = "";
    renderStory();
  }, "slip-btn slip-btn--primary"));
  focusHeading();
}

function recordLabel(record: JourneyRecord): string {
  const last = record.entries[record.entries.length - 1]!;
  return last.ending ?? (record.id === records.current?.id ? "正在探索" : "未完的旅程");
}

function renderRecordShelf(back: () => void): void {
  beginView("system");
  activeSystemBack = back;
  app.innerHTML = `
    <section class="story-screen screen folio-dossiers" aria-labelledby="history-title">
      <header class="artifact-bar">
        <button class="ink-back-btn" type="button">‹ 返回</button>
        <span class="artifact-whisper">留在雪夜里的卷宗</span>
      </header>
      <div class="dossier-board">
        <div class="wing-heading">
          <p class="wing-kicker">历次出发</p>
          <h1 id="history-title" tabindex="-1">往昔旅途手札</h1>
          <p class="seals-sub" style="margin:8px 0 0;text-align:left;">每一卷手札只记下重要的发现与抉择，寻常往返不会赘述。</p>
        </div>
        <div class="dossier-grid" role="group" aria-label="选择旅程"></div>
      </div>
    </section>`;
  app.querySelector<HTMLButtonElement>(".ink-back-btn")!.addEventListener("click", back);
  const list = app.querySelector<HTMLElement>(".dossier-grid")!;
  const journeys: JourneyRecord[] = records.current ? [records.current, ...[...records.archives].reverse()] : [...records.archives].reverse();
  if (!journeys.length) {
    const empty = document.createElement("p");
    empty.className = "empty-whisper";
    empty.textContent = "尚未留下旅途手札。";
    list.append(empty);
  }
  journeys.forEach((record, index) => {
    const last = record.entries[record.entries.length - 1]!;
    const isCurrent = record.id === records.current?.id;
    const button = textButton("", () => renderJourneyHistory(record.id, undefined, () => renderRecordShelf(back), back), "dossier-volume");
    const status = document.createElement("span");
    status.className = "dossier-status";
    status.textContent = isCurrent ? `本卷 · ${record.entries.length} 则手记` : `旧卷 ${journeys.length - index} · ${record.entries.length} 则手记`;
    const title = document.createElement("span");
    title.className = "dossier-title";
    title.textContent = recordLabel(record);
    const location = document.createElement("span");
    location.className = "dossier-chapter";
    location.textContent = `停笔于「${last.title}」`;
    const meta = document.createElement("span");
    meta.className = "dossier-date";
    meta.textContent = `${new Date(record.startedAt).toLocaleString("zh-CN")} 启程`;
    button.append(status, title, location, meta);
    list.append(button);
  });
  focusHeading();
}

function renderJourneyHistory(
  id: string,
  requestedPage: number | undefined,
  back: () => void,
  origin = back,
  turnDir?: "prev" | "next",
): void {
  const record = records.current?.id === id ? records.current : records.archives.find(journey => journey.id === id);
  if (!record) return renderRecordShelf(back);
  ambientAudio.playSfx("page");
  beginView("system");
  activeSystemBack = back;
  const spreadSize = 6;
  const pages = Math.max(1, Math.ceil(record.entries.length / spreadSize));
  const page = Math.max(0, Math.min(pages - 1, requestedPage ?? pages - 1));
  const slice = record.entries.slice(page * spreadSize, (page + 1) * spreadSize);
  const splitAt = Math.min(3, Math.max(1, Math.ceil(slice.length / 2)));
  const leftEntries = slice.slice(0, splitAt);
  const rightEntries = slice.slice(splitAt);

  app.innerHTML = `
    <section class="story-screen screen folio-journal" aria-labelledby="history-title">
      <header class="artifact-bar">
        <button class="ink-back-btn history-back" type="button">‹ 合上手札</button>
        <button class="ink-tab-btn history-all" type="button">往昔手札卷宗 ›</button>
      </header>
      <div class="journal-desk-stage">
        <img class="desk-surface-bg" src="/ui/desk-surface.webp" alt="" aria-hidden="true" draggable="false" />
        <div class="journal-book-wrap">
          <img class="journal-open-art" src="/ui/journal-open.webp" alt="" aria-hidden="true" draggable="false" />
          <div class="diary-leaf diary-leaf--left">
            <div>
              <div class="diary-leaf-head">
                <h1 id="history-title" tabindex="-1">旅途手札</h1>
                <span class="diary-leaf-meta"></span>
              </div>
              <div class="diary-entries diary-entries--left"></div>
            </div>
            <div class="diary-leaf-foot">
              <button class="page-turn-btn page-turn-btn--prev" type="button">‹ 前一折</button>
              <span class="leaf-folio-left"></span>
            </div>
          </div>
          <div class="diary-leaf diary-leaf--right">
            <div>
              <div class="diary-leaf-head">
                <span class="diary-leaf-meta">写在雪夜里的事</span>
                <span class="diary-leaf-meta">共 ${record.entries.length} 则</span>
              </div>
              <div class="diary-entries diary-entries--right"></div>
            </div>
            <div class="diary-leaf-foot">
              <span class="leaf-folio-right"></span>
              <button class="page-turn-btn page-turn-btn--next" type="button">后一折 ›</button>
            </div>
          </div>
        </div>
      </div>
    </section>`;

  const bookWrap = app.querySelector<HTMLElement>(".journal-book-wrap")!;
  if (turnDir) bookWrap.dataset.turn = turnDir;

  app.querySelector<HTMLButtonElement>(".history-back")!.addEventListener("click", back);
  app.querySelector<HTMLButtonElement>(".history-all")!.addEventListener("click", () => renderRecordShelf(origin));
  app.querySelector<HTMLElement>(".diary-leaf--left .diary-leaf-meta")!.textContent = recordLabel(record);

  const prevBtn = app.querySelector<HTMLButtonElement>(".page-turn-btn--prev")!;
  prevBtn.disabled = page === 0;
  prevBtn.addEventListener("click", () => renderJourneyHistory(id, page - 1, back, origin, "prev"));

  const nextBtn = app.querySelector<HTMLButtonElement>(".page-turn-btn--next")!;
  nextBtn.disabled = page >= pages - 1;
  nextBtn.addEventListener("click", () => renderJourneyHistory(id, page + 1, back, origin, "next"));

  app.querySelector<HTMLElement>(".leaf-folio-left")!.textContent = `第 ${page * 2 + 1} 页`;
  app.querySelector<HTMLElement>(".leaf-folio-right")!.textContent = `第 ${page * 2 + 2} 页 · 共 ${pages} 折`;

  let lastMoment = "";
  const appendLeafEntries = (host: HTMLElement, itemsSlice: typeof slice): void => {
    if (!itemsSlice.length) {
      const blank = document.createElement("p");
      blank.className = "diary-blank";
      blank.textContent = "（此页留白，待风雪落笔）";
      host.append(blank);
      return;
    }
    itemsSlice.forEach(entry => {
      const moment = `${entry.day}-${entry.time}`;
      if (moment !== lastMoment) {
        const date = document.createElement("h2");
        date.className = "diary-moment";
        date.textContent = `— 第 ${entry.day} 天 · ${entry.time === "night" ? "夜晚" : "清晨"} —`;
        host.append(date);
        lastMoment = moment;
      }
      const paragraph = document.createElement("p");
      paragraph.className = "diary-entry";
      paragraph.textContent = entry.text;
      host.append(paragraph);
      if (entry.ending) {
        const ending = document.createElement("p");
        ending.className = "diary-ending-stamp";
        ending.textContent = `— ${entry.ending} —`;
        host.append(ending);
      }
    });
  };

  appendLeafEntries(app.querySelector<HTMLElement>(".diary-entries--left")!, leftEntries);
  appendLeafEntries(app.querySelector<HTMLElement>(".diary-entries--right")!, rightEntries);
  focusHeading();
}

renderTitle();

function hasLostRing(before: GameState, after: GameState): boolean {
  return before.inventory.includes("ring") && !after.inventory.includes("ring");
}
