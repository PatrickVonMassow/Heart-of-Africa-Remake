import { expect, it, vi } from 'vitest'
import { captureBenchmarkUploads } from './benchmarkUploads'

const dressing = { parent: { name: 'patch-0', parent: { name: 'travel-dressing' } } }
const unrelated = { name: 'water' }

it('counts WebGL data and partial writes in the owning geometry, excluding allocations and out-of-frame calls', () => {
  const floats = new Float32Array(10)
  const gl = { bufferData: vi.fn(), bufferSubData: vi.fn() }
  const geometries = {
    updateAttributes: (_renderObject: { object: object }) => {
      gl.bufferData(1, floats, 2)
      gl.bufferData(1, 200, 2)
      gl.bufferSubData(1, 12, floats, 3, 2)
      gl.bufferSubData(1, 0, floats, 7, 0)
    },
  }
  const capture = captureBenchmarkUploads({ _geometries: geometries, backend: { gl } })!
  geometries.updateAttributes({ object: dressing })
  capture.beginFrame()
  geometries.updateAttributes({ object: unrelated })
  gl.bufferData(1, floats, 2)
  geometries.updateAttributes({ object: dressing })
  expect(capture.endFrame()).toEqual({ terrain: 0, dressing: 40 + 8 + 12 })
  capture.beginFrame()
  expect(capture.endFrame()).toEqual({ terrain: 0, dressing: 0 })
  capture.restore()
  expect(gl.bufferData).toHaveBeenCalledTimes(7)
  expect(gl.bufferSubData).toHaveBeenCalledTimes(6)
})

it('restores inherited methods exactly and uses the original receiver', () => {
  class Geometry {
    updateAttributes(_renderObject: { object: object }) {
      expect(this).toBe(geometries)
      gl.bufferData(1, new Uint16Array(7), 2)
    }
  }
  class Context {
    bufferData(_target: number, _source: Uint16Array, _usage: number) {
      expect(this).toBe(gl)
    }
    bufferSubData() {}
  }
  const gl = new Context()
  const geometries = new Geometry()
  const capture = captureBenchmarkUploads({ _geometries: geometries, backend: { gl } })!
  capture.beginFrame()
  geometries.updateAttributes({ object: dressing })
  expect(capture.endFrame()).toEqual({ terrain: 0, dressing: 14 })
  capture.restore()
  expect(Object.hasOwn(geometries, 'updateAttributes')).toBe(false)
  expect(Object.hasOwn(gl, 'bufferData')).toBe(false)
})

it('rolls back earlier hooks if a backend cannot be instrumented', () => {
  const updateAttributes = vi.fn()
  const bufferData = vi.fn()
  const geometries = { updateAttributes }
  const gl = { bufferData }
  expect(captureBenchmarkUploads({ _geometries: geometries, backend: { gl } })).toBeNull()
  expect(geometries.updateAttributes).toBe(updateAttributes)
  expect(gl.bufferData).toBe(bufferData)
})
