import { useLayoutEffect, useRef } from 'react'
import type { GraphData, SimilarityEdge } from '../types/graph'
import { relationColors, relationGroup } from '../components/filterState'
import { createSimulation, defaults, nodeRadius } from './simulation'

type Props = GraphData & {
  paused: boolean
  selectedId?: string
  onSelect: (id: string) => void
  similarities: SimilarityEdge[]
  settings: typeof defaults
  size: number
  color: (culture: string) => string
}

export function ForceGraph({ paused, nodes, links, similarities, settings, selectedId, onSelect, size, color }: Props) {
  const ref = useRef<SVGSVGElement>(null)
  const simulation = useRef<ReturnType<typeof createSimulation>['simulation'] | null>(null)
  const stopped = useRef(paused)
  const suppressClick = useRef(false)
  useLayoutEffect(() => {
    stopped.current = paused
    const sim = simulation.current
    if (!sim) return
    if (paused) sim.stop()
    else sim.alpha(Math.max(0.3, sim.alpha())).restart()
  }, [paused])

  useLayoutEffect(() => {
    const svg = ref.current!
    const points = svg.querySelectorAll<SVGGElement>('.force-node')
    const lines = svg.querySelectorAll('line')
    const layout = createSimulation({ nodes, links }, size, similarities, settings)
    simulation.current = layout.simulation
    const listeners = new AbortController()
    let dragging = false
    layout.nodes.forEach(({ degree }, i) => {
      const scale = nodeRadius(size, degree) / (size / 2)
      points[i].querySelector('circle, polygon, rect')!.setAttribute('transform', 'scale(' + scale + ')')
      points[i].querySelector('text')!.setAttribute('y', String(nodeRadius(size, degree) + 14))
      points[i].classList.toggle('compact', nodes.length > 60 && degree < (nodes.length > 150 ? 10 : 5))
    })
    const options = { signal: listeners.signal }
    let start: {
      id: number; x: number; y: number; dx: number; dy: number
      node: typeof layout.nodes[number]; direct: boolean; inverse: DOMMatrix
    } | undefined

    svg.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0 || start) return
      suppressClick.current = false
      const matrix = svg.getScreenCTM()
      if (!matrix) return
      const inverse = matrix.inverse()
      const pos = new DOMPoint(event.clientX, event.clientY).matrixTransform(inverse)
      const target = (event.target as Element).closest('.force-node')
      // Prefer the actual glyph. In the gap between nodes, take the nearest center.
      const reach = event.pointerType === 'touch' ? 20 : 15
      const node = target ? layout.nodes[Array.from(points).indexOf(target as SVGGElement)]
        : layout.simulation.find(pos.x, pos.y, reach / Math.hypot(matrix.a, matrix.b))
      if (!node) return
      event.stopPropagation()
      start = { id: event.pointerId, x: event.clientX, y: event.clientY, dx: node.x - pos.x,
        dy: node.y - pos.y, node, direct: !!target, inverse }
      node.fx = node.x
      node.fy = node.y
      const capture = target ?? svg
      capture.setPointerCapture(event.pointerId)
    }, options)
    svg.addEventListener('pointermove', event => {
      if (start?.id !== event.pointerId) return
      const threshold = event.pointerType === 'touch' ? 4 : 2
      if (!dragging && Math.hypot(event.clientX - start.x, event.clientY - start.y) < threshold) return
      if (!dragging) {
        dragging = true
        suppressClick.current = true
        if (!stopped.current) layout.simulation.alphaTarget(0.25).restart()
      }
      const pos = new DOMPoint(event.clientX, event.clientY).matrixTransform(start.inverse)
      const { node } = start
      node.x = node.fx = pos.x + start.dx
      node.y = node.fy = pos.y + start.dy
      // While running, the next simulation tick already draws the full graph.
      if (stopped.current) draw()
    }, options)
    function release(event: PointerEvent) {
      if (start?.id !== event.pointerId) return
      const { node, direct } = start
      start = undefined
      node.fx = node.fy = null
      if (!dragging) {
        if (!direct && event.type === 'pointerup') onSelect(node.id)
        return
      }
      dragging = false
      layout.simulation.alphaTarget(0)
      if (!stopped.current) layout.simulation.alpha(0.35).restart()
    }
    svg.addEventListener('pointerup', release, options)
    svg.addEventListener('pointercancel', release, options)
    svg.addEventListener('lostpointercapture', release, options)
    function draw() {
      let extent = 150
      layout.nodes.forEach(({ x, y }, i) => {
        points[i].setAttribute('transform', `translate(${x} ${y})`)
        extent = Math.max(extent, Math.abs(x) + 45, Math.abs(y) + 45)
      })
      if (!start) svg.setAttribute('viewBox', `${-extent} ${-extent} ${2 * extent} ${2 * extent}`)
      layout.links.forEach(({ source, target }, i) => {
        const line = lines[i]
        line.setAttribute('x1', String(source.x))
        line.setAttribute('y1', String(source.y))
        line.setAttribute('x2', String(target.x))
        line.setAttribute('y2', String(target.y))
      })
    }
    layout.simulation.tick(5).on('tick', draw)
    if (stopped.current) layout.simulation.stop()
    draw()
    return () => {
      listeners.abort()
      layout.simulation.stop()
      simulation.current = null
    }
  }, [nodes, links, size, similarities, settings, onSelect])

  const neighbors = new Set([selectedId])
  function edgeClass(edge: { source: string; target: string }) {
    if (!selectedId) return 'edge'
    if (edge.source !== selectedId && edge.target !== selectedId) return 'edge dimmed'
    neighbors.add(edge.source)
    neighbors.add(edge.target)
    return 'edge highlighted'
  }
  const r = size / 2
  return <svg ref={ref} className="plot" aria-label="関係グラフ">
    {links.map((link, i) => <line key={i} className={edgeClass(link)} stroke={relationColors[relationGroup(link.type)]} />)}
    {similarities.map((link, i) => <line key={'sim' + i} className={edgeClass(link)} stroke="#cc9aff"
      strokeDasharray="6 4" strokeWidth={1 + 3 * link.score} />)}
    {nodes.map(node => {
      const name = node.nameJa || node.name
      return <g key={node.id} className="force-node" data-muted={!!selectedId && !neighbors.has(node.id)} role="button" tabIndex={0}
        aria-label={name} aria-pressed={selectedId === node.id} fill={color(node.mythology)}
        onClick={event => { if (!suppressClick.current || !event.detail) onSelect(node.id) }} onKeyDown={event => {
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
