import { useEffect, useState } from 'react'
import type { AttributeMode, Selection } from './filterState'
import { cultureNames, kindNames, kindShape, matches, relationColors, relationNames, toggleAttribute, toggleSelection } from './filterState'

type Props = {
  resetVersion: number; cultures: string[]; kinds: string[]; attributes: string[]; relations: string[]
  cultureSelection: Selection; kindSelection: Selection; attributeSelection: Selection; relationSelection: Selection
  onCultures: (value: Selection) => void; onKinds: (value: Selection) => void
  onAttributes: (value: Selection) => void; onRelations: (value: Selection) => void
  attributeMode: AttributeMode; onMode: (value: AttributeMode) => void
  cultureCounts: Record<string, number>; kindCounts: Record<string, number>
  attributeCounts: Record<string, number>; relationCounts: Record<string, number>
  color: (value: string) => string; onReset: () => void
}

function BulkActions({ onAll, onNone }: { onAll: () => void; onNone: () => void }) {
  return <div className="filter-actions"><button onClick={onAll}>すべて選択</button><button onClick={onNone}>選択解除</button></div>
}

export function ExplorerFilters(p: Props) {
  const [cultureQuery, setCultureQuery] = useState('')
  const [attributeQuery, setAttributeQuery] = useState('')
  const [expanded, setExpanded] = useState(false)
  useEffect(() => { setCultureQuery(''); setAttributeQuery(''); setExpanded(false) }, [p.resetVersion])
  const selectedCultures = p.cultureSelection ?? p.cultures
  const foundCultures = p.cultures.filter(value => [value, cultureNames[value]].join(' ').toLowerCase().includes(cultureQuery.toLowerCase().trim()))
  const foundAttributes = p.attributes.filter(value => value.toLowerCase().includes(attributeQuery.toLowerCase().trim()))
    .sort((a, b) => (p.attributeCounts[b] ?? 0) - (p.attributeCounts[a] ?? 0) || a.localeCompare(b))
  const visibleAttributes = expanded || attributeQuery.trim() ? foundAttributes
    : foundAttributes.filter((value, index) => index < 10 || p.attributeSelection?.includes(value))
  const maxCount = Object.values(p.attributeCounts).reduce((max, count) => Math.max(max, count), 1)

  return <>
    <section className="facet" aria-labelledby="mythology-heading">
      <h3 id="mythology-heading">所属神話 <small>{selectedCultures.length} / {p.cultures.length}</small></h3>
      <label className="facet-search"><span className="sr-only">神話名を検索</span><input type="search" placeholder="神話を検索…" value={cultureQuery} onChange={event => setCultureQuery(event.target.value)} /></label>
      <BulkActions onAll={() => p.onCultures(null)} onNone={() => p.onCultures([])} />
      <div className="selected-myths" aria-label="選択した神話">
        {selectedCultures.map(value => <button className="myth-tag" key={value} onClick={() => p.onCultures(toggleSelection(p.cultureSelection, value, p.cultures))}
          aria-label={(cultureNames[value] ?? value) + 'を選択解除'}><i style={{ background: p.color(value) }} />{cultureNames[value] ?? value}<span>×</span></button>)}
      </div>
      <div className="myth-options" role="group" aria-label="所属神話の候補">
        {foundCultures.map(value => <button className="myth-option" key={value} aria-pressed={matches(p.cultureSelection, value)}
          onClick={() => p.onCultures(toggleSelection(p.cultureSelection, value, p.cultures))}>
          <i style={{ background: p.color(value) }} /><span>{cultureNames[value] ?? value}</span><small>{p.cultureCounts[value] ?? 0}</small><b aria-hidden="true">{matches(p.cultureSelection, value) ? '✓' : '＋'}</b>
        </button>)}
        {!foundCultures.length && <p className="muted">一致する神話がありません。</p>}
      </div>
    </section>
    <section className="facet" aria-labelledby="kind-heading">
      <h3 id="kind-heading">分類</h3>
      <BulkActions onAll={() => p.onKinds(null)} onNone={() => p.onKinds([])} />
      <div className="kind-options" role="group" aria-label="分類">
        {p.kinds.map(value => <button key={value} aria-pressed={matches(p.kindSelection, value)} onClick={() => p.onKinds(toggleSelection(p.kindSelection, value, p.kinds))}>
          <span className="shape-icon" aria-hidden="true">{kindShape(value)}</span><span>{kindNames[value] ?? value}</span><small>{p.kindCounts[value] ?? 0}</small>
        </button>)}
      </div>
    </section>
    <section className="facet" aria-labelledby="attribute-heading">
      <h3 id="attribute-heading">属性の分布 <small>{p.attributes.length} 種</small></h3>
      <label className="facet-search"><span className="sr-only">属性名を検索</span><input type="search" placeholder="属性を検索…" value={attributeQuery} onChange={event => { setAttributeQuery(event.target.value); setExpanded(false) }} /></label>
      <div className="attribute-mode" role="group" aria-label="属性の検索条件">
        <button aria-pressed={p.attributeMode === 'or'} onClick={() => p.onMode('or')}>OR · いずれか</button>
        <button aria-pressed={p.attributeMode === 'and'} onClick={() => p.onMode('and')}>AND · すべて</button>
      </div>
      <p className="muted distribution-note">件数は神話・分類・検索を反映。属性自体の選択と関係線の種類は含みません。</p>
      <BulkActions onAll={() => p.onAttributes([...p.attributes])} onNone={() => p.onAttributes([])} />
      <button className="attribute-clear" onClick={() => p.onAttributes(null)} disabled={p.attributeSelection === null}>属性の条件を解除</button>
      <div className="attribute-bars" role="group" aria-label="属性の分布">
        {visibleAttributes.map(value => <button className="attribute-bar" key={value} aria-pressed={p.attributeSelection?.includes(value) ?? false}
          onClick={() => p.onAttributes(toggleAttribute(p.attributeSelection, value))}>
          <span className="bar-fill" aria-hidden="true" style={{ width: ((p.attributeCounts[value] ?? 0) / maxCount * 100) + '%' }} />
          <span className="bar-label">{value}</span><small>{p.attributeCounts[value] ?? 0}</small>
        </button>)}
        {!visibleAttributes.length && <p className="muted">一致する属性がありません。</p>}
      </div>
      {!attributeQuery.trim() && foundAttributes.length > 10 && <button className="expand-attributes" onClick={() => setExpanded(!expanded)}>{expanded ? '上位10件に戻す' : '残り' + (foundAttributes.length - 10) + '件を表示'}</button>}
    </section>
    <section className="facet" aria-labelledby="relation-heading">
      <h3 id="relation-heading">関係の種類</h3>
      <BulkActions onAll={() => p.onRelations(null)} onNone={() => p.onRelations([])} />
      <div className="relation-chips" role="group" aria-label="関係の種類">
        {p.relations.map(value => <button key={value} aria-pressed={matches(p.relationSelection, value)} onClick={() => p.onRelations(toggleSelection(p.relationSelection, value, p.relations))}><i className="line-key" style={{ color: relationColors[value] }} />{relationNames[value] ?? value}<small>{p.relationCounts[value] ?? 0}</small></button>)}
      </div>
    </section>
    <button className="reset" onClick={() => { p.onReset(); setCultureQuery(''); setAttributeQuery(''); setExpanded(false) }}>フィルターをリセット</button>
  </>
}
