import type { MythNode, SimilarityEdge } from '../types/graph'

export function compareDomains(nodes: MythNode[]): SimilarityEdge[] {
  const sets = nodes.map(node => new Set(node.domains))
  const edges: SimilarityEdge[] = []
  nodes.forEach((a, i) => {
    if (!sets[i].size) return
    for (let j = i + 1; j < nodes.length; j++) {
      const b = nodes[j]
      if (a.mythology === b.mythology || !sets[j].size) continue
      const sharedDomains = [...sets[i]].filter(id => sets[j].has(id))
      if (!sharedDomains.length) continue
      const score = sharedDomains.length / (sets[i].size + sets[j].size - sharedDomains.length)
      edges.push({ source: a.id, target: b.id, score, sharedDomains })
    }
  })
  return edges.sort((a, b) => b.score - a.score)
}
