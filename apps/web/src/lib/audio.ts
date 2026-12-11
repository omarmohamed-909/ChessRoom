import type { GameKind, Phase } from '@chaos/shared';

export type SfxKind =
  | 'click'
  | 'ready'
  | 'countdown'
  | 'countdownFinal'
  | 'voteZoneA'
  | 'voteZoneB'
  | 'reveal'
  | 'roundStart'
  | 'dash'
  | 'tileCrack'
  | 'pickup'
  | 'deposit'
  | 'gapCleared'
  | 'correctDoor'
  | 'lostBattery'
  | 'wrongDoor'
  | 'fellThrough'
  | 'roundEnd'
  | 'fanfare'
  | 'emoji';

type EngineNodes = {
  ctx: AudioContext;
  sfx: GainNode;
  music: GainNode;
  noise: AudioBuffer;
};

let nodes: EngineNodes | null = null;
let unlockBound = false;

function ensureAudio(): EngineNodes | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!nodes) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      const ctx = new Ctx();
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 18;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.005;
      compressor.release.value = 0.15;
      compressor.connect(ctx.destination);

      const sfx = ctx.createGain();
      sfx.gain.value = 0.85;
      sfx.connect(compressor);

      const music = ctx.createGain();
      music.gain.value = 0.5;
      music.connect(compressor);

      const length = ctx.sampleRate;
      const noise = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;

      nodes = { ctx, sfx, music, noise };
    }
    if (nodes.ctx.state === 'suspended') void nodes.ctx.resume().catch(() => {});
    if (!unlockBound) {
      unlockBound = true;
      const unlock = () => {
        if (nodes?.ctx.state === 'suspended') void nodes.ctx.resume().catch(() => {});
      };
      window.addEventListener('pointerdown', unlock, { passive: true });
      window.addEventListener('keydown', unlock, { passive: true });
    }
    return nodes;
  } catch {
    return null;
  }
}

function voice(
  e: EngineNodes,
  dest: AudioNode,
  opts: {
    type?: OscillatorType;
    freq: number;
    endFreq?: number;
    start: number;
    duration: number;
    gain: number;
    attack?: number;
    cutoff?: number;
  },
) {
  const osc = e.ctx.createOscillator();
  const amp = e.ctx.createGain();
  osc.type = opts.type ?? 'triangle';
  osc.frequency.setValueAtTime(Math.max(20, opts.freq), opts.start);
  if (opts.endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(20, opts.endFreq),
      opts.start + opts.duration,
    );
  }
  const attack = opts.attack ?? 0.008;
  amp.gain.setValueAtTime(0.0001, opts.start);
  amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, opts.gain), opts.start + attack);
  amp.gain.exponentialRampToValueAtTime(0.0001, opts.start + opts.duration);

  if (opts.cutoff) {
    const filter = e.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(opts.cutoff, opts.start);
    osc.connect(filter);
    filter.connect(amp);
  } else {
    osc.connect(amp);
  }
  amp.connect(dest);
  osc.start(opts.start);
  osc.stop(opts.start + opts.duration + 0.015);
}

function noiseBurst(
  e: EngineNodes,
  dest: AudioNode,
  opts: {
    start: number;
    duration: number;
    gain: number;
    filterType?: BiquadFilterType;
    freq?: number;
    endFreq?: number;
    q?: number;
  },
) {
  const src = e.ctx.createBufferSource();
  src.buffer = e.noise;
  src.loop = true;
  const filter = e.ctx.createBiquadFilter();
  filter.type = opts.filterType ?? 'bandpass';
  filter.frequency.setValueAtTime(opts.freq ?? 1200, opts.start);
  if (opts.endFreq !== undefined) {
    filter.frequency.exponentialRampToValueAtTime(opts.endFreq, opts.start + opts.duration);
  }
  filter.Q.value = opts.q ?? 1.4;
  const amp = e.ctx.createGain();
  amp.gain.setValueAtTime(0.0001, opts.start);
  amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, opts.gain), opts.start + 0.006);
  amp.gain.exponentialRampToValueAtTime(0.0001, opts.start + opts.duration);

  src.connect(filter);
  filter.connect(amp);
  amp.connect(dest);
  src.start(opts.start, Math.random() * 0.4);
  src.stop(opts.start + opts.duration + 0.015);
}

/** Legacy helper preserved for direct callers. */
export function tone(freq = 440, duration = 0.12, volume = 0.04, delay = 0) {
  const e = ensureAudio();
  if (!e) return;
  voice(e, e.sfx, {
    type: 'sine',
    freq,
    start: e.ctx.currentTime + delay,
    duration,
    gain: volume,
  });
}

/** Synthesizes tactile arcade sound effects without external audio files. */
export function playSfx(kind: SfxKind) {
  const e = ensureAudio();
  if (!e) return;
  const t = e.ctx.currentTime;
  const out = e.sfx;

  switch (kind) {
    case 'click':
      voice(e, out, { type: 'triangle', freq: 420, endFreq: 640, start: t, duration: 0.055, gain: 0.05 });
      break;
    case 'ready':
      voice(e, out, { type: 'triangle', freq: 440, start: t, duration: 0.08, gain: 0.06 });
      voice(e, out, { type: 'triangle', freq: 659.25, start: t + 0.065, duration: 0.13, gain: 0.07 });
      break;
    case 'countdown':
      voice(e, out, { type: 'triangle', freq: 660, start: t, duration: 0.085, gain: 0.06 });
      voice(e, out, { type: 'sine', freq: 1320, start: t, duration: 0.06, gain: 0.025 });
      break;
    case 'countdownFinal':
      voice(e, out, { type: 'triangle', freq: 880, start: t, duration: 0.13, gain: 0.08 });
      voice(e, out, { type: 'sine', freq: 1760, start: t, duration: 0.09, gain: 0.035 });
      break;
    case 'voteZoneA':
      voice(e, out, { type: 'sine', freq: 493.88, endFreq: 587.33, start: t, duration: 0.09, gain: 0.05 });
      break;
    case 'voteZoneB':
      voice(e, out, { type: 'sine', freq: 587.33, endFreq: 698.46, start: t, duration: 0.09, gain: 0.05 });
      break;
    case 'reveal':
      noiseBurst(e, out, { start: t, duration: 0.14, gain: 0.04, filterType: 'highpass', freq: 2400 });
      [261.63, 329.63, 392, 523.25].forEach((hz, i) =>
        voice(e, out, {
          type: 'triangle',
          freq: hz,
          start: t + i * 0.045,
          duration: 0.28,
          gain: 0.055,
        }),
      );
      break;
    case 'roundStart':
      [392, 523.25, 659.25].forEach((hz, i) =>
        voice(e, out, {
          type: 'sawtooth',
          freq: hz,
          start: t + i * 0.07,
          duration: 0.16,
          gain: 0.05,
          cutoff: 2200,
        }),
      );
      break;
    case 'dash':
      noiseBurst(e, out, {
        start: t,
        duration: 0.15,
        gain: 0.065,
        filterType: 'bandpass',
        freq: 450,
        endFreq: 2100,
        q: 2.2,
      });
      voice(e, out, {
        type: 'triangle',
        freq: 300,
        endFreq: 860,
        start: t,
        duration: 0.13,
        gain: 0.065,
      });
      break;
    case 'tileCrack':
      voice(e, out, { type: 'triangle', freq: 185, endFreq: 78, start: t, duration: 0.09, gain: 0.04 });
      noiseBurst(e, out, { start: t, duration: 0.045, gain: 0.025, filterType: 'bandpass', freq: 1800 });
      break;
    case 'pickup':
      voice(e, out, { type: 'sine', freq: 659.25, start: t, duration: 0.075, gain: 0.055 });
      voice(e, out, { type: 'sine', freq: 987.77, start: t + 0.055, duration: 0.12, gain: 0.06 });
      break;
    case 'deposit':
      [523.25, 659.25, 783.99, 1046.5].forEach((hz, i) =>
        voice(e, out, {
          type: 'triangle',
          freq: hz,
          start: t + i * 0.06,
          duration: 0.18,
          gain: 0.06,
        }),
      );
      break;
    case 'gapCleared':
      voice(e, out, { type: 'triangle', freq: 523.25, endFreq: 587.33, start: t, duration: 0.09, gain: 0.055 });
      voice(e, out, { type: 'triangle', freq: 783.99, endFreq: 880, start: t + 0.07, duration: 0.14, gain: 0.065 });
      break;
    case 'correctDoor':
      [493.88, 622.25, 739.99, 987.77].forEach((hz, i) =>
        voice(e, out, {
          type: 'triangle',
          freq: hz,
          start: t + i * 0.055,
          duration: 0.17,
          gain: 0.055,
        }),
      );
      break;
    case 'lostBattery':
      voice(e, out, {
        type: 'sawtooth',
        freq: 350,
        endFreq: 135,
        start: t,
        duration: 0.22,
        gain: 0.055,
        cutoff: 1100,
      });
      noiseBurst(e, out, { start: t, duration: 0.1, gain: 0.035, filterType: 'bandpass', freq: 900 });
      break;
    case 'wrongDoor':
      voice(e, out, {
        type: 'sawtooth',
        freq: 311.13,
        endFreq: 277.18,
        start: t,
        duration: 0.13,
        gain: 0.05,
        cutoff: 900,
      });
      voice(e, out, {
        type: 'sawtooth',
        freq: 246.94,
        endFreq: 196,
        start: t + 0.12,
        duration: 0.2,
        gain: 0.05,
        cutoff: 800,
      });
      break;
    case 'fellThrough':
      voice(e, out, { type: 'sine', freq: 520, endFreq: 95, start: t, duration: 0.34, gain: 0.07 });
      noiseBurst(e, out, { start: t + 0.16, duration: 0.14, gain: 0.03, filterType: 'lowpass', freq: 420 });
      break;
    case 'roundEnd':
      [392, 493.88, 587.33].forEach((hz, i) =>
        voice(e, out, { type: 'triangle', freq: hz, start: t + i * 0.08, duration: 0.22, gain: 0.055 }),
      );
      break;
    case 'fanfare':
      [
        { hz: 523.25, at: 0, dur: 0.14 },
        { hz: 659.25, at: 0.11, dur: 0.14 },
        { hz: 783.99, at: 0.22, dur: 0.16 },
        { hz: 1046.5, at: 0.36, dur: 0.48 },
        { hz: 783.99, at: 0.36, dur: 0.48 },
        { hz: 659.25, at: 0.36, dur: 0.48 },
      ].forEach((n) =>
        voice(e, out, {
          type: 'triangle',
          freq: n.hz,
          start: t + n.at,
          duration: n.dur,
          gain: 0.06,
        }),
      );
      break;
    case 'emoji':
      voice(e, out, { type: 'sine', freq: 430, endFreq: 780, start: t, duration: 0.085, gain: 0.04 });
      break;
  }
}

const MOTIFS: Record<GameKind, number[]> = {
  zone: [146.83, 220, 293.66, 261.63, 146.83, 233.08, 293.66, 220],
  tiles: [220, 261.63, 329.63, 392, 329.63, 293.66, 261.63, 196],
  batteries: [164.81, 196, 246.94, 293.66, 329.63, 293.66, 246.94, 196],
  doors: [261.63, 311.13, 392, 370, 392, 466.16, 392, 311.13],
};

const VOTE_BASS = [110, 110, 130.81, 146.83, 110, 110, 164.81, 146.83];
const LOBBY_CHORDS = [
  [220, 261.63, 329.63],
  [196, 246.94, 293.66],
  [174.61, 220, 261.63],
  [196, 246.94, 329.63],
];

/** Adaptive lookahead Web Audio sequencer for Lobby, Vote, and Playing phases. */
export function startArcadeMusic(mode: { phase: Phase; game: GameKind }): () => void {
  const e = ensureAudio();
  if (!e) return () => {};

  const stepSec = mode.phase === 'lobby' ? 0.28 : mode.phase === 'vote' ? 0.22 : 0.19;
  let stepIndex = 0;
  let nextTime = e.ctx.currentTime + 0.05;
  let stopped = false;

  const scheduleStep = (step: number, at: number) => {
    if (stopped || (typeof document !== 'undefined' && document.hidden)) return;
    const out = e.music;

    if (mode.phase === 'lobby') {
      if (step % 4 === 0) {
        const chord = LOBBY_CHORDS[Math.floor(step / 4) % LOBBY_CHORDS.length];
        for (const hz of chord) {
          voice(e, out, { type: 'sine', freq: hz, start: at, duration: stepSec * 3.4, gain: 0.018 });
        }
      }
      if (step % 2 === 1) {
        noiseBurst(e, out, {
          start: at,
          duration: 0.035,
          gain: 0.008,
          filterType: 'highpass',
          freq: 5200,
        });
      }
      return;
    }

    if (mode.phase === 'vote') {
      const bass = VOTE_BASS[step % VOTE_BASS.length];
      voice(e, out, {
        type: 'triangle',
        freq: bass,
        start: at,
        duration: stepSec * 0.8,
        gain: 0.032,
      });
      if (step % 2 === 1) {
        noiseBurst(e, out, {
          start: at,
          duration: 0.03,
          gain: 0.012,
          filterType: 'highpass',
          freq: 6000,
        });
      }
      return;
    }

    // Active 'playing' groove (kick + hi-hat + bass + arena motif)
    if (step % 4 === 0) {
      voice(e, out, {
        type: 'sine',
        freq: 125,
        endFreq: 44,
        start: at,
        duration: 0.11,
        gain: 0.055,
      });
    }
    if (step % 2 === 1) {
      noiseBurst(e, out, {
        start: at,
        duration: 0.035,
        gain: 0.014,
        filterType: 'highpass',
        freq: 6500,
      });
    }
    const motif = MOTIFS[mode.game] ?? MOTIFS.tiles;
    const lead = motif[step % motif.length];
    if (step % 2 === 0) {
      voice(e, out, {
        type: 'triangle',
        freq: lead / 2,
        start: at,
        duration: stepSec * 0.85,
        gain: 0.034,
      });
    }
    if (step % 16 !== 7 && step % 16 !== 15) {
      voice(e, out, {
        type: 'sawtooth',
        freq: lead,
        start: at,
        duration: stepSec * 0.65,
        gain: 0.018,
        cutoff: 1500,
      });
    }
  };

  const timer = window.setInterval(() => {
    if (stopped) return;
    if (e.ctx.state === 'suspended') return;
    const now = e.ctx.currentTime;
    if (nextTime < now) nextTime = now + 0.02;
    while (nextTime < now + 0.25) {
      scheduleStep(stepIndex++, nextTime);
      nextTime += stepSec;
    }
  }, 90);

  return () => {
    stopped = true;
    window.clearInterval(timer);
  };
}
