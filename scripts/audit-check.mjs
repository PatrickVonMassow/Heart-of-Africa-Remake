// Dependency audit gate (CLAUDE.md §7.1 pt.18). `npm audit` fails the whole run
// on ANY vulnerability, including ones with NO upstream fix — which then blocks
// CI indefinitely. The rule is: a vulnerability with no upstream fix, or whose only
// fix is a deferred upgrade with its own work-order point, is RECORDED here with its
// advisory ID and justification (not silently ignored), while every NEW advisory
// still fails loudly. This wraps `npm audit --json`, tolerates the recorded
// allowlist, and exits non-zero for anything else.
import { execSync } from 'node:child_process'

// tar <8 symlink-escape, extraction-deadlock and archive-parser advisories (01./02.12.2026).
const TAR7_EXTRACT_REASON =
  'tar <8 symlink containment escape / extraction deadlock / PAX-GNU header parsing: a TRANSITIVE dep of ' +
  'kokoro-js (@huggingface/transformers -> onnxruntime-node, which pins tar ^7). ' +
  'Its only use is the onnxruntime-node install script piping its own download ' +
  'through tar.t (list) and writing only File entries by basename; tar.x/Unpack ' +
  'and symlink entries are never reached, and tar is not in the browser bundle. ' +
  'The parser defects need a hostile archive; the only archive it ever reads is ' +
  "onnxruntime's own HTTPS release download, fetched at npm install on Linux/x64 for the CUDA EP. " +
  'The fix is tar 8 (major, outside ^7). Accepted 02.12.2026.'
const TAR7_EXTRACT_IDS = [
  'GHSA-mhqm-9wj8-w7r4',
  'GHSA-jmj2-9c5q-vw73',
  'GHSA-hqgx-p3r3-2cfg',
  'GHSA-gvrf-jx37-rjv5',
  'GHSA-6wwr-g865-f46r',
  'GHSA-4pf9-5fpx-xmr6',
  'GHSA-3wwj-8j6r-q339',
  'GHSA-98v3-7xjr-fg83',
  'GHSA-wpwg-r92p-fjjh',
  'GHSA-rgjp-p5j7-w36x',
  'GHSA-qv2w-fc3h-pm27',
  'GHSA-p96f-8xj2-g85p',
  'GHSA-mpg7-vg3p-wc3m',
  'GHSA-ffhw-4r4q-5cwv',
  'GHSA-7c32-79xj-j3jp',
  'GHSA-72fp-85cc-g945',
  'GHSA-ph3c-p786-j4rp',
  'GHSA-xm6h-2993-3ch9',
  'GHSA-9hmx-4f52-v64x',
  'GHSA-5qxq-cgm8-6j7r',
  'GHSA-343g-5v7x-x325',
]

// KNOWN + ACCEPTED advisories (no upstream fix, or a deferred fix). Re-check periodically.
const ALLOW = new Map([
  ...TAR7_EXTRACT_IDS.map((id) => [id, TAR7_EXTRACT_REASON]),
  [
    'GHSA-25mm-r35j-6hgm',
    'tar UnpackSync hang after a failing entry: a TRANSITIVE dep of kokoro-js ' +
      '(@huggingface/transformers -> onnxruntime-node, which pins tar ^7). Its ' +
      'only use is the onnxruntime-node install script calling tar.t (list) on ' +
      'its own download; UnpackSync is never reached and tar is not in the ' +
      'browser bundle. The fix is tar 8 (major, outside ^7). Accepted 01.12.2026.',
  ],
  [
    'GHSA-9239-v992-p74f',
    'tar <8 unbounded memory allocation past maxDecompressionRatio (DoS): a ' +
      'TRANSITIVE dep of kokoro-js (@huggingface/transformers -> onnxruntime-node, ' +
      'which pins tar ^7). Only the onnxruntime-node install script runs it, on ' +
      "onnxruntime's own HTTPS release download; a decompression bomb needs a " +
      'hostile archive, and tar is not in the browser bundle. The fix is tar 8 ' +
      '(major, outside ^7). Accepted 07.12.2026.',
  ],
  [
    'GHSA-f88m-g3jw-g9cj',
    'sharp/libvips (CVE-2026-33327/33328/35590/35591): a TRANSITIVE Node dep of ' +
      'kokoro-js (@huggingface/transformers). sharp is NOT in the browser bundle ' +
      '(the client TTS runs on onnxruntime/WASM) and is not run at build time, so ' +
      'it is not exploitable in the shipped game. No upstream fix as of 22.07.2026.',
  ],
  [
    'GHSA-82fw-gwwq-j7x9',
    'vitest/@vitest/mocker (path traversal / arbitrary file read via the mocker ' +
      'redirect): a DEV dependency that never enters the shipped bundle, and the ' +
      'attack needs vitest BROWSER MODE, whose mocker serves the redirect over ' +
      'HTTP. vitest.config.ts runs environment "jsdom" with no browser block, and ' +
      'no file in src/, tests/ or scripts/ imports @vitest/mocker or uses a ' +
      'redirect mock; the real browser checks run in Playwright instead. The only ' +
      'fix offered on 08.09.2026 is vitest 4.1.11, a SEMVER-MAJOR jump under 14949 ' +
      'unit tests — that upgrade is its own work-order point, not a midnight bump ' +
      'that would leave the repository unpushable either way.',
  ],
  [
    'GHSA-qxg6-89mg-rqv8',
    'vitest/@vitest/mocker (code injection via unauthenticated manual mock ' +
      'registration on the dev-server WebSocket): the same interceptorPlugin ' +
      'handler as GHSA-82fw-gwwq-j7x9, reached only by vitest BROWSER MODE or a ' +
      'direct mockerPlugin()/interceptorPlugin() call. vitest.config.ts runs jsdom ' +
      'with no browser block, and no file in src/, tests/ or scripts/ imports ' +
      '@vitest/mocker; a DEV dependency that never enters the shipped bundle. The ' +
      'fix (4.1.12/5.0.3, seen 21.10.2026) needs the semver-major vitest jump owned ' +
      'by point 1079.',
  ],
  [
    'GHSA-5gmw-xhrv-c9v3',
    'tinypool (prototype-pollution gadget to RCE in worker options): a DEV ' +
      'dependency of vitest 3.2.7 that never enters the shipped bundle; the gadget ' +
      'needs an already-polluted Object.prototype inside our own test process, ' +
      'which runs only repository code. The only fix offered on 06.10.2026 is ' +
      'vitest 4.1.11 (tinypool 2.x), the semver-major jump owned by point 1079.',
  ],
  [
    'GHSA-85c8-ppgw-ccpr',
    'tinypool (prototype-pollution gadget to RCE in run() options): same DEV-only ' +
      'path and the same deferred fix as GHSA-5gmw-xhrv-c9v3 — vitest 4.1.11, ' +
      'point 1079.',
  ],
  [
    'GHSA-fc5q-39xc-vjpf',
    'picomatch (ReDoS through single-branch repeated extglobs): a DEV/build ' +
      'dependency of vite, vitest, fdir and tinyglobby that never enters the ' +
      'shipped bundle; it only matches globs from our own config and scripts, ' +
      'never player or network input. Seen 17.11.2026 with NO patched release ' +
      '(advisory range <=4.0.7, latest published 4.0.7); npm offers only the ' +
      'semver-major vitest jump owned by point 1079. Drop this entry once a ' +
      'fixed picomatch is published.',
  ],
  [
    'GHSA-hp3w-g68c-fv3c',
    'sprintf-js (DoS via unbounded precision specifiers): a TRANSITIVE Node dep of ' +
      'kokoro-js (onnxruntime-node > global-agent > roarr), like sharp above NOT in ' +
      'the browser bundle, and its format strings are fixed logging templates, not ' +
      'player input. No upstream fix as of 06.10.2026 (1.1.3 is the latest release).',
  ],
])

let json
try {
  const out = execSync('npm audit --json', { windowsHide: true, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 })
  json = JSON.parse(out)
} catch (e) {
  // npm audit exits non-zero when vulnerabilities exist; the JSON is still stdout.
  try {
    json = JSON.parse(e.stdout)
  } catch {
    // The audit could not RUN — an unreachable registry, an offline machine —
    // which says nothing about the dependency tree. Exit code 3 marks that
    // apart from a real finding (1) so a caller can fail SOFT on it: CI, which
    // has a network, still treats any non-zero as failure, while the pre-push
    // gate declines to make the repository unpushable over a transient.
    console.error('audit-check: could not run/parse `npm audit --json` — the audit did not run (environment)')
    process.exit(3)
  }
}

const advisories = new Map() // GHSA id -> { name, severity, url }
for (const v of Object.values(json.vulnerabilities ?? {})) {
  for (const via of v.via ?? []) {
    if (via && typeof via === 'object' && via.url) {
      const id = (via.url.match(/GHSA-[\w-]+/) ?? [via.url])[0]
      advisories.set(id, { name: via.name, severity: via.severity, url: via.url })
    }
  }
}

const accepted = [...advisories.keys()].filter((id) => ALLOW.has(id))
const unexpected = [...advisories.entries()].filter(([id]) => !ALLOW.has(id))

for (const id of accepted) console.log(`audit-check: ACCEPTED (recorded) ${id} — ${ALLOW.get(id)}`)

if (unexpected.length > 0) {
  console.error(`\naudit-check: ${unexpected.length} unaccepted advisory(ies) — FAIL:`)
  for (const [id, a] of unexpected) console.error(`  ${id} — ${a.severity} in ${a.name} (${a.url})`)
  console.error('\nFix them (npm audit fix / upgrade), or — only if truly unfixable or its fix is deferred to its own work-order point — add the ID to ALLOW in scripts/audit-check.mjs with a written justification.')
  process.exit(1)
}

console.log(`audit-check: OK — no unaccepted vulnerabilities (${accepted.length} known-accepted, recorded).`)
process.exit(0)
