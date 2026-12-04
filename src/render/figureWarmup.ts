import { createContext } from 'react'
import type { Object3D, Scene, SkinnedMesh } from 'three/webgpu'

export const FigureWarmupEnabled = createContext(false)

const pending = new WeakMap<Object3D, Set<SkinnedMesh>>()

export function queueFigureWarmup(scene: Scene, meshes: readonly SkinnedMesh[]): () => void {
  let figures = pending.get(scene)
  if (!figures) {
    figures = new Set()
    pending.set(scene, figures)
  }
  for (const mesh of meshes) figures.add(mesh)
  return () => {
    for (const mesh of meshes) figures.delete(mesh)
  }
}

function isHidden(object: Object3D): boolean {
  for (let ancestor: Object3D | null = object; ancestor; ancestor = ancestor.parent) {
    if (!ancestor.visible) return true
  }
  return false
}

function stageFigure(scene: Object3D, mesh: SkinnedMesh): () => void {
  const frustumCulled = mesh.frustumCulled
  mesh.frustumCulled = false
  const parent = mesh.parent
  if (!parent || !isHidden(mesh)) return () => { mesh.frustumCulled = frustumCulled }

  // Walkers start indoors. Submit only the body through the visibility gate,
  // preserving its world transform for the renderer's motion history.
  const visible = mesh.visible
  const count = mesh.count
  const matrixWorldAutoUpdate = mesh.matrixWorldAutoUpdate
  const visibleChildren = mesh.children.filter((child) => child.visible)
  const siblingIndex = parent.children.indexOf(mesh)
  mesh.updateWorldMatrix(true, false)
  mesh.matrixWorldAutoUpdate = false
  mesh.visible = true
  for (const child of visibleChildren) child.visible = false
  // The common renderer treats count=0 as an empty draw on both backends.
  // It still builds the program, using this body's actual morph attributes.
  mesh.count = 0
  scene.add(mesh)
  return () => {
    parent.add(mesh)
    parent.children.pop()
    parent.children.splice(siblingIndex, 0, mesh)
    mesh.count = count
    for (const child of visibleChildren) child.visible = true
    mesh.visible = visible
    mesh.matrixWorldAutoUpdate = matrixWorldAutoUpdate
    mesh.frustumCulled = frustumCulled
  }
}

/** Stage rigs for the real scene draw, including its nested shadow passes.
 * The live MRT, lights and shadow override materials determine program keys. */
export function withFigureWarmup(scene: Object3D, draw: () => void): void {
  const figures = pending.get(scene)
  if (!figures?.size) {
    draw()
    return
  }
  const restore: (() => void)[] = []
  try {
    for (const mesh of figures) restore.push(stageFigure(scene, mesh))
    draw()
    figures.clear()
  } finally {
    for (const undo of restore.reverse()) undo()
  }
}
