/**
 * Zero-asset WebAudio effects for the battlefield. Nothing is allocated until
 * `unlock()` runs inside a user gesture while sound is enabled, and every call
 * is guarded so a missing or blocked audio stack stays silent.
 */

export interface RifleCrackOptions {
  source?: "player" | "defender";
  /** Stereo position, -1 (left) to 1 (right). */
  pan?: number;
}

export interface LastStandAudio {
  /** Call from a pointer or key handler; creates or resumes the context. */
  unlock(): void;
  setEnabled(enabled: boolean): void;
  rifleCrack(options?: RifleCrackOptions): void;
  barricadeThud(intensity?: number): void;
  reloadClick(stage?: "release" | "seat"): void;
  dispose(): void;
}

type AudioContextCtor = typeof AudioContext;

const DEFENDER_CRACK_GAP_S = 0.07;
const THUD_GAP_S = 0.11;
const THUD_PARTIALS = [233, 372, 587, 811] as const;

function resolveContextCtor(): AudioContextCtor | null {
  if (typeof window === "undefined") return null;
  const scope = window as Window & { webkitAudioContext?: AudioContextCtor };
  return window.AudioContext ?? scope.webkitAudioContext ?? null;
}

function swallow(): void {
  /* audio failures are never surfaced */
}

export function createLastStandAudio(): LastStandAudio {
  let context: AudioContext | null = null;
  let master: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  let enabled = false;
  let broken = false;
  let lastDefenderCrack = -1;
  let lastThud = -1;

  function build(): void {
    const Ctor = resolveContextCtor();
    if (!Ctor) {
      broken = true;
      return;
    }
    const ctx = new Ctor();
    const gain = ctx.createGain();
    gain.gain.value = 0.5;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.knee.value = 10;
    limiter.ratio.value = 6;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.12;
    gain.connect(limiter);
    limiter.connect(ctx.destination);

    const length = Math.floor(ctx.sampleRate * 0.6);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) samples[i] = Math.random() * 2 - 1;

    context = ctx;
    master = gain;
    noise = buffer;
  }

  function live(): { ctx: AudioContext; out: GainNode; noise: AudioBuffer } | null {
    if (!enabled || broken || !context || !master || !noise) return null;
    if (context.state !== "running") return null;
    return { ctx: context, out: master, noise };
  }

  function panned(ctx: AudioContext, out: AudioNode, pan: number): AudioNode {
    if (typeof ctx.createStereoPanner !== "function") return out;
    const node = ctx.createStereoPanner();
    node.pan.value = Math.max(-1, Math.min(1, pan));
    node.connect(out);
    return node;
  }

  function burst(
    ctx: AudioContext,
    buffer: AudioBuffer,
    out: AudioNode,
    at: number,
    duration: number,
    peak: number,
    shape: (filter: BiquadFilterNode) => void,
  ): void {
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = 0.85 + Math.random() * 0.3;
    const filter = ctx.createBiquadFilter();
    shape(filter);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    const offset = Math.random() * Math.max(0, buffer.duration - duration - 0.05);
    source.start(at, offset);
    source.stop(at + duration + 0.03);
  }

  function tone(
    ctx: AudioContext,
    out: AudioNode,
    at: number,
    type: OscillatorType,
    fromHz: number,
    toHz: number,
    duration: number,
    peak: number,
  ): void {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(fromHz, at);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, toHz), at + duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    osc.connect(gain);
    gain.connect(out);
    osc.start(at);
    osc.stop(at + duration + 0.03);
  }

  return {
    unlock() {
      if (!enabled || broken) return;
      try {
        if (!context) build();
        if (context && context.state === "suspended") {
          void context.resume().catch(swallow);
        }
      } catch {
        broken = true;
      }
    },

    setEnabled(next) {
      enabled = next;
      if (next || !context) return;
      try {
        if (context.state === "running") void context.suspend().catch(swallow);
      } catch {
        swallow();
      }
    },

    rifleCrack(options) {
      const rig = live();
      if (!rig) return;
      try {
        const { ctx, out, noise: buffer } = rig;
        const at = ctx.currentTime;
        const defender = options?.source === "defender";
        if (defender) {
          if (at - lastDefenderCrack < DEFENDER_CRACK_GAP_S) return;
          lastDefenderCrack = at;
        }
        const level = defender ? 0.3 : 1;
        const bus = panned(ctx, out, options?.pan ?? (defender ? -0.55 : -0.25));

        burst(ctx, buffer, bus, at, 0.12, 0.85 * level, (filter) => {
          filter.type = "bandpass";
          filter.Q.value = 0.9;
          filter.frequency.setValueAtTime(defender ? 1700 : 2300, at);
          filter.frequency.exponentialRampToValueAtTime(480, at + 0.09);
        });
        burst(ctx, buffer, bus, at + 0.004, 0.2, 0.16 * level, (filter) => {
          filter.type = "highpass";
          filter.frequency.setValueAtTime(3200, at);
        });
        tone(ctx, bus, at, "sine", defender ? 150 : 180, 52, 0.085, 0.6 * level);
      } catch {
        swallow();
      }
    },

    barricadeThud(intensity = 1) {
      const rig = live();
      if (!rig) return;
      try {
        const { ctx, out, noise: buffer } = rig;
        const at = ctx.currentTime;
        if (at - lastThud < THUD_GAP_S) return;
        lastThud = at;
        const level = Math.max(0.25, Math.min(1.2, intensity));
        const bus = panned(ctx, out, -0.4);

        tone(ctx, bus, at, "sine", 112, 44, 0.24, 0.8 * level);
        burst(ctx, buffer, bus, at, 0.05, 0.4 * level, (filter) => {
          filter.type = "lowpass";
          filter.frequency.setValueAtTime(900, at);
        });

        const ring = ctx.createBiquadFilter();
        ring.type = "bandpass";
        ring.frequency.setValueAtTime(640, at);
        ring.Q.value = 1.4;
        ring.connect(bus);
        const detune = 1 + (Math.random() - 0.5) * 0.06;
        THUD_PARTIALS.forEach((hz, index) => {
          tone(
            ctx,
            ring,
            at,
            index % 2 === 0 ? "triangle" : "square",
            hz * detune,
            hz * detune * 0.97,
            0.16 + index * 0.05,
            (0.2 * level) / (index + 1),
          );
        });
      } catch {
        swallow();
      }
    },

    reloadClick(stage = "release") {
      const rig = live();
      if (!rig) return;
      try {
        const { ctx, out, noise: buffer } = rig;
        const at = ctx.currentTime;
        const bus = panned(ctx, out, -0.25);
        const tick = (when: number, hz: number, peak: number) => {
          burst(ctx, buffer, bus, when, 0.018, peak, (filter) => {
            filter.type = "highpass";
            filter.frequency.setValueAtTime(2600, when);
          });
          tone(ctx, bus, when, "triangle", hz, hz * 0.58, 0.024, peak * 0.7);
        };
        if (stage === "release") {
          tick(at, 1900, 0.3);
        } else {
          tick(at, 1250, 0.34);
          tick(at + 0.06, 2100, 0.26);
        }
      } catch {
        swallow();
      }
    },

    dispose() {
      enabled = false;
      const ctx = context;
      context = null;
      master = null;
      noise = null;
      if (!ctx) return;
      try {
        if (ctx.state !== "closed") void ctx.close().catch(swallow);
      } catch {
        swallow();
      }
    },
  };
}
