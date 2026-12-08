import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

// The journal's handwriting ships with the game instead of being borrowed from the host.
const css = readFileSync('src/index.css', 'utf8')
const BUNDLED = "'La Belle Aurore'"

describe('bundled journal handwriting', () => {
  it('names the bundled face first in every handwriting stack, generic cursive last', () => {
    const stacks = [...css.matchAll(/font(?:-family)?:\s*([^;]*'Segoe Script'[^;]*);/g)].map((m) => m[1])
    expect(stacks.length).toBeGreaterThanOrEqual(2)
    for (const stack of stacks) {
      const families = stack.replace(/^\d+px\s+/, '').split(',').map((f) => f.trim())
      expect(families[0]).toBe(BUNDLED)
      expect(families.at(-1)).toBe('cursive')
    }
  })

  it('defines the face from a repository-local woff2 with its licence beside it', () => {
    const face = [...css.matchAll(/@font-face\s*{([^}]*)}/g)].map((m) => m[1]).find((b) => b.includes(BUNDLED))
    expect(face).toBeDefined()
    const src = /url\('([^']+)'\)/.exec(face!)?.[1]
    expect(src).toBeDefined()
    expect(src).not.toMatch(/^(https?:)?\/\//)
    const file = resolve('src', src!)
    expect(existsSync(file)).toBe(true)
    expect(existsSync(resolve('src/assets/fonts/la-belle-aurore-OFL.txt'))).toBe(true)
  })
})
