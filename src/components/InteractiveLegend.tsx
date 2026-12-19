import type { Selection } from './filterState'
import { cultureNames, kindNames, kindShape, matches, toggleSelection } from './filterState'

export function InteractiveLegend({ cultures, kinds, selectedCultures, selectedKinds, onCultures, onKinds, color }: {
  cultures: string[]; kinds: string[]; selectedCultures: Selection; selectedKinds: Selection
  onCultures: (value: Selection) => void; onKinds: (value: Selection) => void; color: (value: string) => string
}) {
  return <details className="legend-disclosure" open>
    <summary>凡例 · クリックして表示を切り替え</summary>
    <div className="interactive-legend">
      <div className="legend-row" role="group" aria-label="神話の凡例">{cultures.map(value => <button key={value} aria-pressed={matches(selectedCultures, value)} onClick={() => onCultures(toggleSelection(selectedCultures, value, cultures))}><i style={{ background: color(value) }} />{cultureNames[value] ?? value}</button>)}</div>
      <div className="legend-row" role="group" aria-label="分類の凡例">{kinds.map(value => <button key={value} aria-pressed={matches(selectedKinds, value)} onClick={() => onKinds(toggleSelection(selectedKinds, value, kinds))}><span aria-hidden="true">{kindShape(value)}</span>{kindNames[value] ?? value}</button>)}</div>
    </div>
  </details>
}
