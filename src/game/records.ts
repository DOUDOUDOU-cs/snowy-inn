import { choose, getScene, inspectItem, turnWardrobeMirrorDial, turnLloydBoxDial, markMirrorRecessClue } from "./engine.ts";
import { isStoredCordOrder } from "./cordPuzzle.ts";
import { isWardrobeDials } from "./wardrobeMirror.ts";
import { isLloydBoxDials } from "./lloydBox.ts";
import { createGame } from "./state.ts";
import { openingScenes } from "../story/opening.ts";
import { items } from "../story/items.ts";
import type { GameState, ItemId, SceneId } from "./types.ts";
import { condenseLegacy, diaryForChoice, diaryForItem, openingDiary } from "./diary.ts";
import type { DiaryEntry } from "./diary.ts";

interface LegacyHistoryEntry {
  scene: SceneId;
  day: number;
  time: GameState["time"];
  location: string;
  title: string;
  paragraphs: string[];
  choice?: { id: string; text: string };
  ending?: string;
}

export interface JourneyRecord {
  id: string;
  startedAt: string;
  updatedAt: string;
  entries: DiaryEntry[];
  checkpoints?: JourneyCheckpoint[];
}

export interface CurrentJourney extends JourneyRecord { state: GameState }
export interface JourneyCheckpoint { key: string; title: string; state: GameState; entries: DiaryEntry[] }
export interface ManualSave {
  slot: number;
  savedAt: string;
  title: string;
  snapshot: { state: GameState; entries: DiaryEntry[]; checkpoints: JourneyCheckpoint[] };
}
export interface GameRecords {
  version: 2;
  current: CurrentJourney | null;
  archives: JourneyRecord[];
  saves?: ManualSave[];
}

export const emptyRecords = (): GameRecords => ({ version: 2, current: null, archives: [], saves: [] });

const checkpointTitles: Record<string, { key: string; title: string }> = {
  enter: { key: "before-enter", title: "推开旅馆大门之前" },
  "breakfast-offer": { key: "before-breakfast", title: "回应早餐邀请之前" },
  jump: { key: "before-jump", title: "跳入地下水洞之前" },
  "stay-one-more-night": { key: "before-stay", title: "决定再住一晚之前" },
  "write-checkout": { key: "before-checkout", title: "填写退房日期之前" },
  "sit-behind-desk": { key: "before-desk", title: "坐到前台之前" },
  "enter-mirror": { key: "before-mirror", title: "踏入镜中世界之前" },
  "wedge-and-escape": { key: "before-mirror-escape", title: "楔住大厅正门之前" },
  "launch-exodus": { key: "before-mond-exodus", title: "与蒙德共赴正门之前" },
  "farewell-checkout": { key: "before-farewell", title: "替蒙德写下退房之前" },
};

function archiveCurrent(records: GameRecords): JourneyRecord[] {
  if (!records.current) return [...records.archives];
  const { state: _state, ...archive } = records.current;
  return [...records.archives, archive];
}

export function startJourney(records: GameRecords, now = new Date().toISOString()): GameRecords {
  const state = createGame();
  const archives = archiveCurrent(records);
  return {
    version: 2, archives, saves: records.saves ?? [],
    current: {
      id: `${now}-${Math.random().toString(36).slice(2, 10)}`,
      startedAt: now, updatedAt: now, state, entries: [openingDiary(state)], checkpoints: [],
    },
  };
}

export function recordChoice(records: GameRecords, choiceId: string, now = new Date().toISOString()): GameRecords {
  const current = records.current;
  if (!current) return records;
  const choice = getScene(current.state).choices.find(candidate => candidate.id === choiceId);
  if (!choice) return records;
  const state = choose(current.state, choiceId);
  const checkpoint = checkpointTitles[choice.id];
  const checkpoints = checkpoint && !(current.checkpoints ?? []).some(saved => saved.key === checkpoint.key)
    ? [...(current.checkpoints ?? []), { ...checkpoint, state: structuredClone(current.state), entries: structuredClone(current.entries) }]
    : current.checkpoints ?? [];
  const diary = diaryForChoice(current.state, choice.id, state);
  const entries = diary && !current.entries.some(entry => entry.key === diary.key)
    ? [...current.entries, diary] : current.entries;
  return { ...records, current: { ...current, state, entries, checkpoints, updatedAt: now } };
}

export function saveManualSlot(records: GameRecords, slot: number, now = new Date().toISOString()): GameRecords {
  if (!records.current || !Number.isInteger(slot) || slot < 1 || slot > 3) return records;
  const save: ManualSave = {
    slot, savedAt: now, title: getScene(records.current.state).title,
    snapshot: structuredClone({ state: records.current.state, entries: records.current.entries, checkpoints: records.current.checkpoints ?? [] }),
  };
  return { ...records, saves: [...(records.saves ?? []).filter(item => item.slot !== slot), save].sort((a, b) => a.slot - b.slot) };
}

export function loadManualSlot(records: GameRecords, slot: number, now = new Date().toISOString()): GameRecords {
  const saved = records.saves?.find(item => item.slot === slot);
  if (!saved) return records;
  const snapshot = structuredClone(saved.snapshot);
  return {
    ...records, archives: archiveCurrent(records),
    current: { id: `${now}-${Math.random().toString(36).slice(2, 10)}`, startedAt: now, updatedAt: now, ...snapshot },
  };
}

export function replayCheckpoint(records: GameRecords, key: string, now = new Date().toISOString()): GameRecords {
  const checkpoints = records.current?.checkpoints ?? [];
  const index = checkpoints.findIndex(item => item.key === key);
  if (index < 0) return records;
  const point = checkpoints[index]!;
  return {
    ...records, archives: archiveCurrent(records),
    current: {
      id: `${now}-${Math.random().toString(36).slice(2, 10)}`, startedAt: now, updatedAt: now,
      state: structuredClone(point.state), entries: structuredClone(point.entries),
      checkpoints: structuredClone(checkpoints.slice(0, index)),
    },
  };
}

export function recordItemInspection(records: GameRecords, item: ItemId): GameRecords {
  if (!records.current) return records;
  const state = inspectItem(records.current.state, item);
  if (state === records.current.state) return records;
  const diary = diaryForItem(records.current.state, state);
  const entries = diary && !records.current.entries.some(entry => entry.key === diary.key)
    ? [...records.current.entries, diary] : records.current.entries;
  return { ...records, current: { ...records.current, state, entries, updatedAt: new Date().toISOString() } };
}

export function recordWardrobeDial(records: GameRecords, dialIndex: number, delta: 1 | -1, now = new Date().toISOString()): GameRecords {
  if (!records.current) return records;
  const state = turnWardrobeMirrorDial(records.current.state, dialIndex, delta);
  if (state === records.current.state) return records;
  return { ...records, current: { ...records.current, state, updatedAt: now } };
}

export function recordMirrorRecessClue(records: GameRecords, now = new Date().toISOString()): GameRecords {
  if (!records.current) return records;
  const state = markMirrorRecessClue(records.current.state);
  if (state === records.current.state) return records;
  return { ...records, current: { ...records.current, state, updatedAt: now } };
}

export function recordLloydBoxTurn(records: GameRecords, slotIndex: number, delta: 1 | -1, now = new Date().toISOString()): GameRecords {
  if (!records.current) return records;
  const state = turnLloydBoxDial(records.current.state, slotIndex, delta);
  if (state === records.current.state) return records;
  return { ...records, current: { ...records.current, state, updatedAt: now } };
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isDay = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 1;
const isTime = (value: unknown) => value === "night" || value === "morning";
const isScene = (value: unknown): value is SceneId => typeof value === "string" && Object.prototype.hasOwnProperty.call(openingScenes, value);
const isDate = (value: unknown) => typeof value === "string" && Number.isFinite(Date.parse(value));

function isState(value: unknown): value is GameState {
  if (!isObject(value) || !isScene(value.scene) || !isDay(value.day) || !isTime(value.time)) return false;
  if (!Number.isInteger(value.forestSteps) || (value.forestSteps as number) < 0 || (value.forestSteps as number) > 13) return false;
  if (!Number.isInteger(value.fusion) || (value.fusion as number) < 0 || (value.fusion as number) > 6) return false;
  if (!Array.isArray(value.inventory) || !value.inventory.every(item => typeof item === "string" && Object.prototype.hasOwnProperty.call(items, item)) || new Set(value.inventory).size !== value.inventory.length) return false;
  // 保留旧绳阵字段校验；暗镜规则读取时沿用旧机关的已解开状态。
  if (value.cordOrder !== undefined && !isStoredCordOrder(value.cordOrder)) return false;
  if (value.wardrobeDials !== undefined && !isWardrobeDials(value.wardrobeDials)) return false;
  if (value.lloydBoxDials !== undefined && !isLloydBoxDials(value.lloydBoxDials)) return false;
  if (value.ringDroppedOnDay !== null && (!isDay(value.ringDroppedOnDay) || value.ringDroppedOnDay > value.day)) return false;
  if (!["unresolved", "eaten", "pretended", "declined"].includes(value.breakfast as string)) return false;
  const flags = value.flags;
  const addedFlags = new Set(["neighborWaterSeen", "neighborWaterDrank", "nightKitchenSeen", "nightKitchenSpoken", "banquetTableSeen", "banquetEchoHeard", "basementVoiceHeard", "breakfastEaten",
    "mirrorEntered", "mirrorRecessClueSeen", "edwardMirrorMet", "edwardPlanHeard", "lloydMapSeen", "lloydBoxSolved",
    "edwardReasonHeard", "samTallyRead", "edwardNoteHidden", "edwardNoteFound", "mirrorBanquetSeen",
    "mondSpoken", "mondConvinced", "mondExodusDone"]);
  return isObject(flags) && Object.keys(createGame().flags).every(key =>
    typeof flags[key] === "boolean" || (addedFlags.has(key) && flags[key] === undefined));
}

function isLegacyEntry(value: unknown): value is LegacyHistoryEntry {
  if (!isObject(value) || !isScene(value.scene) || !isDay(value.day) || !isTime(value.time)) return false;
  if (typeof value.location !== "string" || typeof value.title !== "string" || !Array.isArray(value.paragraphs) || !value.paragraphs.every(text => typeof text === "string")) return false;
  if (value.ending !== undefined && typeof value.ending !== "string") return false;
  return value.choice === undefined || (isObject(value.choice) && typeof value.choice.id === "string" && typeof value.choice.text === "string");
}

function isDiaryEntry(value: unknown): value is DiaryEntry {
  return isObject(value) && typeof value.key === "string" && value.key.length > 0 && isDay(value.day)
    && isTime(value.time) && typeof value.title === "string" && typeof value.text === "string"
    && (value.ending === undefined || typeof value.ending === "string");
}

function isDiaryEntries(value: unknown): value is DiaryEntry[] {
  return Array.isArray(value) && value.length > 0 && value.every(isDiaryEntry)
    && new Set(value.map(entry => entry.key)).size === value.length;
}

function isCheckpoint(value: unknown): value is JourneyCheckpoint {
  return isObject(value) && typeof value.key === "string" && value.key.length > 0
    && typeof value.title === "string" && isState(value.state) && isDiaryEntries(value.entries);
}

function isCheckpoints(value: unknown): value is JourneyCheckpoint[] {
  return Array.isArray(value) && value.every(isCheckpoint)
    && new Set(value.map(item => item.key)).size === value.length;
}

function isManualSave(value: unknown): value is ManualSave {
  if (!isObject(value) || !Number.isInteger(value.slot) || (value.slot as number) < 1 || (value.slot as number) > 3
    || !isDate(value.savedAt) || typeof value.title !== "string" || !isObject(value.snapshot)) return false;
  return isState(value.snapshot.state) && isDiaryEntries(value.snapshot.entries)
    && isCheckpoints(value.snapshot.checkpoints);
}

function isJourney(value: unknown, legacy: boolean): value is JourneyRecord {
  return isObject(value) && typeof value.id === "string" && isDate(value.startedAt) && isDate(value.updatedAt)
    && Array.isArray(value.entries) && value.entries.length > 0
    && value.entries.every(legacy ? isLegacyEntry : isDiaryEntry)
    && (legacy || new Set(value.entries.map(entry => entry.key)).size === value.entries.length)
    && (value.checkpoints === undefined || isCheckpoints(value.checkpoints));
}

const RENAMED_SCENES: Record<string, SceneId> = {
  mirrorBanquetPush: "mirrorLobbyDoor",
};

function migrateStateScene(state: unknown): void {
  if (!isObject(state) || typeof state.scene !== "string") return;
  const renamed = RENAMED_SCENES[state.scene];
  if (renamed) state.scene = renamed;
}

function migrateCheckpoints(checkpoints: unknown): void {
  if (!Array.isArray(checkpoints)) return;
  for (const point of checkpoints) {
    if (isObject(point)) migrateStateScene(point.state);
  }
}

function migrateRenamedScenes(data: Record<string, unknown>): void {
  if (isObject(data.current)) {
    migrateStateScene(data.current.state);
    migrateCheckpoints(data.current.checkpoints);
  }
  if (Array.isArray(data.archives)) {
    for (const archive of data.archives) {
      if (isObject(archive)) migrateCheckpoints(archive.checkpoints);
    }
  }
  if (Array.isArray(data.saves)) {
    for (const save of data.saves) {
      if (isObject(save) && isObject(save.snapshot)) {
        migrateStateScene(save.snapshot.state);
        migrateCheckpoints(save.snapshot.checkpoints);
      }
    }
  }
}

export function parseRecords(raw: string): GameRecords | null {
  try {
    const data: unknown = JSON.parse(raw);
    if (!isObject(data) || (data.version !== 1 && data.version !== 2) || !Array.isArray(data.archives)) return null;
    migrateRenamedScenes(data);
    const legacy = data.version === 1;
    if (!legacy && data.saves !== undefined && (!Array.isArray(data.saves) || data.saves.length > 3
      || !data.saves.every(isManualSave) || new Set(data.saves.map(save => save.slot)).size !== data.saves.length)) return null;
    if (!data.archives.every(archive => isJourney(archive, legacy))) return null;
    if (data.current !== null) {
      const current = data.current;
      if (!isJourney(current, legacy) || !isObject(current) || !isState(current.state)) return null;
      if (legacy) {
        const last = current.entries[current.entries.length - 1] as unknown as LegacyHistoryEntry;
        if (last.scene !== (current.state as GameState).scene || last.day !== (current.state as GameState).day || last.time !== (current.state as GameState).time || last.choice !== undefined) return null;
      }
    }
    if (!legacy) return data as unknown as GameRecords;
    const convert = (journey: Record<string, unknown>): JourneyRecord => ({
      id: journey.id as string, startedAt: journey.startedAt as string, updatedAt: journey.updatedAt as string,
      entries: condenseLegacy(journey.entries as LegacyHistoryEntry[]),
    });
    const current = data.current as Record<string, unknown> | null;
    return {
      version: 2,
      archives: (data.archives as unknown as Record<string, unknown>[]).map(convert),
      current: current ? { ...convert(current), state: current.state as GameState } : null,
    };
  } catch { return null; }
}

export const SAVE_KEY = "snow-inn.records.v1";
type StoragePort = Pick<Storage, "getItem" | "setItem">;

// 损坏/未来版本记录保留原样；其他窗口写入时也不覆盖它的进度。
export function openRecordStore(getStorage: () => StoragePort) {
  let original: string | null = null;
  let blocked = false;
  let message = "";
  let data = emptyRecords();
  try {
    original = getStorage().getItem(SAVE_KEY);
    if (original !== null) {
      const parsed = parseRecords(original);
      if (parsed) data = parsed;
      else {
        blocked = true;
        message = "本机记录暂时无法读取，原数据已保留。当前游玩不会覆盖它，也暂时无法保存。";
      }
    }
  } catch {
    message = "当前无法读取本机记录。可以游玩，但进度可能无法保存。";
  }
  return {
    data,
    get message() { return message; },
    save(records: GameRecords): boolean {
      if (blocked) return false;
      try {
        const storage = getStorage();
        if (storage.getItem(SAVE_KEY) !== original) {
          message = "另一个窗口更新了记录，本窗口的新进度暂未保存。请勿关闭本窗口，以免丢失这段进度。";
          return false;
        }
        const raw = JSON.stringify(records);
        storage.setItem(SAVE_KEY, raw);
        original = raw;
        message = "";
        return true;
      } catch {
        message = "本次进度暂未保存，请勿关闭或刷新窗口。下一次选择时会再次尝试保存。";
        return false;
      }
    },
  };
}
