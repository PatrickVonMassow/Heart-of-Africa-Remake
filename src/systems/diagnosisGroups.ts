// The scene group a drawn or uploaded object belongs to, for the Shift+F8
// per-group attribution (item B2): a `diagnosisGroup` tag wins (the settlement
// tags buildings, figures, dressing and sky), else the outermost named node
// below the scene (`travel-terrain`, `travel-dressing`, ...).

interface GroupNode {
  name?: string
  parent?: GroupNode | null
  userData?: Record<string, unknown>
}

/** Instance suffixes (`chunk-3,7`, `hut 4`) fold into one name. */
export function foldName(name: string): string {
  return name.replace(/-?\d+,-?\d+/, '').replace(/[\s-]*\d+$/, '') || name
}

export function diagnosisSceneGroup(object: GroupNode | null | undefined): string {
  let outer: string | null = null
  for (let node = object; node; node = node.parent) {
    const tag = node.userData?.diagnosisGroup
    if (typeof tag === 'string') return tag
    if (node.name && node.parent) outer = node.name
  }
  return outer === null ? '(unnamed)' : foldName(outer)
}

/** The nearest named node: the source an upload is charged to inside its group. */
export function diagnosisSource(object: GroupNode | null | undefined): string {
  for (let node = object; node; node = node.parent) if (node.name) return foldName(node.name)
  return '(unnamed)'
}
