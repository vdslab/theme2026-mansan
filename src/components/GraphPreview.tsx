import type { GraphData } from '../types/graph'

type Props = GraphData & { selectedId?: string; onSelect: (id: string) => void }

export function GraphPreview({ nodes, links, selectedId, onSelect }: Props) {
  const groups = [...new Set(nodes.map(node => node.mythology))]
  const placed = groups.flatMap((group, index) => {
    const members = nodes.filter(node => node.mythology === group)
    return members.map((node, i) => {
      const angle = (i / Math.max(1, members.length - 1)) * Math.PI * 2 - Math.PI / 2
      const center = (index + 0.5) * 100 / groups.length
      const orbit = i === 0 ? 0 : 1
      return {
        ...node,
        x: center + orbit * (39 / groups.length) * Math.cos(angle),
        y: 50 + orbit * 34 * Math.sin(angle),
        tone: index % 2 === 0 ? 'gold' : 'blue',
      }
    })
  })
  const positions = new Map(placed.map(node => [node.id, node]))

  return (
    <div className="plot" aria-label="関係グラフのプレビュー">
      {links.map((link, i) => {
        const a = positions.get(link.source)
        const b = positions.get(link.target)
        if (!a || !b) return null
        const dx = b.x - a.x
        const dy = b.y - a.y
        return <span key={i} aria-hidden="true" className={'edge ' + link.type} style={{
          left: a.x + '%', top: (a.y + (link.type === 'spouseOf' ? 0.8 : 0)) + '%',
          width: `hypot(${dx}cqw, ${dy}cqh)`, rotate: `atan2(${dy}cqh, ${dx}cqw)`,
        }} />
      })}
      {placed.map(node => (
        <button key={node.id} className={`node ${node.kind} ${node.tone}`}
          style={{ left: node.x + '%', top: node.y + '%' }}
          aria-pressed={node.id === selectedId} onClick={() => onSelect(node.id)}>
          <span aria-hidden="true" /><strong>{node.name}</strong>
        </button>
      ))}
    </div>
  )
}
