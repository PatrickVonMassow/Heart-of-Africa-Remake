// Applies the counted triage union (docs/triage-1673/union.json) to the work
// order. One-off tool of point 1673; kept beside the record so the applied
// result can be re-derived. Usage:
//   node docs/triage-1673/apply.mjs <repo-root> [--write]
import { readFileSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = process.argv[2]
const write = process.argv.includes('--write')
const here = dirname(fileURLToPath(import.meta.url))
const union = JSON.parse(readFileSync(join(here, 'union.json'), 'utf8'))
const DATE = '17.12.2026'
const SELF = 1673
const REF = 'four-eyes triage, docs/triage-1673/union.json'

const tasksPath = join(root, 'TASKS.md')
const archivePath = join(root, 'docs/tasks-archive.md')
const backlogPath = join(root, 'docs/backlog.md')
const problems = []

// --- TASKS.md: preamble, open-point blocks, trailing blank handling
const tasks = readFileSync(tasksPath, 'utf8').split('\n')
const firstPoint = tasks.findIndex((l) => /^- \[ \] \d+\./.test(l))
const preamble = tasks.slice(0, firstPoint)
const blocks = new Map()
const origOrder = []
let cur = null
for (const line of tasks.slice(firstPoint)) {
  const m = /^- \[ \] (\d+)\./.exec(line)
  if (m) {
    cur = Number(m[1])
    if (blocks.has(cur)) problems.push(`duplicate open point ${cur}`)
    blocks.set(cur, [line])
    origOrder.push(cur)
  } else if (line.trim() === '' || line.startsWith('  ')) {
    blocks.get(cur).push(line)
  } else problems.push(`unexpected line after point ${cur}: ${line.slice(0, 80)}`)
}
for (const [n, b] of blocks) while (b.length && b[b.length - 1].trim() === '') b.pop()

// --- backlog: "## Title" sections
const backlog = readFileSync(backlogPath, 'utf8').split('\n')
function backlogSection(title) {
  const start = backlog.findIndex((l) => l === `## ${title}` || l.startsWith(`## ${title}`))
  if (start < 0) return null
  let end = start + 1
  while (end < backlog.length && !backlog[end].startsWith('## ')) end++
  return { start, end, title: backlog[start].slice(3) }
}
const backlogRemove = [] // {title, reason}

// --- parse union entries
const obsoletePoints = new Map() // n -> {id, reason}
const absorbed = new Map() // n -> {into, id, summary}
const appendTo = new Map() // primary -> [lines]
const backlogSeen = new Set()
function take(map, n, v, what) {
  if (obsoletePoints.has(n) || absorbed.has(n)) problems.push(`point ${n} used twice (${what})`)
  map.set(n, v)
}
for (const e of union.entries) {
  const kind = /^[A-Z]+/.exec(e.defect)[0]
  const text = e.defect.slice(e.defect.indexOf(':') + 1).trim()
  const fileM = /^TASKS\.md#(\d+)$/.exec(e.file)
  const blTitle = e.file.startsWith('docs/backlog.md#') ? e.file.slice('docs/backlog.md#'.length) : null
  if (kind === 'REJECTED') continue
  if (kind === 'OBSOLETE') {
    if (fileM) {
      const n = Number(fileM[1])
      if (!blocks.has(n)) problems.push(`${e.id}: obsolete point ${n} is not open`)
      take(obsoletePoints, n, { id: e.id, reason: text }, e.id)
    } else if (blTitle) {
      if (!backlogSection(blTitle)) problems.push(`${e.id}: backlog section not found: ${blTitle}`)
      else if (backlogSeen.has(blTitle)) problems.push(`${e.id}: backlog twice`)
      else { backlogSeen.add(blTitle); backlogRemove.push({ title: blTitle, reason: `${e.id} obsolete: ${text}` }) }
    } else problems.push(`${e.id}: unknown file ${e.file}`)
    continue
  }
  if (kind !== 'MERGE') { problems.push(`${e.id}: unknown kind ${kind}`); continue }
  // "MERGE a+b+backlog:T1+backlog:T2: summary" — sources resolved against real titles
  let rest = e.defect.slice('MERGE '.length)
  const sources = []
  while (true) {
    const num = /^(\d+)([+:])/.exec(rest)
    if (num) { sources.push(Number(num[1])); rest = rest.slice(num[0].length); if (num[2] === ':') break; continue }
    if (!rest.startsWith('backlog:')) { problems.push(`${e.id}: cannot parse sources at "${rest.slice(0, 60)}"`); break }
    rest = rest.slice('backlog:'.length)
    // longest backlog heading that prefixes rest and is followed by + or :
    const heads = backlog.filter((l) => l.startsWith('## ')).map((l) => l.slice(3))
    let best = null
    for (const h of heads) for (let k = h.length; k > 10; k--) {
      const p = h.slice(0, k)
      if (rest.startsWith(p) && (rest[k] === '+' || rest[k] === ':') && (!best || k > best.k)) { best = { h, k }; break }
    }
    if (!best) { problems.push(`${e.id}: backlog source not found at "${rest.slice(0, 60)}"`); break }
    sources.push({ backlog: best.h })
    const sep = rest[best.k]
    rest = rest.slice(best.k + 1)
    if (sep === ':') break
  }
  const summary = rest.trim()
  if (fileM) {
    const primary = Number(fileM[1])
    if (sources[0] !== primary) problems.push(`${e.id}: primary ${primary} is not first source`)
    if (!blocks.has(primary)) problems.push(`${e.id}: primary ${primary} not open`)
    const add = [`  Merged by point ${SELF} on ${DATE} (${REF} ${e.id}): ${summary}`]
    for (const s of sources.slice(1)) {
      if (typeof s === 'number') {
        if (!blocks.has(s)) { problems.push(`${e.id}: merged point ${s} not open`); continue }
        take(absorbed, s, { into: primary, id: e.id, summary }, e.id)
        add.push(`  Merged from point ${s} (verbatim):`)
        for (const l of blocks.get(s)) add.push(l === '' ? '' : `    ${l}`)
      } else {
        const sec = backlogSection(s.backlog)
        if (backlogSeen.has(s.backlog)) problems.push(`${e.id}: backlog twice ${s.backlog}`)
        backlogSeen.add(s.backlog)
        add.push(`  Merged from backlog entry (verbatim):`)
        for (const l of backlog.slice(sec.start, sec.end)) if (l.trim() !== '') add.push(`    ${l}`)
        backlogRemove.push({ title: s.backlog, reason: `${e.id} merged into point ${primary}` })
      }
    }
    if (appendTo.has(primary)) problems.push(`${e.id}: primary ${primary} merged twice`)
    appendTo.set(primary, add)
  } else if (blTitle) {
    // backlog-only merge: keep the first section, fold the others into it
    const keep = backlogSection(blTitle)
    if (!keep) { problems.push(`${e.id}: backlog primary not found`); continue }
    backlogSeen.add(blTitle)
    const extra = [`Merged by point ${SELF} on ${DATE} (${REF} ${e.id}): ${summary}`]
    for (const s of sources) {
      if (typeof s === 'number' || s.backlog.startsWith(blTitle)) continue
      const sec = backlogSection(s.backlog)
      backlogSeen.add(s.backlog)
      extra.push(`Merged from backlog entry (verbatim):`)
      for (const l of backlog.slice(sec.start, sec.end)) if (l.trim() !== '') extra.push(`    ${l}`)
      backlogRemove.push({ title: s.backlog, reason: `${e.id} merged into backlog entry "${blTitle}"` })
    }
    backlogRemove.push({ title: blTitle, keepWith: extra })
  }
}
for (const n of [...obsoletePoints.keys(), ...absorbed.keys()]) if (appendTo.has(n)) problems.push(`point ${n} removed but also a merge primary`)
for (const [n, a] of absorbed) if (!blocks.has(a.into) || obsoletePoints.has(a.into) || absorbed.has(a.into)) problems.push(`point ${n} merged into removed ${a.into}`)

// --- order
const survivors = origOrder.filter((n) => !obsoletePoints.has(n) && !absorbed.has(n))
const ordered = union.order.map((o) => o.point)
for (const n of ordered) if (!survivors.includes(n)) problems.push(`order names non-survivor ${n}`)
if (new Set(ordered).size !== ordered.length) problems.push('order has duplicates')
const unordered = survivors.filter((n) => !ordered.includes(n))
// SELF goes first (in work); unordered survivors keep their relative order, at the end
const tail = unordered.filter((n) => n !== SELF)
const finalOrder = [SELF, ...ordered.filter((n) => n !== SELF), ...tail]

console.log(`open before: ${origOrder.length}; obsolete: ${obsoletePoints.size}; absorbed: ${absorbed.size}; open after: ${survivors.length}`)
console.log(`backlog sections before: ${backlog.filter((l) => l.startsWith('## ')).length}; removed: ${backlogRemove.filter((r) => !r.keepWith).length}`)
console.log(`survivors outside the union order (kept at the end, original order): ${tail.join(' ')}`)
if (problems.length) { console.log('PROBLEMS:\n' + problems.map((p) => '  ' + p).join('\n')); process.exit(1) }
if (!write) process.exit(0)

// --- write TASKS.md
const out = [...preamble]
for (const n of finalOrder) {
  out.push(...blocks.get(n), ...(appendTo.get(n) || []), '')
}
writeFileSync(tasksPath, out.join('\n'))

// --- archive: append closed blocks
let arch = readFileSync(archivePath, 'utf8').replace(/\n*$/, '\n')
const archived = []
for (const n of origOrder) {
  const o = obsoletePoints.get(n), a = absorbed.get(n)
  if (!o && !a) continue
  const b = blocks.get(n).slice()
  b[0] = b[0].replace('- [ ]', '- [x]')
  b.push(o ? `  Closed ${DATE} by ${SELF} as obsolete (${REF} ${o.id}): ${o.reason}`
           : `  Closed ${DATE} by ${SELF} as merged into point ${a.into} (${REF} ${a.id}): ${a.summary}`)
  arch += '\n' + b.join('\n') + '\n'
  archived.push(n)
}
writeFileSync(archivePath, arch)

// --- backlog: fold merged text into a kept section first, then drop the removed sections
for (const r of backlogRemove) {
  if (!r.keepWith) continue
  const sec = backlogSection(r.title)
  let end = sec.end
  while (end > sec.start + 1 && backlog[end - 1].trim() === '') end--
  backlog.splice(end, 0, ...r.keepWith)
}
const idx = new Set()
for (const r of backlogRemove) if (!r.keepWith) { const s = backlogSection(r.title); for (let i = s.start; i < s.end; i++) idx.add(i) }
writeFileSync(backlogPath, backlog.filter((_, i) => !idx.has(i)).join('\n'))

console.log(`written; archived ${archived.length}: ${archived.join(' ')}`)
console.log('backlog removed:\n' + backlogRemove.filter((r) => !r.keepWith).map((r) => `  - ${r.title} — ${r.reason}`).join('\n'))
