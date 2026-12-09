import type { PluginRegistry } from './registry';
import type { SoundContext } from './types';

let sharedAudioCtx: AudioContext | null = null;
let sharedNoiseBuf: AudioBuffer | null = null;
let lastTickPerf = 0;

function ensureAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctor();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (sharedNoiseBuf && sharedNoiseBuf.sampleRate === ctx.sampleRate) {
    return sharedNoiseBuf;
  }
  const len = Math.floor(ctx.sampleRate * 0.04);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.22));
  }
  sharedNoiseBuf = buf;
  return buf;
}

function makeSoundContext(): SoundContext | null {
  const audioCtx = ensureAudioContext();
  if (!audioCtx) return null;
  return {
    audioCtx,
    getNoiseBuffer: () => getNoiseBuffer(audioCtx),
    now: audioCtx.currentTime,
  };
}

export function playDefaultWinChime(sc: SoundContext, isRare: boolean): void {
  const { audioCtx: ctx, now: t } = sc;
  const notes = isRare
    ? [880, 1108.73, 1318.51, 1760]
    : [1046.5, 1567.98];

  notes.forEach((freq, i) => {
    const delay = isRare ? i * 0.055 : i * 0.015;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = i === 0 ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(freq, t + delay);

    const peak = i === 0 ? 0.16 : isRare ? 0.09 : 0.07;
    const dur = isRare ? 0.65 : 0.52;
    gain.gain.setValueAtTime(0.0001, t + delay);
    gain.gain.linearRampToValueAtTime(peak, t + delay + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + delay + dur);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t + delay);
    osc.stop(t + delay + dur + 0.02);
  });
}

export function playDefaultReroll(sc: SoundContext): void {
  const { audioCtx: ctx, now: t } = sc;
  [540, 420].forEach((freq, i) => {
    const d = i * 0.09;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t + d);
    gain.gain.setValueAtTime(0.0001, t + d);
    gain.gain.linearRampToValueAtTime(0.09, t + d + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.08);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t + d);
    osc.stop(t + d + 0.09);
  });
}

/**
 * Pluggable audio & TTS dispatcher that resolves SoundPackPlugin and TtsProviderPlugin from registry.
 */
export class AudioDispatcher {
  constructor(private registry: PluginRegistry) {}

  unlock(): void {
    ensureAudioContext();
  }

  playTick(soundPackId: string, speedRatio = 0.5): void {
    const pack = this.registry.getSoundPack(soundPackId);
    if (!pack || pack.muted) return;
    const nowPerf = performance.now();
    if (nowPerf - lastTickPerf < 22) return;
    lastTickPerf = nowPerf;

    const sc = makeSoundContext();
    if (!sc) return;
    pack.playTick(sc, Math.max(0, Math.min(1, speedRatio)));
  }

  playWinChime(enabled: boolean, soundPackId: string, isRare = false): void {
    if (!enabled) return;
    const pack = this.registry.getSoundPack(soundPackId);
    if (!pack || pack.muted) return;
    const sc = makeSoundContext();
    if (!sc) return;
    if (pack.playWinChime) pack.playWinChime(sc, isRare);
    else playDefaultWinChime(sc, isRare);
  }

  playReroll(soundPackId: string): void {
    const pack = this.registry.getSoundPack(soundPackId);
    if (!pack || pack.muted) return;
    const sc = makeSoundContext();
    if (!sc) return;
    if (pack.playReroll) pack.playReroll(sc);
    else playDefaultReroll(sc);
  }

  speak(
    text: string,
    opts: { enabled: boolean; providerId: string; rate: number; volume: number }
  ): Promise<void> {
    if (!opts.enabled) return Promise.resolve();
    const provider = this.registry.getTtsProvider(opts.providerId);
    if (!provider) return Promise.resolve();
    return provider.speak(text, { rate: opts.rate, volume: opts.volume });
  }

  stopSpeaking(providerId?: string): void {
    if (providerId) {
      this.registry.getTtsProvider(providerId)?.stop();
      return;
    }
    this.registry.listTtsProviders().forEach((p) => p.stop());
  }
}
