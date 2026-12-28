import { forceCenter, forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY } from 'd3'
import type { GraphData, SimilarityEdge } from '../types/graph.ts'

export const defaults = {
  relation: 0.35, similarity: 0.4, threshold: 0.2, repulsion: 110,
  distance: 80, center: 0.055, collision: 5,
}

export function nodeRadius(size: number, degree: number) {
  return size / 2 * (1 + Math.min(0.8, Math.sqrt(degree) * 0.12))
}

export function createSimulation(data: GraphData, size: number, similarities: SimilarityEdge[], settings: typeof defaults) {
  // D3 mutates both node coordinates and link endpoints. Keep the catalog intact.
  const nodes = data.nodes.map(({ id, kind }) => ({
    id, degree: 0, x: NaN, y: NaN, fx: null as number | null, fy: null as number | null,
    // Bound square and triangular glyphs by their circumcircle.
    radiusFactor: kind === 'unknown' || kind === 'monster' ? Math.SQRT2 : 1,
  }))
  const byId = new Map(nodes.map(node => [node.id, node]))
  const similar = similarities.map(link => ({
    source: byId.get(link.source)!,
    target: byId.get(link.target)!,
    score: link.score,
  }))
  const links = data.links.map(link => ({
    source: byId.get(link.source)!,
    target: byId.get(link.target)!,
  }))
  const edges = [...links, ...similar]
  for (const { source, target } of edges) {
    source.degree++
    target.degree++
  }
  const simulation = forceSimulation(nodes)
    .force('relationship', forceLink(links).distance(settings.distance).strength(settings.relation))
    .force('similarity', forceLink(similar).distance(settings.distance).strength(link => link.score * settings.similarity))
    .force('charge', forceManyBody().strength(-settings.repulsion))
    .force('center', forceCenter(0, 0))
    // Centering the centroid alone would let disconnected nodes drift away.
    .force('x', forceX(0).strength(settings.center))
    .force('y', forceY(0).strength(settings.center))
    .force('collision', forceCollide<(typeof nodes)[number]>(node => nodeRadius(size, node.degree) * node.radiusFactor + settings.collision).iterations(4))
    .velocityDecay(0.4)
  return { simulation, nodes, links: edges }
}
