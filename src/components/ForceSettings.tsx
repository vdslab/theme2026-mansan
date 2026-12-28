import type { defaults } from '../graph/simulation'
﻿type Parameter = { key: keyof typeof defaults; label: string; min: number; max: number; step: number; value: number | null; onChange?: (value: number) => void }

export const parameters: Parameter[] = [
  { key: 'relation', label: '関係性による引力', min: 0, max: 1, step: .01, value: null },
  { key: 'similarity', label: '類似性による引力', min: 0, max: 1, step: .01, value: null },
  { key: 'repulsion', label: '斥力', min: 0, max: 1000, step: 10, value: null },
  { key: 'distance', label: 'エッジの自然長', min: 10, max: 300, step: 10, value: null },
  { key: 'center', label: '中心力', min: 0, max: 1, step: .005, value: null },
  { key: 'collision', label: '衝突回避の余白', min: 0, max: 100, step: 1, value: null },
  { key: 'threshold', label: '類似度の閾値', min: 0, max: 1, step: .01, value: null },
]

export function ForceSettings({ parameters, onReset }: { parameters: Parameter[]; onReset?: () => void }) {
  return <section className="force-settings">
    <h3>力学モデル</h3>
    <p className="muted">表示モードで有効な力を変更すると再配置します。</p>
    {parameters.map(parameter => <label key={parameter.key}>{parameter.label}
      <output>{parameter.onChange && parameter.value !== null ? parameter.value : '未接続'}</output>
      <input type="range" min={parameter.min} max={parameter.max} step={parameter.step}
        value={parameter.value ?? parameter.min} disabled={!parameter.onChange || parameter.value === null}
        onChange={event => parameter.onChange?.(Number(event.target.value))} />
    </label>)}
    <button disabled={!onReset} onClick={onReset}>パラメータをリセット</button>
  </section>
}
