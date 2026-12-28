export type MythNode = {
  id: string
  name: string
  nameJa?: string | null
  mythology: string
  kind: string
  domains: string[] | null
  description?: string | null
  sourceUrl?: string | null
}

export type RelationshipEdge = {
  source: string
  target: string
  type: string
  sourceUrl?: string | null
}

export type SimilarityEdge = {
  source: string
  target: string
  score: number
  sharedDomains: string[]
}

export type GraphData = {
  nodes: MythNode[]
  links: RelationshipEdge[]
}
