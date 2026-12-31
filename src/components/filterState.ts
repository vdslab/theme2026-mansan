export type Selection = string[] | null
export type AttributeMode = 'or' | 'and'
export const cultureNames: Record<string, string> = { greek: 'ギリシャ神話', norse: '北欧神話' }
export const kindNames: Record<string, string> = { unknown: '分類不明', deity: '神', titan: 'ティタン', monster: '怪物', spirit: '精霊', hero: '英雄' }
export const relationNames: Record<string, string> = {
  parentOf: '親子', siblingOf: '兄弟・姉妹', spouseOf: '婚姻', enemyOf: '敵対',
  allyOf: '協力', creatorOf: '創造', other: 'その他',
}
export const relationColors: Record<string, string> = {
  parentOf: '#8bb8ed', siblingOf: '#69cfad', spouseOf: '#edb568', enemyOf: '#ff716e',
  allyOf: '#b5d872', creatorOf: '#ed89c6', other: '#b0b5be',
}
export const relationGroup = (type: string) => Object.hasOwn(relationNames, type) ? type : 'other'
export const matches = (selection: Selection, value: string) => selection === null || selection.includes(value)
export function toggleSelection(selection: Selection, value: string, all: string[]): Selection {
  const next = new Set(selection ?? all)
  if (next.has(value)) next.delete(value)
  else next.add(value)
  return next.size === all.length ? null : [...next]
}
export function toggleAttribute(selection: Selection, value: string): Selection {
  if (selection === null) return [value]
  return selection.includes(value) ? selection.filter(item => item !== value) : [...selection, value]
}
export const kindShape = (kind: string) => kind === 'unknown' ? '■' : kind === 'titan' ? '◆' : kind === 'monster' ? '▲' : '●'
