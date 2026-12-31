import { useLayoutEffect, useRef } from 'react'
import type { GraphData, SimilarityEdge } from '../types/graph'
import { relationColors, relationGroup } from '../components/filterState'
import { createSimulation, defaults, nodeRadius } from './simulation'

type Props = GraphData & {
  selectedId?: string
  onSelect: (id: string) => void
  similarities: SimilarityEdge[]
  settings: typeof defaults
  size: number
  color: (culture: string) => string
}

export function ForceGraph({ nodes, links, similarities, settings, selectedId, onSelect, size, color }: Props) {
  const ref = useRef<SVGSVGElement>(null)
  useLayoutEffect(() => {
    const svg = ref.current!
    const points = svg.querySelectorAll('.force-node')
    const lines = svg.querySelectorAll('line')
    const layout = createSimulation({ nodes, links }, size, similarities, settings)
    layout.nodes.forEach(({ degree }, i) => {
      const scale = nodeRadius(size, degree) / (size / 2)
      points[i].querySelector('circle, polygon, rect')!.setAttribute('transform', 'scale(' + scale + ')')
      points[i].querySelector('text')!.setAttribute('y', String(nodeRadius(size, degree) + 14))
      points[i].classList.toggle('compact', nodes.length > 60 && degree < (nodes.length > 150 ? 10 : 5))
    })
    function draw() {
      let extent = 150
      layout.nodes.forEach(({ x, y }, i) => {
        points[i].setAttribute('transform', `translate(${x} ${y})`)
        extent = Math.max(extent, Math.abs(x) + 45, Math.abs(y) + 45)
      })
      svg.setAttribute('viewBox', `${-extent} ${-extent} ${2 * extent} ${2 * extent}`)
      layout.links.forEach(({ source, target }, i) => {
        const line = lines[i]
        line.setAttribute('x1', String(source.x))
        line.setAttribute('y1', String(source.y))
        line.setAttribute('x2', String(target.x))
        line.setAttribute('y2', String(target.y))
      })
    }
    layout.simulation.tick(5).on('tick', draw)
    draw()
    return () => { layout.simulation.stop() }
  }, [nodes, links, size, similarities, settings])

  const r = size / 2
  return <svg ref={ref} className="plot" aria-label="関係グラフ">
    {links.map((link, i) => <line key={i} className="edge" stroke={relationColors[relationGroup(link.type)]} />)}
    {similarities.map((link, i) => <line key={'sim' + i} className="edge" stroke="#cc9aff"
      strokeDasharray="6 4" strokeWidth={1 + 3 * link.score} />)}
    {nodes.map(node => {
      const name = node.nameJa || node.name
      return <g key={node.id} className="force-node" role="button" tabIndex={0}
        aria-label={name} aria-pressed={selectedId === node.id} fill={color(node.mythology)}
        onClick={() => onSelect(node.id)} onKeyDown={event => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            onSelect(node.id)
          }
        }}>
        <title>{name}</title>
        {node.kind === 'monster' ? <polygon points={`0,${-r} ${r},${r} ${-r},${r}`} />
          : node.kind === 'unknown' ? <rect x={-r} y={-r} width={size} height={size} />
          : <circle r={r} />}
        <text y={r + 14} textAnchor="middle">{name}</text>
      </g>
    })}
  </svg>
}
