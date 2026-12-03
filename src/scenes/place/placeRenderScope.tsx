import { context, useStore, useThree, type RenderCallback, type RootStore } from '@react-three/fiber'
import { createContext, useContext, useLayoutEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react'
import type { Group } from 'three/webgpu'

const RenderGroup = createContext<RefObject<Group | null> | null>(null)

export function usePlaceRenderGroup() {
  return useContext(RenderGroup)
}

/**
 * Keep the settlement objects on their original R3F root. The renderer sees
 * the same scene, camera, lights and meshes whenever the group is attached.
 * Descendant frame callbacks, including callbacks in bone portals, quiesce
 * while travel owns the canvas.
 */
export function PlaceRenderScope({ active, children }: { active: boolean; children: ReactNode }) {
  const root = useStore()
  const scene = useThree((s) => s.scene)
  const group = useRef<Group>(null)
  const drawing = useRef(false)
  const scopedRoot = useMemo(() => {
    const subscribe: ReturnType<RootStore['getState']>['internal']['subscribe'] = (ref, priority, store) => {
      const current: RenderCallback = (state, delta, frame) => {
        if (drawing.current) ref.current(state, delta, frame)
      }
      return root.getState().internal.subscribe({ current }, priority, store)
    }
    const scope = ((...args: unknown[]) => (root as unknown as (...args: unknown[]) => unknown)(...args)) as RootStore
    const withScope = (state: ReturnType<RootStore['getState']>) => ({
      ...state,
      internal: { ...state.internal, subscribe },
    })
    return Object.assign(scope, root, {
      getState: () => withScope(root.getState()),
      subscribe: (listener: Parameters<RootStore['subscribe']>[0]) =>
        root.subscribe((state, previous) => listener(withScope(state), withScope(previous))),
    })
  }, [root])

  useLayoutEffect(() => {
    const objects = group.current
    if (!active || !objects) return
    scene.add(objects)
    drawing.current = true
    return () => {
      drawing.current = false
      scene.remove(objects)
    }
  }, [active, scene])

  // R3F owns the group's children. Membership in the drawn scene belongs to
  // the layout effect, so initial insertion and later re-entry work alike.
  return (
    <group ref={group} attach={() => undefined}>
      <context.Provider value={scopedRoot}>
        <RenderGroup.Provider value={group}>{children}</RenderGroup.Provider>
      </context.Provider>
    </group>
  )
}
