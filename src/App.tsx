import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Canvas, extend, useThree, type ThreeToJSXElements } from '@react-three/fiber'
import * as THREE from 'three/webgpu'
import { useUi, effectiveDprCap } from './state/ui'
import { useGame } from './state/store'
import { useLocale } from './i18n'
import { speechAvailable, warmupSpeech } from './journal/speech'
import { SceneSwitch } from './scenes/SceneSwitch'
import { Effects } from './render/Effects'
import { setRenderContext } from './render/renderContext'
import { describeBackend, startProbeName } from './render/backendInfo'
import { enableAsyncPipelineCompile, type PipelineBackend } from './render/asyncPipelines'
import { enableStagedTextureUpload } from './render/stagedTextureUpload'
import { enableWebgpuPipelineReuse } from './render/webgpuPipelineReuse'
import { hasWebgpuAdapter, renderSupportNow } from './render/renderSupport'
import { armGpuHealth, resetGpuHealth } from './render/gpuHealth'
import { keepProjectedLabelsClear } from './render/hudLabelPlacement'
import { DIAGNOSIS_RESTART, diagnosisAtStartup } from './systems/diagnosisCheckpoint'
import { Hud } from './ui/Hud'
import { AmbienceController } from './ui/AmbienceController'

declare module '@react-three/fiber' {
  interface ThreeElements extends ThreeToJSXElements<typeof THREE> {}
}

// Register the WebGPU build's classes for JSX elements (R3F v9 pattern).
extend(THREE as unknown as Parameters<typeof extend>[0])

/**
 * Publishes the live render handles (renderer, scene, camera, frame clock) to
 * the module registry, so non-React code can reach them — the in-game
 * benchmark (design.md §21.1, F8) reads the renderer's counters and the scene
 * graph and pins the frame clock to a fixed timestep.
 */
function RenderContextBridge({ restartDrawing }: { restartDrawing: () => void }) {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  const clock = useThree((s) => s.clock)
  useEffect(() => {
    setRenderContext({ gl: gl as unknown as THREE.WebGPURenderer, scene, camera, clock, restartDrawing })
    // First start on a weak GPU opens at LOW (point 1562); no-op after any choice.
    const ui = useUi.getState()
    if (ui.detailLevelSource === 'default') {
      const info = describeBackend(gl)
      const dpr = window.devicePixelRatio || 1
      ui.pickStartDetailLevel(info.adapter, dpr, startProbeName(info, dpr))
    }
    return () => setRenderContext(null)
  }, [gl, scene, camera, clock, restartDrawing])
  return null
}

export default function App() {
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const stack = root.current?.querySelector<HTMLElement>('.hud-notice-stack')
    if (stack) return keepProjectedLabelsClear(stack)
  }, [])

  // The touch layer (point 84) tightens the HUD and honours the safe-area insets.
  const touchActive = useUi((s) => s.touchActive)
  // Graphics level (design.md §21, F9 / point 276 part B): the low preset caps
  // the device pixel ratio below 1.0 — the biggest fill-rate lever on the
  // user's real hardware (point 277; the LOW frame is pixel-bound, point 310).
  // null keeps R3F's native dpr (medium/high). R3F re-applies the ratio when
  // this prop changes.
  const dprCap = useUi(effectiveDprCap)
  // Can the renderer start on any backend (CLAUDE.md §3)? WebGL 2 answers at
  // once; without it only a WebGPU adapter can still carry the game. A device
  // with neither gets the compatibility notice instead of a crashed start.
  const [renderable, setRenderable] = useState<boolean | null>(() => renderSupportNow())
  useEffect(() => {
    if (renderable !== null) return
    let live = true
    void hasWebgpuAdapter().then((ok) => {
      if (!live) return
      setRenderable(ok)
      if (!ok) useUi.getState().setRendererUnavailable(true)
    })
    return () => {
      live = false
    }
  }, [renderable])
  const [canvasGeneration, setCanvasGeneration] = useState(0)
  const liveGeneration = useRef(0)
  const restartDrawing = useCallback(() => setCanvasGeneration(++liveGeneration.current), [])
  useEffect(() => {
    const restart = () => {
      setRenderContext(null)
      resetGpuHealth()
      useUi.getState().setDeviceLost(false)
      setRenderable(true)
      restartDrawing()
    }
    window.addEventListener(DIAGNOSIS_RESTART, restart)
    return () => window.removeEventListener(DIAGNOSIS_RESTART, restart)
  }, [restartDrawing])
  // Pre-warm the read-aloud model shortly after mount (point 117) so the first
  // narration only synthesizes rather than cold-loading the model, and so the
  // WebGPU cold-load's one-time ~15 s GPU stall (user-accepted, reversing point
  // 100) happens up front at game start rather than at the first narration.
  // Deferred a moment so the scene is visible first, and only when the current
  // language actually has a voice (English).
  // `__ttsDeferWarmup` (dev only) holds the pre-warm back so the headless
  // cold-load liveness probe provably SPANS the model load instead of measuring
  // a window the warm-up already finished behind its back (point 304); the
  // first narration then does the cold load itself.
  useEffect(() => {
    if (!speechAvailable(useLocale.getState().lang)) return
    if (import.meta.env.DEV && (window as unknown as Record<string, unknown>).__ttsDeferWarmup) return
    const t = setTimeout(() => warmupSpeech(), 1200)
    return () => clearTimeout(t)
  }, [])
  return (
    <div ref={root} className={touchActive ? 'game-root touch-active' : 'game-root'}>
      {renderable && (
        <Canvas
          key={canvasGeneration}
          camera={{ fov: 50, near: 0.1, far: 2000, position: [0, 40, 20] }}
          dpr={dprCap ?? undefined}
          shadows
          gl={async (props) => {
            // WebGPU primary; the renderer falls back to WebGL 2 automatically
            // when WebGPU is unavailable (CLAUDE.md §3).
            const saved = (await diagnosisAtStartup())?.checkpoint
            const resuming = saved?.status === 'running'
            const expected = resuming ? saved.metrics.env.backend : null
            const renderer = new THREE.WebGPURenderer({
              ...(props as ConstructorParameters<typeof THREE.WebGPURenderer>[0]),
              antialias: true,
              forceWebGL: expected === 'webgl2',
            })
            // A lost device asserts, raises the player notice and marks the
            // benchmark and state dump (render/gpuHealth.ts) — before init, so
            // a loss during startup is caught too.
            armGpuHealth(renderer)
            if (expected === 'webgpu') {
              // Three exposes its fallback through this renderer option internally.
              // HUD recovery owns retries while this canvas has no device.
              Object.assign(renderer, { _getFallback: null })
              try {
                await renderer.init()
              } catch {
                // A canvas replaced while its device was pending must not hide its successor.
                if (liveGeneration.current === canvasGeneration) setRenderable(false)
                return new Promise<THREE.WebGPURenderer>(() => {})
              }
            } else await renderer.init()
            if (liveGeneration.current !== canvasGeneration) {
              // Replaced while its device was pending: its successor owns the picture.
              renderer.dispose()
              return new Promise<THREE.WebGPURenderer>(() => {})
            }
            // Surface the automatic WebGL 2 fallback to the player (CLAUDE.md §3).
            const backend = (renderer as unknown as { backend?: { isWebGPUBackend?: boolean } }).backend
            useUi.getState().setWebglFallback(backend?.isWebGPUBackend !== true)
            enableStagedTextureUpload(backend)
            enableWebgpuPipelineReuse(backend, () => useGame.getState().mode === 'place')
            // Shader pipelines compile OFF the critical path (point 337). Without
            // this the startup frame waits out ~62 program links and the picture
            // stands still for a quarter of a minute; see render/asyncPipelines.ts
            // for the measurement and the mechanism. Armed before the first frame
            // — the very frame that used to pay for the whole set.
            // `__asyncPipelinesOff` (dev only) restores the old blocking path, so
            // the startup suite can prove its budget gate still bites.
            const pipelines =
              import.meta.env.DEV && (window as unknown as Record<string, unknown>).__asyncPipelinesOff
                ? null
                : enableAsyncPipelineCompile(backend as unknown as PipelineBackend | undefined)
            // Dev hook for the headless verification (CLAUDE.md §7.2): the
            // pipeline-rebuild leak gate reads renderer.info.memory, the startup
            // suite reads how much of the program set is still compiling.
            if (import.meta.env.DEV) {
              ;(window as unknown as Record<string, unknown>).__renderer = renderer
              ;(window as unknown as Record<string, unknown>).__shaderPipelines = () => pipelines?.state() ?? null
              ;(window as unknown as Record<string, unknown>).__shaderPipelineDiagnostics = () => pipelines?.diagnostics() ?? null
              // GPU-resource leak invariant (point 295): armed here, before the
              // first frame, so every scene switch, detail-level change and
              // effect toggle of the session is watched. Imported dynamically so
              // the watch never enters the shipped bundle.
              void import('./render/renderLeak').then((m) => m.armRenderLeakWatch())
              // Long-frame attribution (docs/perf-1523-findings.md): node-program
              // builds are booked as 'shader-programs' frame work.
              void import('./render/programBuildWatch').then((m) => m.watchProgramBuilds(renderer))
              // render-submit split (docs/perf-1543-driving-hitches.md).
              void import('./render/renderSplitWatch').then((m) => m.watchRenderSplit(renderer))
            }
            // Filmic look: soft shadows + ACES tone mapping.
            renderer.shadowMap.enabled = true
            renderer.shadowMap.type = THREE.PCFSoftShadowMap
            renderer.toneMapping = THREE.ACESFilmicToneMapping
            renderer.toneMappingExposure = 1.05
            return renderer
          }}
        >
          <RenderContextBridge restartDrawing={restartDrawing} />
          <Suspense fallback={null}>
            <SceneSwitch />
            <Effects />
          </Suspense>
        </Canvas>
      )}
      <Hud />
      <AmbienceController />
    </div>
  )
}
