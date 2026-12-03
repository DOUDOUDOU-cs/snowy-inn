export type AudioZone = "silent" | "wind" | "hearth" | "corridor" | "kitchen" | "basement" | "underwater" | "mirror";
export type SfxKind = "step" | "page" | "item" | "sip";
export type SpeechSpeaker = "emily" | "wall" | "guest" | "edward" | "mond" | "narrator";

export interface AmbientAudioController {
  isMuted: () => boolean;
  setMuted: (muted: boolean) => void;
  toggleMuted: () => boolean;
  setZone: (zone: AudioZone, options?: { nightChop?: boolean }) => void;
  playSfx: (kind: SfxKind) => void;
  playSpeechBlip: (speaker: SpeechSpeaker, pitchShift?: number) => void;
}

export function createAmbientAudio(): AmbientAudioController {
  let muted = false;
  try { muted = localStorage.getItem("snowy-inn-muted") === "true"; } catch {}
  let ctx: AudioContext | null = null;
  let master: GainNode;
  let white: AudioBuffer;
  let brown: AudioBuffer;
  let zone: AudioZone = "silent";
  let nightChop = false;
  let active: { gain: GainNode; sources: AudioScheduledSourceNode[]; nodes: AudioNode[]; timer: number } | null = null;
  let lastSpeechAt = 0;

  function updateMaster(): void {
    if (!ctx) return;
    try {
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
      master.gain.linearRampToValueAtTime(muted || document.hidden ? 0 : 1, ctx.currentTime + .15);
    } catch {}
  }

  function tonePulse(
    target: AudioNode,
    frequency: number,
    duration: number,
    level: number,
    delay = 0,
    endRatio = .76,
    type: OscillatorType = "sine",
  ): void {
    const audio = ctx!;
    const start = audio.currentTime + delay;
    const source = audio.createOscillator();
    const gain = audio.createGain();
    source.type = type;
    source.frequency.setValueAtTime(frequency, start);
    source.frequency.exponentialRampToValueAtTime(Math.max(30, frequency * endRatio), start + duration);
    gain.gain.setValueAtTime(.0001, start);
    gain.gain.linearRampToValueAtTime(level, start + .01);
    gain.gain.exponentialRampToValueAtTime(.0001, start + duration);
    source.connect(gain).connect(target);
    source.onended = () => { try { source.disconnect(); gain.disconnect(); } catch {} };
    source.start(start);
    source.stop(start + duration);
  }

  function noisePulse(
    target: AudioNode,
    frequency: number,
    duration: number,
    level: number,
    delay = 0,
    q = .8,
  ): void {
    const audio = ctx!;
    const start = audio.currentTime + delay;
    const source = audio.createBufferSource();
    const filter = audio.createBiquadFilter();
    const gain = audio.createGain();
    source.buffer = white;
    filter.type = "bandpass";
    filter.frequency.value = frequency;
    filter.Q.value = q;
    gain.gain.setValueAtTime(.0001, start);
    gain.gain.linearRampToValueAtTime(level, start + Math.min(.018, duration * .3));
    gain.gain.exponentialRampToValueAtTime(.0001, start + duration);
    source.connect(filter).connect(gain).connect(target);
    source.onended = () => { try { source.disconnect(); filter.disconnect(); gain.disconnect(); } catch {} };
    source.start(start, Math.random() * 2.5);
    source.stop(start + duration);
  }

  function formantVoice(
    baseFreq: number,
    f1: number,
    f2: number,
    duration: number,
    level: number,
    breathLevel: number,
    echoDelay = 0,
  ): void {
    const audio = ctx!;
    const start = audio.currentTime;
    const osc = audio.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(baseFreq * .96, start);
    osc.frequency.linearRampToValueAtTime(baseFreq * 1.04, start + duration * .45);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * .91, start + duration);

    const sub = audio.createOscillator();
    sub.type = "sine";
    sub.frequency.setValueAtTime(baseFreq * .5, start);
    sub.frequency.exponentialRampToValueAtTime(baseFreq * .46, start + duration);

    const b1 = audio.createBiquadFilter();
    b1.type = "bandpass";
    b1.frequency.value = f1;
    b1.Q.value = 3.2;

    const b2 = audio.createBiquadFilter();
    b2.type = "bandpass";
    b2.frequency.value = f2;
    b2.Q.value = 4.0;

    const g1 = audio.createGain();
    const g2 = audio.createGain();
    const env = audio.createGain();
    g1.gain.value = .9;
    g2.gain.value = .45;
    env.gain.setValueAtTime(.0001, start);
    env.gain.linearRampToValueAtTime(level, start + .016);
    env.gain.exponentialRampToValueAtTime(.0001, start + duration);

    osc.connect(b1).connect(g1).connect(env);
    osc.connect(b2).connect(g2).connect(env);
    sub.connect(b1);
    env.connect(master);

    if (breathLevel > 0) {
      noisePulse(master, f2 * 1.15, duration * .85, breathLevel, 0, 2.2);
    }
    if (echoDelay > 0) {
      const echo = audio.createGain();
      echo.gain.setValueAtTime(.0001, start + echoDelay);
      echo.gain.linearRampToValueAtTime(level * .32, start + echoDelay + .02);
      echo.gain.exponentialRampToValueAtTime(.0001, start + echoDelay + duration * 1.35);
      const echoOsc = audio.createOscillator();
      echoOsc.type = "sine";
      echoOsc.frequency.setValueAtTime(baseFreq * .92, start + echoDelay);
      echoOsc.frequency.exponentialRampToValueAtTime(baseFreq * .78, start + echoDelay + duration * 1.35);
      echoOsc.connect(echo).connect(master);
      echoOsc.onended = () => { try { echoOsc.disconnect(); echo.disconnect(); } catch {} };
      echoOsc.start(start + echoDelay);
      echoOsc.stop(start + echoDelay + duration * 1.4);
    }

    osc.onended = () => {
      try { osc.disconnect(); sub.disconnect(); b1.disconnect(); b2.disconnect(); g1.disconnect(); g2.disconnect(); env.disconnect(); } catch {}
    };
    osc.start(start);
    sub.start(start);
    osc.stop(start + duration + .01);
    sub.stop(start + duration + .01);
  }

  function changeZone(): void {
    const audio = ctx!;
    const now = audio.currentTime;
    if (active) {
      const old = active;
      window.clearTimeout(old.timer);
      old.gain.gain.cancelScheduledValues(now);
      old.gain.gain.setValueAtTime(old.gain.gain.value, now);
      old.gain.gain.linearRampToValueAtTime(.0001, now + .95);
      for (const source of old.sources) source.stop(now + 1);
      window.setTimeout(() => {
        try { for (const node of old.nodes) node.disconnect(); old.gain.disconnect(); } catch {}
      }, 1100);
      active = null;
    }
    if (zone === "silent") return;
    const gain = audio.createGain();
    gain.gain.setValueAtTime(.0001, now);
    gain.gain.linearRampToValueAtTime(.48, now + .95);
    gain.connect(master);
    const bed = { gain, sources: [] as AudioScheduledSourceNode[], nodes: [] as AudioNode[], timer: 0 };
    active = bed;
    let distantHall: AudioNode = gain;
    if (zone === "mirror") {
      const lowpass = audio.createBiquadFilter();
      lowpass.type = "lowpass";
      lowpass.frequency.value = 950;
      lowpass.Q.value = .4;
      lowpass.connect(gain);
      bed.nodes.push(lowpass);
      distantHall = lowpass;
    }

    function noise(type: BiquadFilterType, frequency: number, level: number, modulated = false, fine = false, q = .7): void {
      const source = audio.createBufferSource();
      const filter = audio.createBiquadFilter();
      const volume = audio.createGain();
      source.buffer = fine ? white : brown;
      source.loop = true;
      filter.type = type;
      filter.frequency.value = frequency;
      filter.Q.value = q;
      volume.gain.value = level;
      source.connect(filter).connect(volume).connect(gain);
      bed.sources.push(source);
      bed.nodes.push(source, filter, volume);
      source.start();
      if (modulated) {
        const lfo = audio.createOscillator();
        const depth = audio.createGain();
        const gust = audio.createGain();
        lfo.frequency.value = frequency < 300 ? .09 : .13;
        depth.gain.value = frequency < 300 ? 95 : 170;
        gust.gain.value = level * .45;
        lfo.connect(depth).connect(filter.frequency);
        lfo.connect(gust).connect(volume.gain);
        bed.sources.push(lfo);
        bed.nodes.push(lfo, depth, gust);
        lfo.start();
      }
    }

    function hum(frequency: number, level: number): void {
      const source = audio.createOscillator();
      const volume = audio.createGain();
      source.frequency.value = frequency;
      volume.gain.value = level;
      source.connect(volume).connect(gain);
      bed.sources.push(source);
      bed.nodes.push(source, volume);
      source.start();
    }

    switch (zone) {
      case "wind":
        noise("bandpass", 220, .32, true, false, .85);
        noise("bandpass", 490, .17, true, false, 1.4);
        noise("highpass", 2300, .014, true, true, .7);
        break;
      case "hearth":
        noise("lowpass", 360, .34);
        hum(64, .032);
        break;
      case "corridor":
        noise("lowpass", 260, .24);
        hum(58, .045);
        break;
      case "kitchen":
        noise("lowpass", 380, .36);
        noise("bandpass", 1600, .045, false, true, 1.1);
        hum(68, .03);
        break;
      case "basement":
        noise("lowpass", 210, .36);
        hum(52, .062);
        hum(104, .022);
        break;
      case "underwater":
        noise("lowpass", 145, .64);
        hum(42, .075);
        break;
      case "mirror":
        noise("lowpass", 320, .3);
        noise("bandpass", 340, .14, true, false, 1.1);
        noise("highpass", 1700, .007, true, true);
        hum(74, .034);
        hum(148, .014);
        break;
    }

    const chopping = nightChop && ["hearth", "corridor", "kitchen"].includes(zone);
    const drops = zone === "basement";
    const fire = zone === "hearth" || zone === "kitchen" || zone === "mirror";
    const creak = zone === "corridor";
    const mirrorChime = zone === "mirror";
    const nearChop = zone === "kitchen";
    if (!chopping && !drops && !fire && !creak && !mirrorChime) return;
    function scheduleDetail(): void {
      const interval = chopping
        ? (nearChop ? 1050 + Math.random() * 650 : 2100 + Math.random() * 1400)
        : mirrorChime ? 1600 + Math.random() * 2100
        : fire ? 950 + Math.random() * 1700
        : drops ? 1500 + Math.random() * 2200
        : 3200 + Math.random() * 3600;
      bed.timer = window.setTimeout(() => {
        try {
          if (!muted && !document.hidden) {
            if (chopping) {
              tonePulse(gain, nearChop ? 132 : 82, .2, nearChop ? .32 : .16);
              noisePulse(gain, nearChop ? 460 : 190, .12, nearChop ? .22 : .1);
            }
            if (drops) {
              const frequency = 740 + Math.random() * 440;
              tonePulse(gain, frequency, .14, .28, 0, 1.18);
              tonePulse(gain, frequency * .94, .26, .09, .18, .92);
            }
            if (fire) {
              noisePulse(gain, 1300 + Math.random() * 1500, .045, mirrorChime ? .09 : .14, 0, 1.8);
              if (Math.random() > .45) noisePulse(gain, 2100 + Math.random() * 1100, .032, mirrorChime ? .065 : .1, .06, 2.2);
            }
            if (mirrorChime && Math.random() > .45) {
              // 远厅微弱杯盏声与高拱回响
              const clink = 1650 + Math.random() * 520;
              tonePulse(distantHall, clink, .16, .055, 0, .96);
              tonePulse(distantHall, clink * 1.18, .22, .028, .08, .92);
              tonePulse(distantHall, 118 + Math.random() * 18, .5, .025, .2, .86, "triangle");
            }
            if (creak && Math.random() > .55) {
              tonePulse(gain, 148 + Math.random() * 24, .34, .09, 0, .68, "triangle");
            }
          }
        } catch {}
        scheduleDetail();
      }, interval);
    }
    scheduleDetail();
  }

  function unlock(): void {
    document.removeEventListener("pointerdown", unlock, true);
    document.removeEventListener("keydown", unlock, true);
    try {
      const audio = new AudioContext();
      master = audio.createGain();
      master.gain.value = muted || document.hidden ? 0 : 1;
      master.connect(audio.destination);
      white = audio.createBuffer(1, audio.sampleRate * 4, audio.sampleRate);
      brown = audio.createBuffer(1, audio.sampleRate * 4, audio.sampleRate);
      const whiteSamples = white.getChannelData(0);
      const brownSamples = brown.getChannelData(0);
      let previous = 0;
      for (let index = 0; index < whiteSamples.length; index++) {
        const sample = Math.random() * 2 - 1;
        whiteSamples[index] = sample;
        previous = (previous + .02 * sample) / 1.02;
        brownSamples[index] = previous * 3.5;
      }
      ctx = audio;
      void audio.resume().catch(() => {});
      changeZone();
    } catch {}
  }
  document.addEventListener("pointerdown", unlock, { capture: true });
  document.addEventListener("keydown", unlock, { capture: true });
  document.addEventListener("visibilitychange", updateMaster);

  function setMuted(value: boolean): void {
    muted = value;
    try { localStorage.setItem("snowy-inn-muted", String(muted)); } catch {}
    updateMaster();
  }

  return {
    isMuted: () => muted,
    setMuted,
    toggleMuted: () => { setMuted(!muted); return muted; },
    setZone: (next, options = {}) => {
      const chop = options.nightChop === true;
      if (zone === next && nightChop === chop) return;
      zone = next;
      nightChop = chop;
      if (!ctx) return;
      try { void ctx.resume().catch(() => {}); changeZone(); } catch {}
    },
    playSfx: kind => {
      if (!ctx || muted || document.hidden) return;
      try {
        void ctx.resume().catch(() => {});
        switch (kind) {
          case "step":
            noisePulse(master, 250, .17, .24);
            tonePulse(master, 92, .15, .11, .03);
            break;
          case "page":
            noisePulse(master, 1550, .2, .18, 0, 1.2);
            break;
          case "item":
            tonePulse(master, 1220, .18, .17);
            tonePulse(master, 1830, .14, .065, .025);
            break;
          case "sip":
            tonePulse(master, 1480, .12, .085);
            noisePulse(master, 440, .28, .18, .1);
            tonePulse(master, 175, .18, .08, .22);
            break;
        }
      } catch {}
    },
    playSpeechBlip: (speaker, pitchShift = 0) => {
      if (!ctx || muted || document.hidden) return;
      const now = performance.now();
      const minGap = speaker === "narrator" ? 135 : speaker === "wall" ? 115 : 82;
      if (now - lastSpeechAt < minGap) return;
      lastSpeechAt = now;
      try {
        void ctx.resume().catch(() => {});
        const jitter = (Math.random() - .5) * .08 + pitchShift * .04;
        switch (speaker) {
          case "emily":
            formantVoice(278 * (1 + jitter), 610 + jitter * 120, 1480 + jitter * 220, .088, .15, .026);
            break;
          case "wall":
            formantVoice(136 * (1 + jitter * .7), 340, 790, .125, .18, .032, .11);
            break;
          case "guest":
            formantVoice(184 * (1 + jitter), 470, 1120, .095, .14, .038);
            break;
          case "edward":
            formantVoice(154 * (1 + jitter * .8), 410, 980, .105, .15, .028, .07);
            break;
          case "mond":
            formantVoice(170 * (1 + jitter), 495, 1160, .092, .145, .03);
            break;
          case "narrator":
            noisePulse(master, 1280 + Math.random() * 320, .032, .048, 0, 1.6);
            break;
        }
      } catch {}
    },
  };
}
