import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
} from 'react';
import type { SpinWheelHandle, SpinWheelResult, WheelOption } from '../core/types';
export type { SpinWheelHandle, SpinWheelResult };
import {
  computeSectorArcs,
  computeTargetRotation,
  getRelativeLuminance,
  getSectorAtPointer,
  mixWithWhite,
  pickWeightedIndex,
  type SectorArc,
} from '../core/weights';

interface SpinWheelCanvasProps {
  wheelKey: string;
  options: WheelOption[];
  dimNonWinners: boolean;
  showWeightHints?: boolean;
  confettiOnRare?: boolean;
  disabled?: boolean;
  size?: number;
  /** Invoked whenever a sector divider passes under the 12-o'clock pointer */
  onTick?: (speedRatio: number) => void;
  onSpinStart?: () => void;
  onPointerChange?: (label: string, color: string) => void;
  onSpinEnd?: (result: SpinWheelResult) => void;
  onWheelClick?: () => void;
}

interface ConfettiParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rot: number;
  vrot: number;
  life: number;
  maxLife: number;
}

const FONT_NUM_STACK =
  '"Spline Sans Mono", "Quicksand", "Noto Sans SC", ui-monospace, monospace';

const FONT_STACK =
  '"Quicksand", "Noto Sans SC", "Source Han Sans SC", "Noto Sans CJK SC", "PingFang SC", "Microsoft YaHei", sans-serif';

/**
 * Split long label into up to 2 crisp radial lines if it contains parentheses or exceeds threshold.
 */
function splitLabelLines(label: string, maxCharsPerLine: number): string[] {
  const clean = label.trim();
  if (clean.length <= maxCharsPerLine) return [clean];

  // Prefer splitting cleanly before '(' or '（'
  const parenIdx = clean.search(/[（(]/);
  if (parenIdx >= 1 && parenIdx <= clean.length - 2) {
    const first = clean.slice(0, parenIdx).trim();
    const second = clean.slice(parenIdx).trim();
    if (first.length <= maxCharsPerLine + 2 && second.length <= maxCharsPerLine + 2) {
      return [first, second];
    }
  }
  const mid = Math.ceil(clean.length / 2);
  return [clean.slice(0, mid), clean.slice(mid)];
}

/**
 * High-precision, 1:1 Tiny-Decisions-style weighted wheel canvas.
 * Features:
 * - Soft outer drop shadow & crisp retina DPR rendering
 * - Variable-weight clockwise sectors starting from 12 o'clock
 * - Seamless unified white center hub + integrated 12-o'clock upward teardrop pointer
 * - Auto-sized radial white typography with 2-line wrapping & sector clipping
 * - Smooth pastel fade-out of non-winning slices on stop (exact match to reference video!)
 * - Real-time sector boundary tick sound + live active-option pointer callback
 */
export const SpinWheelCanvas = forwardRef<SpinWheelHandle, SpinWheelCanvasProps>(
  function SpinWheelCanvas(
    {
      wheelKey,
      options,
      dimNonWinners,
      showWeightHints = false,
      confettiOnRare = true,
      disabled = false,
      size = 336,
      onTick,
      onSpinStart,
      onPointerChange,
      onSpinEnd,
      onWheelClick,
    },
    ref
  ) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const arcs = useMemo(() => computeSectorArcs(options), [options]);

    // Mutable animation state for butter-smooth 60/120fps rAF without React thrash
    const rotationRef = useRef<number>(0);
    const winnerIndexRef = useRef<number | null>(null);
    const highlightProgressRef = useRef<number>(0); // 0 = all vivid, 1 = non-winners faded
    const spinningRef = useRef<boolean>(false);
    const rafRef = useRef<number | null>(null);
    const fadeRafRef = useRef<number | null>(null);
    const activeResolveRef = useRef<((res: SpinWheelResult | null) => void) | null>(null);
    const lastPointerIdxRef = useRef<number>(-1);
    const pointerRecoilRef = useRef<number>(0); // subtle spring tick wobble on hub tip
    const confettiRef = useRef<ConfettiParticle[]>([]);

    // Keep latest callbacks in refs
    const propsRef = useRef({
      dimNonWinners,
      showWeightHints,
      confettiOnRare,
      onTick,
      onSpinStart,
      onPointerChange,
      onSpinEnd,
    });
    propsRef.current = {
      dimNonWinners,
      showWeightHints,
      confettiOnRare,
      onTick,
      onSpinStart,
      onPointerChange,
      onSpinEnd,
    };

    const arcsRef = useRef<SectorArc[]>(arcs);
    arcsRef.current = arcs;

    const optionsRef = useRef<WheelOption[]>(options);
    optionsRef.current = options;

    const draw = useCallback(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      const pad = 22; // room for soft outer shadow & confetti
      const cssSize = size + pad * 2;
      const targetW = Math.round(cssSize * dpr);
      const targetH = Math.round(cssSize * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, cssSize, cssSize);

      const cx = cssSize / 2;
      const cy = cssSize / 2;
      const outerR = size / 2;
      const innerR = outerR * 0.208; // exact measured ratio from video (54.8 / 263.5)

      const curArcs = arcsRef.current;
      const rot = rotationRef.current;
      const winIdx = winnerIndexRef.current;
      const fadeP = propsRef.current.dimNonWinners ? highlightProgressRef.current : 0;

      // 1. Soft circular drop shadow under the entire wheel
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.shadowColor = 'rgba(15, 23, 42, 0.09)';
      ctx.shadowBlur = 22;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 6;
      ctx.fill();
      ctx.restore();

      if (curArcs.length === 0) {
        ctx.beginPath();
        ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
        ctx.fillStyle = '#F2F3F5';
        ctx.fill();
        ctx.fillStyle = '#9CA3AF';
        ctx.font = `500 14px ${FONT_STACK}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('请添加选项', cx, cy);
        ctx.restore();
        return;
      }

      // 2. Draw all weighted sectors
      const n = curArcs.length;
      for (let i = 0; i < n; i++) {
        const arc = curArcs[i];
        const a0 = arc.startRad + rot - Math.PI / 2;
        const a1 = arc.endRad + rot - Math.PI / 2;
        const isWinner = winIdx === i;
        const shouldFade = winIdx !== null && !isWinner && fadeP > 0;

        // Slight overlap (0.002 rad) kills hairline anti-alias gaps between adjacent sectors
        const padAngle = n > 1 && !shouldFade ? 0.0018 : 0.0008;

        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, outerR, a0, a1 + padAngle);
        ctx.closePath();

        // Exact video-matched pastel white blend (~74% toward #FFFFFF for non-winners!)
        const fill = shouldFade
          ? mixWithWhite(arc.option.color, 0.74 * fadeP)
          : arc.option.color;
        ctx.fillStyle = fill;
        ctx.fill();
      }

      // Draw winner slice on top when dimmed so its border edges are razor crisp
      if (winIdx !== null && fadeP > 0.01 && curArcs[winIdx]) {
        const wArc = curArcs[winIdx];
        const a0 = wArc.startRad + rot - Math.PI / 2;
        const a1 = wArc.endRad + rot - Math.PI / 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, outerR, a0, a1);
        ctx.closePath();
        ctx.fillStyle = wArc.option.color;
        ctx.fill();

        if (n > 1) {
          ctx.strokeStyle = `rgba(255, 255, 255, ${0.55 * fadeP})`;
          ctx.lineWidth = 1.25;
          ctx.stroke();
        }
      }

      // 3. Draw crisp radial white labels inside each sector (omit on tiny preview wheels < 136px to avoid truncation)
      const radialPad = Math.max(8, outerR * 0.11);
      const radialAvail = outerR - innerR - radialPad;
      const textOuterOffset = outerR - Math.max(7, outerR * 0.068);

      for (let i = 0; outerR >= 68 && i < n; i++) {
        const arc = curArcs[i];
        // Skip ultra-microscopic sectors (< 2.2 deg) text cleanly
        if (arc.sweepDeg < 2.1) continue;

        const a0 = arc.startRad + rot - Math.PI / 2;
        const a1 = arc.endRad + rot - Math.PI / 2;
        const mid = (a0 + a1) / 2;
        const isWinner = winIdx === i;
        const shouldFade = winIdx !== null && !isWinner && fadeP > 0;

        // Calculate chord height at ~65% radius so text fits cleanly inside narrow slices
        const checkR = outerR * 0.64;
        const chordH = 2 * checkR * Math.sin(Math.min(Math.PI * 0.45, arc.sweepRad / 2));

        const label = arc.option.label;
        const canTwoLine = chordH >= 32 && label.length >= 6;
        const lines = canTwoLine ? splitLabelLines(label, 7) : [label];
        const showPct =
          propsRef.current.showWeightHints && chordH >= (lines.length === 2 ? 44 : 28);

        // Adaptive font size
        let fontSize = Math.min(
          16.5,
          Math.max(7.2, (chordH * (lines.length === 2 ? 0.36 : 0.62)))
        );
        if (n >= 28) fontSize = Math.min(fontSize, 10.6);
        else if (n >= 18) fontSize = Math.min(fontSize, 12.2);
        else if (n <= 4) fontSize = Math.min(18, Math.max(11, outerR * 0.1));

        ctx.save();
        // Clip strictly inside the sector wedge to guarantee zero bleed
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, outerR - 1, a0, a1);
        ctx.closePath();
        ctx.clip();

        ctx.translate(cx, cy);
        ctx.rotate(mid);

        // Shrink font if longest line exceeds available radial length (4% safety margin avoids 0.1px ellipsis!)
        const weight = fontSize < 10 ? 500 : 400;
        ctx.font = `${weight} ${fontSize.toFixed(1)}px ${FONT_STACK}`;
        let maxLineW = Math.max(...lines.map((l) => ctx.measureText(l).width));
        const maxAllowedW = radialAvail * 0.94;
        if (maxLineW > maxAllowedW) {
          const ratio = (maxAllowedW / maxLineW) * 0.95;
          fontSize = Math.max(6.8, Math.floor(fontSize * ratio * 10) / 10);
          ctx.font = `${weight} ${fontSize.toFixed(1)}px ${FONT_STACK}`;
          maxLineW = Math.max(...lines.map((l) => ctx.measureText(l).width));
        }

        // Truncate only if still too long at minimum font size
        const renderedLines = lines.map((ln) => {
          if (ctx.measureText(ln).width <= maxAllowedW + 1) return ln;
          let s = ln;
          while (s.length > 1 && ctx.measureText(s + '…').width > maxAllowedW) {
            s = s.slice(0, -1);
          }
          return s + '…';
        });

        const lum = getRelativeLuminance(arc.option.color);
        if (!shouldFade && lum > 0.6) {
          ctx.shadowColor = 'rgba(0, 0, 0, 0.16)';
          ctx.shadowBlur = 2.5;
          ctx.shadowOffsetY = 0.5;
        } else {
          ctx.shadowColor = 'rgba(0, 0, 0, 0.08)';
          ctx.shadowBlur = 1.5;
        }

        const textAlpha = shouldFade ? Math.max(0.45, 1 - 0.48 * fadeP) : 0.98;
        ctx.fillStyle = `rgba(255, 255, 255, ${textAlpha})`;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';

        // Slightly center wide slices' text comfortably between rim and hub, outer-aligned for dense slices
        const anchorX =
          n <= 4
            ? outerR * (outerR < 100 ? 0.89 : 0.84)
            : n <= 9
              ? outerR * 0.9
              : textOuterOffset;

        const lineHeight = fontSize * 1.18;
        const totalTextH = renderedLines.length * lineHeight;
        const startY = -totalTextH / 2 + lineHeight / 2 - (showPct ? 5.5 : 0);

        renderedLines.forEach((ln, li) => {
          ctx.fillText(ln, anchorX, startY + li * lineHeight);
        });

        if (showPct) {
          const pctStr =
            arc.percent >= 10
              ? `${arc.percent.toFixed(0)}%`
              : `${arc.percent.toFixed(1)}%`;
          ctx.font = `400 ${Math.max(8, Math.min(10, fontSize * 0.65)).toFixed(1)}px ${FONT_NUM_STACK}`;
          ctx.fillStyle = `rgba(255, 255, 255, ${shouldFade ? 0.35 : 0.82})`;
          ctx.fillText(pctStr, anchorX, startY + renderedLines.length * lineHeight + 1.5);
        }

        ctx.restore();
      }

      // 4. Subtle crisp inner edge ring around outer rim
      ctx.beginPath();
      ctx.arc(cx, cy, outerR - 0.5, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.045)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // 5. Center white hub + seamless integrated 12-o'clock upward teardrop pointer
      // Matches the exact silhouette from reference video frames (00:00, 00:05, 00:12)!
      ctx.save();
      ctx.translate(cx, cy);
      if (Math.abs(pointerRecoilRef.current) > 0.0005) {
        ctx.rotate(pointerRecoilRef.current);
      }

      const tipH = innerR * 0.34; // how far the triangle rises above circle top
      const shoulderRad = 0.42; // angular half-width where pointer blends into the circle
      const baseLeftX = -innerR * Math.sin(shoulderRad);
      const baseRightX = innerR * Math.sin(shoulderRad);
      const baseY = -innerR * Math.cos(shoulderRad);
      const tipY = -(innerR + tipH);

      ctx.beginPath();
      // Circle arc from top-right shoulder clockwise all the way around to top-left shoulder
      ctx.arc(0, 0, innerR, -Math.PI / 2 + shoulderRad, -Math.PI / 2 - shoulderRad + Math.PI * 2);
      // Smooth curve up to crisp-rounded 12 o'clock tip
      ctx.quadraticCurveTo(baseLeftX * 0.48, tipY + tipH * 0.46, -1.6, tipY + 0.9);
      ctx.quadraticCurveTo(0, tipY - 0.8, 1.6, tipY + 0.9);
      ctx.quadraticCurveTo(baseRightX * 0.48, tipY + tipH * 0.46, baseRightX, baseY);
      ctx.closePath();

      ctx.shadowColor = 'rgba(15, 23, 42, 0.16)';
      ctx.shadowBlur = 14;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 3;
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();

      // Tiny hairline rim for crispness over light faded colors
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.05)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();

      // 6. Optional rare-hit micro confetti particles
      if (confettiRef.current.length > 0) {
        for (const p of confettiRef.current) {
          const alpha = Math.max(0, 1 - p.life / p.maxLife);
          ctx.save();
          ctx.translate(cx + p.x, cy + p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.globalAlpha = alpha;
          ctx.fillRect(-p.size / 2, -p.size * 0.32, p.size, p.size * 0.64);
          ctx.restore();
        }
      }

      ctx.restore();
    }, [size]);

    const cancelAll = useCallback(() => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (fadeRafRef.current !== null) {
        cancelAnimationFrame(fadeRafRef.current);
        fadeRafRef.current = null;
      }
      spinningRef.current = false;
      pointerRecoilRef.current = 0;
      confettiRef.current = [];
      if (activeResolveRef.current) {
        const res = activeResolveRef.current;
        activeResolveRef.current = null;
        res(null);
      }
    }, []);

    // Reset state cleanly when switching to a different wheel
    useEffect(() => {
      cancelAll();
      winnerIndexRef.current = null;
      highlightProgressRef.current = 0;
      lastPointerIdxRef.current = -1;
      // Start at slight balanced angle matching video aesthetics
      rotationRef.current = 0.09;
      draw();
    }, [wheelKey, cancelAll, draw]);

    // Redraw when options, size, or display settings change
    useEffect(() => {
      if (winnerIndexRef.current !== null && winnerIndexRef.current >= options.length) {
        winnerIndexRef.current = null;
        highlightProgressRef.current = 0;
      }
      draw();
    }, [options, size, dimNonWinners, showWeightHints, draw]);

    // Redraw once webfonts (Quicksand + Noto Sans SC) finish loading
    useEffect(() => {
      if (typeof document !== 'undefined' && 'fonts' in document) {
        let active = true;
        document.fonts.ready.then(() => {
          if (active) draw();
        });
        return () => {
          active = false;
        };
      }
    }, [draw]);

    // Cleanup on unmount
    useEffect(() => cancelAll, [cancelAll]);

    const runPostStopFade = useCallback(
      (spawnConfetti: boolean, accentColor: string) => {
        if (fadeRafRef.current !== null) {
          cancelAnimationFrame(fadeRafRef.current);
          fadeRafRef.current = null;
        }
        if (spawnConfetti) {
          const palette = [accentColor, '#E53F45', '#F5AE09', '#22D488', '#4F83E8', '#9B4AEE'];
          const particles: ConfettiParticle[] = [];
          const topY = -size * 0.42;
          for (let i = 0; i < 28; i++) {
            const ang = -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
            const spd = 2.4 + Math.random() * 4.8;
            particles.push({
              x: (Math.random() - 0.5) * 24,
              y: topY + (Math.random() - 0.5) * 14,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd - 1.2,
              size: 5 + Math.random() * 4.5,
              color: palette[i % palette.length],
              rot: Math.random() * Math.PI * 2,
              vrot: (Math.random() - 0.5) * 0.25,
              life: 0,
              maxLife: 44 + Math.random() * 24,
            });
          }
          confettiRef.current = particles;
        }

        const start = performance.now();
        const fadeDur = 310;
        const step = (now: number) => {
          const p = Math.min(1, (now - start) / fadeDur);
          highlightProgressRef.current = 1 - Math.pow(1 - p, 3);
          pointerRecoilRef.current *= 0.78;

          // Step confetti
          if (confettiRef.current.length > 0) {
            confettiRef.current = confettiRef.current
              .map((c) => ({
                ...c,
                x: c.x + c.vx,
                y: c.y + c.vy,
                vy: c.vy + 0.16,
                vx: c.vx * 0.985,
                rot: c.rot + c.vrot,
                life: c.life + 1,
              }))
              .filter((c) => c.life < c.maxLife);
          }

          draw();
          if (p < 1 || confettiRef.current.length > 0 || Math.abs(pointerRecoilRef.current) > 0.001) {
            fadeRafRef.current = requestAnimationFrame(step);
          } else {
            pointerRecoilRef.current = 0;
            fadeRafRef.current = null;
          }
        };
        fadeRafRef.current = requestAnimationFrame(step);
      },
      [draw, size]
    );

    const spin = useCallback<SpinWheelHandle['spin']>(
      (spinOpts) => {
        const curOptions = optionsRef.current;
        const curArcs = arcsRef.current;
        if (spinningRef.current || curOptions.length === 0 || curArcs.length === 0) {
          return Promise.resolve(null);
        }

        const winIdx = pickWeightedIndex(curOptions, spinOpts?.excludeLabels);
        if (winIdx < 0 || !curArcs[winIdx]) return Promise.resolve(null);
        const targetArc = curArcs[winIdx];

        if (fadeRafRef.current !== null) {
          cancelAnimationFrame(fadeRafRef.current);
          fadeRafRef.current = null;
        }
        confettiRef.current = [];

        // Turbo / instant mode (for ultra-fast batch generation)
        if (spinOpts?.instant) {
          const targetRot = computeTargetRotation(rotationRef.current, targetArc, 1, 1);
          rotationRef.current = targetRot;
          winnerIndexRef.current = winIdx;
          highlightProgressRef.current = 1;
          pointerRecoilRef.current = 0;
          lastPointerIdxRef.current = winIdx;
          propsRef.current.onPointerChange?.(targetArc.option.label, targetArc.option.color);
          draw();
          const result: SpinWheelResult = {
            index: winIdx,
            option: targetArc.option,
            percent: targetArc.percent,
          };
          propsRef.current.onSpinEnd?.(result);
          return Promise.resolve(result);
        }

        spinningRef.current = true;
        winnerIndexRef.current = null;
        highlightProgressRef.current = 0;
        propsRef.current.onSpinStart?.();

        const durationMs = Math.max(420, spinOpts?.durationMs ?? 4200);
        const startRot = rotationRef.current;
        const minTurns = spinOpts?.minTurns ?? (durationMs < 1500 ? 3 : 6);
        const maxTurns = spinOpts?.maxTurns ?? (durationMs < 1500 ? 4 : 9);
        const targetRot = computeTargetRotation(startRot, targetArc, minTurns, maxTurns);
        const totalDelta = targetRot - startRot;
        const startTime = performance.now();
        const silent = Boolean(spinOpts?.silent);

        const initSec = getSectorAtPointer(curArcs, startRot);
        lastPointerIdxRef.current = initSec ? initSec.index : -1;

        return new Promise<SpinWheelResult | null>((resolve) => {
          activeResolveRef.current = resolve;

          // Smooth high-exponent deceleration (fast kick + dramatic suspenseful crawl at end)
          const easeOut = (t: number) => 1 - Math.pow(1 - t, 4.35);

          const tick = (now: number) => {
            if (!spinningRef.current) return;
            const elapsed = now - startTime;
            const t = Math.min(1, elapsed / durationMs);
            const eased = easeOut(t);
            const curRot = startRot + totalDelta * eased;
            rotationRef.current = curRot;

            // Instantaneous normalized velocity (0..1)
            const speedRatio = Math.pow(1 - t, 3.35);

            const sec = getSectorAtPointer(curArcs, curRot);
            if (sec && sec.index !== lastPointerIdxRef.current) {
              lastPointerIdxRef.current = sec.index;
              if (!silent) {
                propsRef.current.onTick?.(speedRatio);
              }
              // Tiny tactile notch bounce on pointer tip as divider passes
              pointerRecoilRef.current = Math.min(0.055, 0.018 + speedRatio * 0.032);
              propsRef.current.onPointerChange?.(sec.option.label, sec.option.color);
            } else {
              pointerRecoilRef.current *= 0.82;
            }

            draw();

            if (t < 1) {
              rafRef.current = requestAnimationFrame(tick);
            } else {
              rafRef.current = null;
              spinningRef.current = false;
              rotationRef.current = targetRot;
              winnerIndexRef.current = winIdx;
              lastPointerIdxRef.current = winIdx;
              propsRef.current.onPointerChange?.(targetArc.option.label, targetArc.option.color);

              const isRare =
                propsRef.current.confettiOnRare &&
                curOptions.length >= 4 &&
                targetArc.percent <= 6.5 &&
                durationMs >= 900;
              runPostStopFade(isRare, targetArc.option.color);

              const result: SpinWheelResult = {
                index: winIdx,
                option: targetArc.option,
                percent: targetArc.percent,
              };
              const resFn = activeResolveRef.current;
              activeResolveRef.current = null;
              propsRef.current.onSpinEnd?.(result);
              resFn?.(result);
            }
          };

          rafRef.current = requestAnimationFrame(tick);
        });
      },
      [draw, runPostStopFade]
    );

    useImperativeHandle(
      ref,
      () => ({
        spin,
        cancel: cancelAll,
        resetHighlight: () => {
          winnerIndexRef.current = null;
          highlightProgressRef.current = 0;
          draw();
        },
        isSpinning: () => spinningRef.current,
      }),
      [spin, cancelAll, draw]
    );

    const pad = 22;
    const cssSize = size + pad * 2;

    return (
      <div
        className={`wheel-stage ${disabled ? 'is-disabled' : ''}`}
        style={{ width: cssSize, height: cssSize }}
        onClick={() => {
          if (!disabled && !spinningRef.current) {
            onWheelClick?.();
          }
        }}
        role="button"
        tabIndex={0}
        aria-label="点击转盘旋转"
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !disabled && !spinningRef.current) {
            e.preventDefault();
            onWheelClick?.();
          }
        }}
      >
        <canvas
          ref={canvasRef}
          style={{ width: cssSize, height: cssSize, display: 'block' }}
        />
      </div>
    );
  }
);
