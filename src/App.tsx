import { useEffect, useState } from 'react'
import { GraphPreview } from './components/GraphPreview'
import type { GraphData } from './types/graph'
import './styles/workspace.css'

const cultureNames: Record<string, string> = { greek: 'ギリシャ神話', norse: '北欧神話' }
const kindNames: Record<string, string> = { deity: '神', titan: 'ティタン', monster: '怪物' }
const relationNames: Record<string, string> = {
  parentOf: '親子', siblingOf: 'きょうだい', spouseOf: '婚姻', enemyOf: '敵対',
}

async function loadSample(signal: AbortSignal): Promise<GraphData> {
  const response = await fetch(import.meta.env.BASE_URL + 'data/sample-greek.json', { signal })
  if (!response.ok) throw new Error('Sample request failed')
  const data: GraphData = await response.json()
  if (!Array.isArray(data.nodes) || !Array.isArray(data.links)) throw new Error('Invalid sample')
  return {
    nodes: data.nodes.map(node => ({ ...node, domains: node.domains ?? null })),
    links: data.links,
  }
}

export default function App() {
  const [data, setData] = useState<GraphData>()
  const [error, setError] = useState(false)
  const [selectedId, setSelectedId] = useState('greek:zeus')
  const [culture, setCulture] = useState('')
  const [kind, setKind] = useState('')
  const [query, setQuery] = useState('')
  const [relation, setRelation] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    loadSample(controller.signal).then(setData).catch(() => {
      if (!controller.signal.aborted) setError(true)
    })
    return () => controller.abort()
  }, [])

  const allNodes = data?.nodes ?? []
  const cultures = [...new Set(allNodes.map(node => node.mythology))]
  const kinds = [...new Set(allNodes.map(node => node.kind))]
  const relations = [...new Set((data?.links ?? []).map(link => link.type))]
  const nodes = allNodes.filter(node => (!culture || node.mythology === culture)
    && (!kind || node.kind === kind)
    && [node.name, node.description, ...(node.domains ?? [])].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  const byId = new Map(nodes.map(node => [node.id, node]))
  const links = (data?.links ?? []).filter(link => byId.has(link.source)
    && byId.has(link.target) && (!relation || link.type === relation))
  const current = byId.get(selectedId)
  const connections = links.filter(link => link.source === selectedId || link.target === selectedId)

  return (
    <main className="workspace-app">
      <header className="masthead">
        <div><p className="eyebrow">世界の神話</p><h1>神と怪物のネットワーク</h1></div>
        <label>名前・属性で検索<input type="search" placeholder="Zeus、thunder など" value={query} onChange={event => setQuery(event.target.value)} /></label>
      </header>
      <div className="workspace">
        <aside className="panel filters">
          <h2>表示条件</h2>
          <label>神話<select value={culture} onChange={event => setCulture(event.target.value)}>
            <option value="">すべて</option>
            {cultures.map(value => <option key={value} value={value}>{cultureNames[value] ?? value}</option>)}
          </select></label>
          <label>分類<select value={kind} onChange={event => setKind(event.target.value)}>
            <option value="">すべて</option>
            {kinds.map(value => <option key={value} value={value}>{kindNames[value] ?? value}</option>)}
          </select></label>
          <label>関係の種類<select value={relation} onChange={event => setRelation(event.target.value)}>
            <option value="">すべて</option>
            {relations.map(value => <option key={value} value={value}>{relationNames[value] ?? value}</option>)}
          </select></label>
          <button className="reset" onClick={() => { setCulture(''); setKind(''); setRelation(''); setQuery('') }}>絞り込みを解除</button>
        </aside>
        <section className="panel graph">
          <div className="graph-header">
            <div><h2>関係グラフ</h2><p>サンプルデータ · 固定配置</p></div>
            {data && <p>{nodes.length}体 · {links.length}件の関係</p>}
          </div>
          {error ? <p className="status" role="alert">サンプルを読み込めませんでした。</p>
            : !data ? <p className="status" role="status">読み込み中</p>
            : nodes.length === 0 ? <p className="status">該当する登場者がいません。</p>
            : <GraphPreview nodes={nodes} links={links} selectedId={current?.id} onSelect={setSelectedId} />}
          <div className="legend">
            <span>● 神</span><span>◆ ティタン</span><span>▲ 怪物</span><span>━ 物語上の関係</span>
            {[...new Set(nodes.map(node => node.mythology))].map((value, index) =>
              <span className={index % 2 === 0 ? 'gold-label' : 'blue-label'} key={value}>● {cultureNames[value] ?? value}</span>)}
          </div>
        </section>
        <aside className="panel details">
          <h2>登場者の詳細</h2>
          {current ? <>
            <p className="caption">{cultureNames[current.mythology] ?? current.mythology} / {kindNames[current.kind] ?? current.kind}</p>
            <h3>{current.name}</h3>
            {current.description && <p>{current.description}</p>}
            <h4>属性</h4>
            <div className="tags">{current.domains?.length
              ? current.domains.map(tag => <span key={tag}>{tag}</span>) : '情報なし'}</div>
            <h4>つながり</h4>
            {connections.length ? <ul>{connections.map((link, index) => {
              const other = byId.get(link.source === selectedId ? link.target : link.source)
              return other && <li key={index}><button onClick={() => setSelectedId(other.id)}>{other.name}</button><span>{relationNames[link.type] ?? link.type}</span></li>
            })}</ul> : <p>現在の表示条件では関係がありません。</p>}
            {current.sourceUrl && <a href={current.sourceUrl} target="_blank" rel="noreferrer">出典を開く ↗</a>}
          </> : <p>グラフから登場者を選んでください。</p>}
        </aside>
      </div>
    </main>
  )
}
