import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ForceGraph } from './graph/ForceGraph'
import { defaults } from './graph/simulation'
import { compareDomains } from './graph/similarity'
import { ForceSettings, parameters } from './components/ForceSettings'
import { ExplorerFilters } from './components/ExplorerFilters'
import { InteractiveLegend } from './components/InteractiveLegend'
import { cultureNames, kindNames, matches, relationGroup, relationNames, toggleAttribute } from './components/filterState'
import type { AttributeMode, Selection } from './components/filterState'
import type { GraphData } from './types/graph'
import './styles/workspace.css'

const modes = ['関係性', '類似性', '統合'] as const
const Preview = memo(ForceGraph)
const emptyData: GraphData = { nodes: [], links: [] }
type Tab = 'filters' | 'forces' | 'display'
const tabs: { id: Tab; name: string }[] = [{ id: 'filters', name: '絞り込み' }, { id: 'forces', name: '力学モデル' }, { id: 'display', name: '表示設定' }]

async function loadWikidata(signal: AbortSignal): Promise<GraphData> {
  const response = await fetch(import.meta.env.BASE_URL + 'data/wikidata.json', { signal })
  if (!response.ok) throw new Error('Wikidata request failed')
  const data: GraphData = await response.json()
  if (!Array.isArray(data.nodes) || !Array.isArray(data.links)) throw new Error('Invalid graph')
  return { nodes: data.nodes.map(node => ({ ...node, domains: node.domains ?? null })), links: data.links }
}

export default function App() {
  const [mode, setMode] = useState<typeof modes[number]>('関係性')
  const [settings, setSettings] = useState(defaults)
  const [data, setData] = useState<GraphData>()
  const [error, setError] = useState(false)
  const [selectedId, setSelectedId] = useState<string>()
  const [cultures, setCultures] = useState<Selection>(['greek'])
  const [kinds, setKinds] = useState<Selection>(null)
  const [domains, setDomains] = useState<Selection>(null)
  const [relations, setRelations] = useState<Selection>(null)
  const [attributeMode, setAttributeMode] = useState<AttributeMode>('or')
  const [query, setQuery] = useState('')
  const [resetVersion, setResetVersion] = useState(0)
  const [tab, setTab] = useState<Tab>('filters')
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [detailsOpen, setDetailsOpen] = useState(true)
  const [showLabels, setShowLabels] = useState(true)
  const [showLegend, setShowLegend] = useState(true)
  const [nodeSize, setNodeSize] = useState(19)
  const [paused, setPaused] = useState(false)
  const [scale, setScale] = useState(1)
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const dragRef = useRef<{ pointer: number; x: number; y: number; startX: number; startY: number } | null>(null)
  const [theme, setTheme] = useState(() => {
    try { return localStorage.getItem('myth-theme-preference') === 'dark' ? 'dark' : 'light' }
    catch { return 'light' }
  })
  const [fullscreen, setFullscreen] = useState(false)
  const [toolbarError, setToolbarError] = useState('')
  const graphRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const controller = new AbortController()
    loadWikidata(controller.signal).then(setData).catch(() => { if (!controller.signal.aborted) setError(true) })
    return () => controller.abort()
  }, [])
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try { localStorage.setItem('myth-theme-preference', theme) } catch { /* Storage may be unavailable. */ }
  }, [theme])
  useEffect(() => {
    const change = () => setFullscreen(document.fullscreenElement === graphRef.current)
    document.addEventListener('fullscreenchange', change)
    return () => document.removeEventListener('fullscreenchange', change)
  }, [])

  const allNodes = data?.nodes ?? emptyData.nodes
  const allLinks = data?.links ?? emptyData.links
  const catalog = useMemo(() => {
    const cultureCounts: Record<string, number> = {}
    const kindCounts: Record<string, number> = {}
    const attributes = new Set<string>()
    for (const node of allNodes) {
      cultureCounts[node.mythology] = (cultureCounts[node.mythology] ?? 0) + 1
      kindCounts[node.kind] = (kindCounts[node.kind] ?? 0) + 1
      for (const attribute of node.domains ?? []) attributes.add(attribute)
    }
    return { cultures: Object.keys(cultureCounts), kinds: Object.keys(kindCounts),
      attributes: [...attributes], relations: Object.keys(relationNames), cultureCounts, kindCounts }
  }, [allNodes, allLinks])
  const contextNodes = useMemo(() => {
    const cultureSet = cultures === null ? null : new Set(cultures)
    const kindSet = kinds === null ? null : new Set(kinds)
    const search = query.trim().toLowerCase()
    return allNodes.filter(node => (cultureSet === null || cultureSet.has(node.mythology))
      && (kindSet === null || kindSet.has(node.kind))
      && [node.nameJa, node.name, node.description, ...(node.domains ?? [])].join(' ').toLowerCase().includes(search))
  }, [allNodes, cultures, kinds, query])
  const attributeCounts = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const node of contextNodes) for (const attribute of new Set(node.domains ?? [])) counts[attribute] = (counts[attribute] ?? 0) + 1
    return counts
  }, [contextNodes])
  const nodes = useMemo(() => {
    if (domains === null) return contextNodes
    if (!domains.length) return []
    return contextNodes.filter(node => {
      const attributes = new Set(node.domains ?? [])
      return attributeMode === 'and' ? domains.every(value => attributes.has(value)) : domains.some(value => attributes.has(value))
    })
  }, [contextNodes, domains, attributeMode])
  const byId = useMemo(() => new Map(nodes.map(node => [node.id, node])), [nodes])
  const comparisons = useMemo(() => compareDomains(allNodes), [allNodes])
  const similarities = useMemo(() => mode === '関係性' ? [] : comparisons.filter(edge =>
    edge.score >= settings.threshold && byId.has(edge.source) && byId.has(edge.target)),
    [mode, comparisons, settings.threshold, byId])
  const similarNodes = similarities.filter(edge => edge.source === selectedId || edge.target === selectedId)
  const links = useMemo(() => mode === '類似性' ? [] : allLinks.filter(link => byId.has(link.source) && byId.has(link.target) && matches(relations, relationGroup(link.type))), [mode, allLinks, byId, relations])
  const relationCounts = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const link of allLinks) if (byId.has(link.source) && byId.has(link.target)) counts[relationGroup(link.type)] = (counts[relationGroup(link.type)] ?? 0) + 1
    return counts
  }, [allLinks, byId])
  const color = useCallback((value: string) => {
    const palette = ['#ef9080', '#62d4bb', '#e9ba78', '#ba9bf3', '#8fc8e8', '#e17eaf', '#cbd97e',
      '#68a3ef', '#f19950', '#abd3a1', '#bbafb0', '#f1db96', '#8c88de']
    return palette[catalog.cultures.indexOf(value) % palette.length]
  }, [catalog.cultures])
  const current = selectedId ? byId.get(selectedId) : undefined
  const connections = useMemo(() => links.filter(link => link.source === selectedId || link.target === selectedId), [links, selectedId])
  const showDetails = !!current && detailsOpen
  function resetFilters() {
    setCultures(null); setKinds(null); setDomains(null); setRelations(null); setQuery(''); setAttributeMode('or'); setResetVersion(value => value + 1)
  }
  function resetView() { setScale(1); setOffset({ x: 0, y: 0 }) }
  const selectNode = useCallback((id: string) => { setSelectedId(id); setDetailsOpen(true) }, [])
  function resetDisplay() { setShowLabels(true); setShowLegend(true); setNodeSize(19); setTheme('light'); resetView() }
  async function toggleFullscreen() {
    setToolbarError('')
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await graphRef.current?.requestFullscreen()
    } catch { setToolbarError('全画面表示を開始できませんでした。ブラウザの設定をご確認ください。') }
  }
  const activeConditions: { key: string; label: string; clear: () => void }[] = []
  if (query.trim()) activeConditions.push({ key: 'query', label: '検索 ' + query.trim(), clear: () => setQuery('') })
  function addConditions(prefix: string, selection: Selection, names: Record<string, string>, setter: (value: Selection) => void) {
    if (selection === null) return
    if (!selection.length) activeConditions.push({ key: prefix, label: prefix + ' 選択なし', clear: () => setter(null) })
    for (const value of selection) activeConditions.push({
      key: prefix + value, label: prefix + ' ' + (names[value] ?? value),
      clear: () => setter(selection.length === 1 ? null : selection.filter(item => item !== value)),
    })
  }
  addConditions('神話', cultures, cultureNames, setCultures)
  addConditions('分類', kinds, kindNames, setKinds)
  addConditions('属性', domains, {}, setDomains)
  addConditions('関係', relations, relationNames, setRelations)

  return <main className="workspace-app">
    <header className="masthead">
      <div className="brand"><p className="eyebrow">世界の神話</p><h1>神と怪物の関係性と類似性</h1>
        <p className="app-description">物語のつながりと属性から探索するネットワーク</p></div>
      <label className="search-box"><span>名前・属性で検索</span>
        <input type="search" placeholder="名前・説明・属性を検索…" value={query} onChange={event => setQuery(event.target.value)} /></label>
      <button className="theme-toggle" aria-label={theme === 'dark' ? 'ライトモードに切り替え' : 'ダークモードに切り替え'} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>{theme === 'dark' ? '☀ ライト' : '☾ ダーク'}</button>
      <div className="applied-filters" aria-label="適用中のフィルター">
        <span className="muted">適用中</span>{activeConditions.length ? activeConditions.map(condition =>
          <button className="condition-chip" key={condition.key} onClick={condition.clear} aria-label={condition.label + 'を解除'}>{condition.label}<span aria-hidden="true">×</span></button>) : <span className="muted">すべてのデータ</span>}
      </div>
    </header>
    <div className={'workspace' + (sidebarOpen ? ' has-filters' : '') + (showDetails ? ' has-details' : '')}>
      <aside className="panel filters explorer-panel" id="filter-panel" aria-label="探索と表示の設定" hidden={!sidebarOpen}>
        <div className="panel-heading"><h2>探索パネル</h2><button className="close-sidebar" aria-label="操作パネルを閉じる" onClick={() => setSidebarOpen(false)}>‹</button></div>
        <div className="sidebar-tabs" role="tablist" aria-label="設定の種類">
          {tabs.map((item, index) => <button role="tab" id={'tab-' + item.id} aria-controls={'panel-' + item.id} aria-selected={tab === item.id} tabIndex={tab === item.id ? 0 : -1} key={item.id} onClick={() => setTab(item.id)}
            onKeyDown={event => {
              let next = index
              if (event.key === 'ArrowRight') next = (index + 1) % tabs.length
              else if (event.key === 'ArrowLeft') next = (index + tabs.length - 1) % tabs.length
              else if (event.key === 'Home') next = 0
              else if (event.key === 'End') next = tabs.length - 1
              else return
              event.preventDefault(); setTab(tabs[next].id)
              document.getElementById('tab-' + tabs[next].id)?.focus()
            }}>{item.name}</button>)}
        </div>
        <div id="panel-filters" role="tabpanel" aria-labelledby="tab-filters" hidden={tab !== 'filters'}>
          <ExplorerFilters resetVersion={resetVersion} cultures={catalog.cultures} kinds={catalog.kinds} attributes={catalog.attributes} relations={catalog.relations}
            cultureSelection={cultures} kindSelection={kinds} attributeSelection={domains} relationSelection={relations}
            onCultures={setCultures} onKinds={setKinds} onAttributes={setDomains} onRelations={setRelations}
            attributeMode={attributeMode} onMode={setAttributeMode} cultureCounts={catalog.cultureCounts} kindCounts={catalog.kindCounts}
            attributeCounts={attributeCounts} relationCounts={relationCounts} color={color} onReset={resetFilters} />
        </div>
        <div id="panel-forces" role="tabpanel" aria-labelledby="tab-forces" hidden={tab !== 'forces'}><ForceSettings onReset={() => setSettings(defaults)}
          parameters={parameters.map(parameter => ({
            ...parameter, value: settings[parameter.key],
            onChange: value => setSettings(previous => ({ ...previous, [parameter.key]: value })),
          }))} /></div>
        <div id="panel-display" role="tabpanel" aria-labelledby="tab-display" hidden={tab !== 'display'}>
          <section className="display-settings"><h3>表示設定</h3>
            <label>ノードの大きさ <output>{nodeSize}px</output><input type="range" min="8" max="32" value={nodeSize} onChange={event => setNodeSize(Number(event.target.value))} /></label>
            <button aria-pressed={showLabels} onClick={() => setShowLabels(!showLabels)}>ノードラベル <span>{showLabels ? '表示中' : '非表示'}</span></button>
            <button aria-pressed={showLegend} onClick={() => setShowLegend(!showLegend)}>凡例 <span>{showLegend ? '表示中' : '非表示'}</span></button>
            <button onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>テーマ <span>{theme === 'dark' ? 'ダーク' : 'ライト'}</span></button>
            <button disabled={!document.fullscreenEnabled} onClick={toggleFullscreen}>{fullscreen ? '全画面表示を終了' : '全画面表示'}</button>
            <button className="reset" onClick={resetDisplay}>表示設定をリセット</button>
          </section>
        </div>
      </aside>
      <section className="panel graph" ref={graphRef} aria-label="ネットワーク可視化">
        <div className="graph-header">
          <div className="graph-title"><div><h2>関係グラフ</h2><p>Wikidata · 力学モデル</p></div></div>
          <div className="graph-modes" role="group" aria-label="表示モード">
            {modes.map(value => <button key={value} aria-pressed={mode === value} onClick={() => setMode(value)}>{value}</button>)}
          </div>
          <div className="graph-counts" aria-live="polite"><strong>{nodes.length}<small> / {allNodes.length} 体</small></strong><span>関係（実線）{links.length} · 類似（破線）{similarities.length}</span></div>
          {!sidebarOpen && <button onClick={() => setSidebarOpen(true)}>操作パネルを開く</button>}
          {current && !detailsOpen && <button onClick={() => setDetailsOpen(true)}>詳細を開く</button>}
        </div>
        {mode !== '関係性' && nodes.length > 0 && !similarities.length &&
          <div className="compare-note">{new Set(nodes.map(node => node.mythology)).size < 2
            ? <>異なる神話の共通属性を比較します。<button onClick={() => setCultures(null)}>全神話を選択</button></>
            : '現在の条件で共通属性のある組がありません。絞り込みや類似度の閾値を確認してください。'}</div>}
        <div className="graph-stage"
          onPointerDown={event => {
            if (event.button !== 0 || (event.target as HTMLElement).closest('button, input, output, .force-node')) return
            dragRef.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY, startX: offset.x, startY: offset.y }
            event.currentTarget.setPointerCapture(event.pointerId)
          }}
          onPointerMove={event => {
            const drag = dragRef.current
            if (drag?.pointer === event.pointerId) setOffset({ x: drag.startX + event.clientX - drag.x, y: drag.startY + event.clientY - drag.y })
          }}
          onPointerUp={() => { dragRef.current = null }} onPointerCancel={() => { dragRef.current = null }} onLostPointerCapture={() => { dragRef.current = null }}>
          <div className="graph-toolbar" role="toolbar" aria-label="グラフの操作">
            <button aria-label="拡大" title="拡大" disabled={scale >= 2} onClick={() => setScale(Math.min(2, scale + .2))}>＋</button>
            <output aria-label="拡大率">{Math.round(scale * 100)}%</output>
            <button aria-label="縮小" title="縮小" disabled={scale <= .6} onClick={() => setScale(Math.max(.6, scale - .2))}>−</button>
            <button title="全体表示" onClick={resetView}>全体表示</button>
            <button title="表示位置のリセット" onClick={resetView}>↺<span className="sr-only">表示位置のリセット</span></button>
            <button disabled={!document.fullscreenEnabled} onClick={toggleFullscreen} aria-label={fullscreen ? '全画面表示を終了' : '全画面表示'} title="全画面表示">⛶</button>
            <button disabled={!nodes.length} onClick={() => setPaused(value => !value)}>{paused ? '再開' : '一時停止'}</button>
            {current && <button onClick={() => setSelectedId(undefined)}>選択解除</button>}
          </div>
          {error ? <p className="status" role="alert">Wikidataを読み込めませんでした。ページを再読み込みしてください。</p>
            : !data ? <p className="status" role="status">読み込み中</p>
            : !nodes.length ? <div className="empty-state" role="status"><h3>該当する登場者がいません</h3><p>検索語や選択した条件を変更してください。</p><button onClick={resetFilters}>フィルターをリセット</button></div>
            : <div className={'graph-viewport' + (showLabels ? '' : ' hide-labels')} style={{ transform: 'translate(' + offset.x + 'px, ' + offset.y + 'px) scale(' + scale + ')' }}>
              <Preview paused={paused} settings={settings} similarities={similarities} nodes={nodes} links={links} size={nodeSize} color={color} selectedId={current?.id} onSelect={selectNode} />
            </div>}
        </div>
        {toolbarError && <p className="toolbar-error" role="alert">{toolbarError}</p>}
        {showLegend && <InteractiveLegend cultures={catalog.cultures} kinds={catalog.kinds} selectedCultures={cultures} selectedKinds={kinds} onCultures={setCultures} onKinds={setKinds} color={color} />}
      </section>
      {showDetails && <aside className="panel details" aria-label="選択した登場者の詳細">
        <div className="panel-heading"><h2>登場者の詳細</h2><button onClick={() => setDetailsOpen(false)} aria-label="詳細パネルを閉じる">×</button></div>
        <p className="caption">{cultureNames[current.mythology] ?? current.mythology} / {kindNames[current.kind] ?? current.kind}</p>
        <h3>{current.nameJa || current.name}</h3><p className="node-id">{current.id}</p>
        {current.description && <p>{current.description}</p>}
        <h4>属性 <small>{current.domains?.length ?? 0}</small></h4>
        <div className="tags">{current.domains?.length ? current.domains.map(tag => <button key={tag} aria-pressed={domains?.includes(tag) ?? false} onClick={() => setDomains(toggleAttribute(domains, tag))}>{tag}</button>) : <span className="muted">登録情報なし</span>}</div>
        <h4>関連する存在 <small>{connections.length}</small></h4>
        {connections.length ? <ul className="connection-list">{connections.map((link, index) => {
          const other = byId.get(link.source === selectedId ? link.target : link.source)
          return other && <li key={index}><button onClick={() => selectNode(other.id)}>{other.nameJa || other.name}<span aria-hidden="true">↗</span></button><span>{link.type === 'killedBy' ? (link.source === selectedId ? '加害者' : '被害者') : relationNames[relationGroup(link.type)]}{link.type === 'parentOf' ? (link.source === selectedId ? '（子）' : '（親）') : ''}</span></li>
        })}</ul> : <p className="muted">{mode === '類似性' ? '関係性・統合モードで確認できます。' : '現在の表示条件では関係がありません。'}</p>}
        <h4>類似する存在</h4>
        {similarNodes.length ? <ul className="connection-list">{similarNodes.map(edge => {
          const other = byId.get(edge.source === selectedId ? edge.target : edge.source)!
          return <li key={other.id}><button onClick={() => selectNode(other.id)}>{other.nameJa || other.name}</button>
            <span>{(edge.score * 100).toFixed(1)}% · 共通属性 {edge.sharedDomains.join('、')}</span></li>
        })}</ul> : <p className="muted">{mode === '関係性' ? '類似性・統合モードで比較できます。' : '現在の条件では該当なし'}</p>}
        {current.sourceUrl && <div className="source-block"><h4>データの出典</h4><a href={current.sourceUrl} target="_blank" rel="noreferrer">出典を開く ↗</a></div>}
      </aside>}
    </div>
  </main>
}
