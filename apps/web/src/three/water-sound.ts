/**
 * The sound of water in the 3D view (docs/briefs/moving-rivers.md). The phone makes it itself from filtered noise:
 * nothing to download, nobody's recording, and it works without a connection. Anyone can switch it off, and it stays off.
 */
import { safeStorage, type KeyValueStorage } from "../lib/queue.js";

export type WaterKind = "river-to-sea" | "river-to-lake" | "lake" | "sea";
export interface WaterMix { stream: number; river: number; waves: number }

const ramp = (from: number, to: number, at: number) => Math.max(0, Math.min(1, (at - from) / (to - from)));

/** How loud each kind of water is, 0 to 1, when the water has come this far down the river. Together never above 1. */
export function waterMix(kind: WaterKind, progress: number): WaterMix {
  if (kind === "sea") return { stream: 0, river: 0, waves: 1 };
  if (kind === "lake") return { stream: 0, river: 0, waves: 0.5 };
  const wide = ramp(0.1, 0.5, progress);
  const end = ramp(0.85, 1, progress);
  const waves = end * (kind === "river-to-sea" ? 0.8 : 0.4);
  return { stream: (1 - wide) * 0.7, river: wide * (1 - end) * 0.9 + end * 0.15, waves };
}

const KEY = "dunialab.water-sound.v1";
/** On until somebody switches it off. About the phone, not about a child. */
export const readSoundOn = (storage: KeyValueStorage) => safeStorage(storage).getItem(KEY) !== "off";
export const saveSoundOn = (storage: KeyValueStorage, on: boolean): void => void safeStorage(storage).setItem(KEY, on ? "on" : "off");

const VOLUME = 0.35;
const FADE = 0.4;

export class WaterSound {
  private readonly context = new AudioContext();
  private readonly master = this.context.createGain();
  private readonly layers: Record<keyof WaterMix, GainNode>;
  private playing = false;
  private sleep: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly kind: WaterKind) {
    const { context, master } = this;
    master.gain.value = 0;
    master.connect(context.destination);
    const noise = context.createBuffer(1, context.sampleRate * 5, context.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

    /** Noise through a filter. `sway` moves the filter or the loudness slowly, as real water does. */
    const layer = (type: BiquadFilterType, hz: number, q: number, loud: number, sway: { every: number; filterBy?: number; loudnessBy?: number }) => {
      const source = context.createBufferSource();
      source.buffer = noise;
      source.loop = true;
      const filter = context.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = hz;
      filter.Q.value = q;
      const swell = context.createGain();
      swell.gain.value = loud;
      const level = context.createGain();
      level.gain.value = 0;
      const slow = context.createOscillator();
      slow.frequency.value = 1 / sway.every;
      const depth = context.createGain();
      depth.gain.value = sway.filterBy ?? (sway.loudnessBy ?? 0) * loud;
      slow.connect(depth).connect(sway.filterBy ? filter.frequency : swell.gain);
      source.connect(filter).connect(swell).connect(level).connect(master);
      source.start(0, Math.random() * 5);
      slow.start();
      return level;
    };
    this.layers = {
      stream: layer("bandpass", 1500, 0.8, 0.9, { every: 1.3, filterBy: 450 }),
      river: layer("lowpass", 420, 0.5, 1.6, { every: 5, loudnessBy: 0.2 }),
      waves: layer("lowpass", 850, 0.3, 1.1, { every: 7, loudnessBy: 0.85 }),
    };
    this.flow(0);
  }

  flow(progress: number): void {
    const mix = waterMix(this.kind, progress);
    for (const name of Object.keys(mix) as (keyof WaterMix)[]) this.layers[name].gain.setTargetAtTime(mix[name], this.context.currentTime, FADE);
  }

  /** Fades in or out. Silent, it uses no power. A browser that refuses sound before a tap is asked again by the next call. */
  play(on: boolean): void {
    clearTimeout(this.sleep);
    if (on) void this.context.resume().catch(() => {});
    if (on !== this.playing) {
      const { gain } = this.master;
      gain.cancelScheduledValues(this.context.currentTime);
      gain.setTargetAtTime(on ? VOLUME : 0, this.context.currentTime, FADE / 4);
      this.playing = on;
    }
    if (!on) this.sleep = setTimeout(() => void this.context.suspend().catch(() => {}), FADE * 1000 * 1.5);
  }

  close(): void {
    clearTimeout(this.sleep);
    void this.context.close().catch(() => {});
  }
}
