import { expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
const css = readFileSync('src/index.css', 'utf8')

it('keeps the notice and toast at their own layers while sharing a layout stack', () => {
  const style = document.createElement('style')
  style.textContent = css
  document.head.append(style)
  const nodes = ['status-bar', 'journal', 'hud-notice-stack', 'renderer-warning', 'toast', 'dialog-backdrop'].map((className) => {
    const node = document.createElement('div')
    node.className = className
    document.body.append(node)
    return node
  })
  const [status, journal, stack, notice, toast, modal] = nodes
  stack.append(notice, toast)
  const layer = (node: HTMLElement) => Number(getComputedStyle(node).zIndex)
  try {
    expect(layer(status)).toBeGreaterThan(16777271) // maximum drei Html label layer
    expect(layer(notice)).toBeGreaterThan(layer(journal))
    expect(layer(modal)).toBeGreaterThan(layer(notice))
    expect(layer(toast)).toBeGreaterThan(layer(modal))
    const stackStyle = getComputedStyle(stack)
    expect(['', 'auto']).toContain(stackStyle.zIndex)
    expect(['', 'none']).toContain(stackStyle.transform)
  } finally { style.remove(); nodes.forEach((node) => node.remove()) }
})
