import type { SoundPackPlugin } from '../../core/types';

export const BUILTIN_SOUND_PACKS: SoundPackPlugin[] = [
  {
    id: 'classic',
    label: '经典拨片',
    playTick: ({ audioCtx: ctx, getNoiseBuffer, now: t }, speedRatio) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(920 + speedRatio * 340, t);
      osc.frequency.exponentialRampToValueAtTime(240, t + 0.022);

      const vol = 0.16 + (1 - speedRatio) * 0.06;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(vol, t + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.026);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.03);

      const src = ctx.createBufferSource();
      src.buffer = getNoiseBuffer();
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(2600 + speedRatio * 800, t);
      filter.Q.setValueAtTime(2.4, t);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.11, t);
      nGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.016);
      src.connect(filter);
      filter.connect(nGain);
      nGain.connect(ctx.destination);
      src.start(t);
      src.stop(t + 0.02);
    },
  },
  {
    id: 'wood',
    label: '清脆木音',
    playTick: ({ audioCtx: ctx, now: t }, speedRatio) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(680 + speedRatio * 220, t);
      osc.frequency.exponentialRampToValueAtTime(340, t + 0.03);
      gain.gain.setValueAtTime(0.22, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.035);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.04);
    },
  },
  {
    id: 'soft',
    label: '柔和滴答',
    playTick: ({ audioCtx: ctx, now: t }, speedRatio) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520 + speedRatio * 160, t);
      osc.frequency.exponentialRampToValueAtTime(280, t + 0.024);
      gain.gain.setValueAtTime(0.085, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.028);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.032);
    },
  },
  {
    id: 'mute',
    label: '静音',
    muted: true,
    playTick: () => {},
  },
];
