import { execFileSync } from 'node:child_process'
import { env, execPath } from 'node:process'
import { fileURLToPath } from 'node:url'

// Prepare the small SQL fixture once, before the browser and workers start.
export default function prepareCatalog() {
  env.CC_TEST_CATALOG = execFileSync(
    execPath,
    [
      '--wasm-num-compilation-tasks=1',
      '--liftoff-only',
      fileURLToPath(new URL('./prepare-catalog.mjs', import.meta.url)),
    ],
    { encoding: 'utf8' },
  )
}

export function catalogData() {
  return JSON.parse(env.CC_TEST_CATALOG)
}
