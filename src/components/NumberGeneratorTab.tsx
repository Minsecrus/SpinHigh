import { useEffect, useRef, useState } from 'react';
import { Dices, RotateCcw } from 'lucide-react';
import type { AudioDispatcher } from '../core/audioEngine';
import type { AppSettings } from '../core/types';

interface NumberGeneratorTabProps {
  settings: AppSettings;
  audio: AudioDispatcher;
}

interface NumPreset {
  label: string;
  min: number;
  max: number;
  count: number;
}

const PRESETS: NumPreset[] = [
  { label: '1 ~ 100', min: 1, max: 100, count: 1 },
  { label: '学号 1~50', min: 1, max: 50, count: 1 },
  { label: '高考 300~750', min: 300, max: 750, count: 1 },
  { label: '单科 0~150', min: 0, max: 150, count: 1 },
  { label: '骰子 1~6', min: 1, max: 6, count: 1 },
  { label: '抽 5 个', min: 1, max: 50, count: 5 },
];

export function NumberGeneratorTab({ settings, audio }: NumberGeneratorTabProps) {
  const [minVal, setMinVal] = useState(1);
  const [maxVal, setMaxVal] = useState(100);
  const [count, setCount] = useState(1);
  const [unique, setUnique] = useState(true);
  const [rolling, setRolling] = useState(false);
  const [displayNums, setDisplayNums] = useState<number[]>([]);
  const [history, setHistory] = useState<Array<{ id: number; nums: number[]; range: string }>>([]);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) clearTimeout(timerRef.current);
    };
  }, []);

  const pickNumbers = (lo: number, hi: number, qty: number, noDup: boolean): number[] => {
    const span = hi - lo + 1;
    if (noDup && span <= 2000 && qty <= span) {
      const pool: number[] = [];
      for (let v = lo; v <= hi; v++) pool.push(v);
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      return pool.slice(0, qty);
    }
    const res: number[] = [];
    const seen = new Set<number>();
    let guard = 0;
    while (res.length < qty && guard < qty * 20) {
      guard++;
      const n = lo + Math.floor(Math.random() * span);
      if (noDup && span >= qty && seen.has(n)) continue;
      seen.add(n);
      res.push(n);
    }
    return res;
  };

  const handleGenerate = () => {
    if (rolling) return;
    audio.unlock();
    const lo = Math.min(minVal, maxVal);
    const hi = Math.max(minVal, maxVal);
    const span = hi - lo + 1;
    const qty = Math.max(1, Math.min(20, unique ? Math.min(count, span) : count));

    setRolling(true);
    let step = 0;
    const totalSteps = 18;

    const runStep = () => {
      step++;
      const nums = pickNumbers(lo, hi, qty, unique);
      setDisplayNums(nums);
      if (step < totalSteps) {
        audio.playTick(settings.soundPackId, 1 - step / totalSteps);
        const delay = 36 + Math.pow(step / totalSteps, 2.2) * 140;
        timerRef.current = window.setTimeout(runStep, delay);
      } else {
        setRolling(false);
        audio.playWinChime(settings.winChime, settings.soundPackId, false);
        setHistory((prev) => [{ id: Date.now(), nums, range: `${lo}~${hi}` }, ...prev].slice(0, 15));
        audio.speak(nums.join('，'), {
          enabled: settings.ttsEnabled,
          providerId: settings.ttsProviderId,
          rate: settings.ttsRate,
          volume: settings.ttsVolume,
        });
      }
    };
    runStep();
  };

  return (
    <div className="subpage-container">
      <header className="subpage-header">
        <h1>随机数</h1>
        {history.length > 0 && (
          <button
            className="text-ghost-btn"
            onClick={() => {
              setHistory([]);
              setDisplayNums([]);
            }}
          >
            <RotateCcw size={14} /> 清空
          </button>
        )}
      </header>

      <div className="num-display-stage">
        {displayNums.length === 0 ? (
          <div className="num-big-placeholder">??</div>
        ) : displayNums.length === 1 ? (
          <div className={`num-big-value ${rolling ? 'is-rolling' : ''}`}>
            {displayNums[0]}
          </div>
        ) : (
          <div className="num-multi-grid">
            {displayNums.map((n, i) => (
              <span key={i} className={`num-chip ${rolling ? 'is-rolling' : ''}`}>
                {n}
              </span>
            ))}
          </div>
        )}
        <p className="num-range-caption">
          范围 {Math.min(minVal, maxVal)} ～ {Math.max(minVal, maxVal)} · 抽取 {count} 个
        </p>
      </div>

      <div className="num-action-wrap">
        <button
          className={`spin-pill-btn ${rolling ? 'is-spinning' : ''}`}
          onClick={handleGenerate}
          disabled={rolling}
        >
          <Dices size={17} style={{ marginRight: 6 }} />
          {rolling ? '生成中…' : '生成随机数'}
        </button>
      </div>

      <div className="num-config-card">
        <div className="num-inputs-row">
          <label>
            <span>最小值</span>
            <input
              type="number"
              value={minVal}
              onChange={(e) => setMinVal(parseInt(e.target.value, 10) || 0)}
            />
          </label>
          <label>
            <span>最大值</span>
            <input
              type="number"
              value={maxVal}
              onChange={(e) => setMaxVal(parseInt(e.target.value, 10) || 0)}
            />
          </label>
          <label>
            <span>数量</span>
            <input
              type="number"
              min={1}
              max={20}
              value={count}
              onChange={(e) =>
                setCount(Math.max(1, Math.min(20, parseInt(e.target.value, 10) || 1)))
              }
            />
          </label>
        </div>

        <label className="num-toggle-row">
          <span>不重复抽取</span>
          <input
            type="checkbox"
            className="ios-switch"
            checked={unique}
            onChange={(e) => setUnique(e.target.checked)}
          />
        </label>

        <div className="num-preset-chips">
          {PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              className="cat-chip"
              onClick={() => {
                setMinVal(p.min);
                setMaxVal(p.max);
                setCount(p.count);
              }}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {history.length > 0 && (
        <div className="num-history-card">
          <h3>历史记录</h3>
          <div className="num-history-list">
            {history.map((h) => (
              <div key={h.id} className="num-history-item">
                <span className="num-h-range">{h.range}</span>
                <strong>{h.nums.join(' · ')}</strong>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
