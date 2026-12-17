interface ScopedDevice {
  pushErrorScope(filter: GPUErrorFilter): void
  popErrorScope(): Promise<GPUError | null>
  createRenderPipeline?: GPUDevice['createRenderPipeline']
  createRenderPipelineAsync?: GPUDevice['createRenderPipelineAsync']
  createComputePipeline?: GPUDevice['createComputePipeline']
  createComputePipelineAsync?: GPUDevice['createComputePipelineAsync']
  createShaderModule?: GPUDevice['createShaderModule']
}

/** Scope each synchronous WebGPU call. Three may itself hold scopes across
 * asynchronous pipeline compiles, so a probe-wide push/pop could pop its scope. */
export function captureDiagnosisGpuErrors(device: ScopedDevice | undefined) {
  const pending = new Set<Promise<void>>()
  const restores: Array<() => void> = []
  const errors: string[] = []
  const record = (message: string) => {
    if (errors.length < 8 && !errors.includes(message)) errors.push(message)
  }
  const track = (promise: PromiseLike<unknown>, onValue: (value: unknown) => void) => {
    const handled = Promise.resolve(promise).then(onValue, (error) => record(String(error)))
    pending.add(handled)
    void handled.then(() => pending.delete(handled))
  }
  if (device && typeof device.pushErrorScope === 'function' && typeof device.popErrorScope === 'function') {
    const methods = ['createRenderPipeline', 'createRenderPipelineAsync', 'createComputePipeline',
      'createComputePipelineAsync', 'createShaderModule'] as const
    const owner = device as unknown as Record<string, unknown>
    for (const name of methods) {
      const original = owner[name]
      if (typeof original !== 'function') continue
      const own = Object.hasOwn(owner, name)
      owner[name] = function (this: ScopedDevice, ...args: unknown[]) {
        const scope = typeof this.pushErrorScope === 'function' && typeof this.popErrorScope === 'function'
        if (scope) this.pushErrorScope('validation')
        try {
          const result = original.apply(this, args)
          if (result && typeof result.then === 'function') track(result, () => {})
          return result
        } finally {
          if (scope) track(this.popErrorScope(), (error) => {
            if (error) record((error as GPUError).message)
          })
        }
      }
      restores.push(() => {
        if (own) owner[name] = original
        else delete owner[name]
      })
    }
  }
  return {
    failure: () => errors.length ? new Error(errors.join(' | ')) : null,
    async finish() {
      for (const restore of restores.splice(0)) restore()
      await Promise.all([...pending])
      return errors.length ? new Error(errors.join(' | ')) : null
    },
  }
}
