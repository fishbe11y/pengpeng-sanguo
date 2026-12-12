import { saveSettings, settings } from "../platform/settings";

/**
 * 程序合成 8-bit 音效 + chiptune BGM(Web Audio,零素材零授权)。
 * 刻意不依赖 Phaser:纯 WebAudio,可在任意场景/将来 Electron 壳里用。
 * 懒解锁:首次用户手势时创建 AudioContext(浏览器自动播放策略)。
 */

export type SfxId =
  | "hit"
  | "hitCrit"
  | "bounce"
  | "shoot"
  | "coin"
  | "starup"
  | "death"
  | "bossDie"
  | "bossSpawn"
  | "heal"
  | "buy"
  | "sell"
  | "ui";

let ctx: AudioContext | null = null;
let sfxGain: GainNode | null = null;
let bgmGain: GainNode | null = null;

/** 首次用户手势时调用;重复调用无害 */
export function unlockAudio(): void {
  if (ctx) {
    if (ctx.state === "suspended") void ctx.resume();
    return;
  }
  try {
    const AC =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new AC();
    sfxGain = ctx.createGain();
    bgmGain = ctx.createGain();
    sfxGain.connect(ctx.destination);
    bgmGain.connect(ctx.destination);
    applyVolumes();
    document.addEventListener("visibilitychange", applyVolumes);
  } catch {
    ctx = null; // 无 WebAudio 环境下静默降级为无声
  }
}

/** 音量设置变化/页面显隐时同步增益 */
export function applyVolumes(): void {
  if (!ctx || !sfxGain || !bgmGain) return;
  sfxGain.gain.value = settings.muted ? 0 : settings.sfxVolume;
  bgmGain.gain.value = settings.muted || document.hidden ? 0 : settings.bgmVolume;
}

/** 全局静音开关(M 键/暂停面板):切换 → 持久化 → 同步增益;返回切换后的静音态 */
export function toggleMuted(): boolean {
  settings.muted = !settings.muted;
  saveSettings();
  applyVolumes();
  return settings.muted;
}

// ---- 合成原语 ----------------------------------------------------------

function tone(freq0: number, freq1: number, dur: number, type: OscillatorType, vol: number, delay = 0): void {
  if (!ctx || !sfxGain) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq0, t0);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq1), t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain).connect(sfxGain);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

let noiseBuffer: AudioBuffer | null = null;
function noise(dur: number, vol: number, cutoff = 1200, delay = 0): void {
  if (!ctx || !sfxGain) return;
  if (!noiseBuffer) {
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuffer.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t0 = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = cutoff;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  src.connect(filter).connect(gain).connect(sfxGain);
  src.start(t0);
  src.stop(t0 + dur + 0.02);
}

// ---- 音色配方 ----------------------------------------------------------

const RECIPES: Record<SfxId, () => void> = {
  hit: () => {
    noise(0.07, 0.4);
    tone(200, 70, 0.08, "square", 0.3);
  },
  hitCrit: () => {
    noise(0.14, 0.5, 2400);
    tone(700, 110, 0.16, "sawtooth", 0.35);
  },
  bounce: () => {
    noise(0.05, 0.2, 600);
    tone(160, 60, 0.07, "square", 0.22);
  },
  shoot: () => {
    tone(900, 240, 0.08, "square", 0.16);
  },
  coin: () => {
    tone(988, 988, 0.06, "square", 0.2);
    tone(1319, 1319, 0.12, "square", 0.2, 0.06);
  },
  starup: () => {
    tone(523, 523, 0.09, "square", 0.2);
    tone(659, 659, 0.09, "square", 0.2, 0.09);
    tone(784, 784, 0.16, "square", 0.22, 0.18);
  },
  death: () => {
    noise(0.22, 0.45, 900);
    tone(170, 40, 0.28, "sawtooth", 0.3);
  },
  bossDie: () => {
    noise(0.5, 0.6, 700);
    tone(120, 28, 0.55, "sawtooth", 0.4);
    tone(90, 24, 0.6, "square", 0.3, 0.08);
  },
  bossSpawn: () => {
    tone(55, 110, 0.4, "sawtooth", 0.35);
    noise(0.3, 0.3, 500);
  },
  heal: () => {
    tone(440, 660, 0.14, "sine", 0.22);
  },
  buy: () => {
    tone(660, 660, 0.05, "square", 0.18);
    tone(880, 880, 0.1, "square", 0.18, 0.05);
  },
  sell: () => {
    tone(880, 880, 0.05, "square", 0.18);
    tone(587, 587, 0.1, "square", 0.18, 0.05);
  },
  ui: () => {
    tone(660, 660, 0.03, "square", 0.12);
  },
};

// 同类音效 30ms 去重,弹幕齐射时不爆音
const lastPlayed = new Map<SfxId, number>();
const THROTTLE_MS = 30;

export function sfx(id: SfxId): void {
  if (!ctx || settings.muted || settings.sfxVolume <= 0) return;
  const now = performance.now();
  const last = lastPlayed.get(id);
  if (last !== undefined && now - last < THROTTLE_MS) return;
  lastPlayed.set(id, now);
  RECIPES[id]();
}

// ---- BGM:内置曲目表(FC 风格程序合成,零素材零授权;settings.bgmTrack 切换) ----

/** 一首曲目:旋律 + 和弦根音 + 速度/音色。旋律为相对基准音的半音数,null = 休止 */
interface BgmTrack {
  name: string;
  bpm: number;
  /** 主旋律(相对 A4 半音),8 分音符步进 */
  lead: (number | null)[];
  /** 每 8 步一个和弦根音(相对 A2) */
  barRoot: number[];
  leadType: OscillatorType;
  rootType: OscillatorType;
}

const TRACK_CHUZHENG: BgmTrack = {
  name: "出征",
  bpm: 96,
  // A 小调五声:Am / F / C / G
  lead: [
    12,
    null,
    7,
    null,
    10,
    7,
    null,
    5,
    3,
    null,
    5,
    7,
    null,
    null,
    null,
    null,
    12,
    null,
    10,
    null,
    7,
    5,
    null,
    3,
    0,
    null,
    3,
    5,
    null,
    null,
    null,
    null,
  ],
  barRoot: [0, -4, 3, -2],
  leadType: "square",
  rootType: "triangle",
};

const TRACK_SHIJI: BgmTrack = {
  name: "市集",
  bpm: 76,
  // D 小调五声,慢速悠然:Dm / C / Bb / C
  lead: [
    5,
    null,
    8,
    null,
    10,
    null,
    8,
    null,
    5,
    null,
    3,
    null,
    5,
    null,
    null,
    null,
    5,
    null,
    8,
    null,
    12,
    null,
    10,
    null,
    8,
    null,
    5,
    null,
    3,
    null,
    null,
    null,
  ],
  barRoot: [-7, -9, -11, -9],
  leadType: "triangle",
  rootType: "triangle",
};

const TRACK_KAIXUAN: BgmTrack = {
  name: "凯旋",
  bpm: 118,
  // C 宫五声(大调感),明快:C / Am / F / G
  lead: [
    3,
    7,
    10,
    7,
    12,
    null,
    10,
    7,
    10,
    null,
    7,
    5,
    3,
    null,
    null,
    null,
    3,
    7,
    10,
    12,
    15,
    null,
    12,
    10,
    7,
    null,
    10,
    7,
    5,
    null,
    null,
    null,
  ],
  barRoot: [3, 0, -4, -2],
  leadType: "square",
  rootType: "square",
};

export const BGM_TRACKS: readonly BgmTrack[] = [TRACK_CHUZHENG, TRACK_SHIJI, TRACK_KAIXUAN];
/** 曲名列表(设置 UI 显示用) */
export const BGM_TRACK_NAMES = BGM_TRACKS.map((t) => t.name);

let bgmTimer: ReturnType<typeof setInterval> | null = null;
let bgmStep = 0;
let bgmNextTime = 0;

function currentTrack(): BgmTrack {
  return BGM_TRACKS[settings.bgmTrack % BGM_TRACKS.length] ?? BGM_TRACKS[0];
}

/** 切换曲目(settings.bgmTrack 已改后调用):从头开始新曲 */
export function setBgmTrack(): void {
  bgmStep = 0;
  if (ctx) bgmNextTime = Math.max(bgmNextTime, ctx.currentTime + 0.05);
}

function freq(semi: number, base: number): number {
  return base * Math.pow(2, semi / 12);
}

function bgmNote(freqHz: number, start: number, dur: number, type: OscillatorType, vol: number): void {
  if (!ctx || !bgmGain) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqHz, start);
  gain.gain.setValueAtTime(vol, start);
  gain.gain.setTargetAtTime(0.0001, start + dur * 0.7, dur * 0.15);
  osc.connect(gain).connect(bgmGain);
  osc.start(start);
  osc.stop(start + dur + 0.05);
}

function scheduleBgm(): void {
  if (!ctx) return;
  const track = currentTrack();
  const stepS = 60 / track.bpm / 2; // 8 分音符
  while (bgmNextTime < ctx.currentTime + 0.2) {
    const step = bgmStep % track.lead.length;
    const lead = track.lead[step];
    if (lead !== null) bgmNote(freq(lead, 440), bgmNextTime, stepS * 1.6, track.leadType, 0.09);
    if (step % 8 === 0) {
      const root = track.barRoot[Math.floor(step / 8) % track.barRoot.length];
      bgmNote(freq(root, 110), bgmNextTime, stepS * 3.6, track.rootType, 0.16);
    }
    if (step % 2 === 0 && ctx && bgmGain) {
      // 简易节拍噪声(音量很轻)
      bgmNote(3000, bgmNextTime, 0.02, "square", 0.015);
    }
    bgmNextTime += stepS;
    bgmStep++;
  }
}

/** 启动 BGM(已启动时无害);需在 unlockAudio 之后 */
export function playBgm(): void {
  if (!ctx || bgmTimer !== null) return;
  bgmNextTime = ctx.currentTime + 0.1;
  bgmTimer = setInterval(scheduleBgm, 50);
}
