import type { GameState, SceneId } from "../game/types.ts";
import { MIRROR_REALM_SCENES, type SceneTone } from "./sceneArt.ts";
import type { AudioZone, MusicMood } from "./ambientAudio.ts";

export const BASEMENT_AUDIO_SCENES: ReadonlySet<SceneId> = new Set([
  "basementStairs", "basementShore", "floodedPassage", "drainHole",
  "fleshCorridor", "brokenPillar", "wallTap", "wallVoice", "wallVoiceReply",
]);

export const BANQUET_REAL_SCENES: ReadonlySet<SceneId> = new Set([
  "banquetHall", "banquetTable", "banquetEcho",
]);

export const MIRROR_BANQUET_SCENES: ReadonlySet<SceneId> = new Set([
  "mirrorBanquet", "mirrorMondTalk",
]);

const NIGHT_CHOP_SCENES: ReadonlySet<SceneId> = new Set([
  "guestRoom", "nightNoise", "hallway", "neighborDoor",
  "neighborRoom", "groundHall", "nightKitchen", "nightKitchenTalk",
]);

export interface SceneAudioProfile {
  zone: AudioZone;
  musicMood: MusicMood;
  nightChop: boolean;
}

/** Pure audio routing from game state and scene tone (unit-testable without Web Audio). */
export function audioProfileForScene(
  state: GameState,
  tone: SceneTone,
  isEnding: boolean,
): SceneAudioProfile {
  const nightChop = state.time === "night"
    && !state.flags.firstNightSlept
    && NIGHT_CHOP_SCENES.has(state.scene);

  let zone: AudioZone;
  if (state.scene === "underwater" || state.scene === "underwaterRescue" || state.scene === "drownedEnding") {
    zone = "underwater";
  } else if (BASEMENT_AUDIO_SCENES.has(state.scene)) {
    zone = "basement";
  } else if (MIRROR_BANQUET_SCENES.has(state.scene)) {
    zone = state.flags.mondExodusDone ? "banquet" : "mirror-banquet";
  } else if (MIRROR_REALM_SCENES.has(state.scene)) {
    zone = state.flags.mondExodusDone ? "corridor" : "mirror";
  } else if (BANQUET_REAL_SCENES.has(state.scene)) {
    zone = "banquet";
  } else if (tone === "frost") {
    zone = "wind";
  } else if (tone === "ember") {
    zone = "kitchen";
  } else if (tone === "stone") {
    zone = "corridor";
  } else {
    zone = "hearth";
  }

  let musicMood: MusicMood;
  if (isEnding) {
    musicMood = "ending";
  } else if (MIRROR_BANQUET_SCENES.has(state.scene)) {
    musicMood = state.flags.mondExodusDone ? "none" : "banquet-feast";
  } else if (MIRROR_REALM_SCENES.has(state.scene)) {
    musicMood = state.flags.mondExodusDone ? "none" : "mirror";
  } else if (BANQUET_REAL_SCENES.has(state.scene)) {
    musicMood = "banquet-ghost";
  } else {
    musicMood = "none";
  }

  return { zone, musicMood, nightChop };
}
