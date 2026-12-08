import type { SubprocessHandle, SubprocessSpawnSpec } from '@deepseek-ai/dsh-subprocess'

/** How a fake command ends: by itself with this output, or only when its signal aborts. */
export interface FakeRun {
  readonly exitCode?: number | null
  readonly stdout?: string
  readonly stderr?: string
  /** Rejects `done`, as the subprocess service does for a program that cannot start. */
  readonly startError?: Error
  /** Runs until aborted, like a download that never finishes. */
  readonly hang?: boolean
}

function reader(text: string) {
  return { readFrom: (from: number) => ({ text: text.slice(from), nextOffset: text.length, lossy: false }) }
}

function doneOf(
  spec: SubprocessSpawnSpec,
  run: FakeRun,
): Promise<{ exitCode: number | null; signal: NodeJS.Signals | null }> {
  if (run.startError !== undefined) return Promise.reject(run.startError)
  if (run.hang !== true) return Promise.resolve({ exitCode: run.exitCode ?? 0, signal: null })
  return new Promise((resolve) => {
    spec.signal?.addEventListener('abort', () => {
      resolve({ exitCode: null, signal: 'SIGTERM' })
    })
  })
}

/**
 * A spawn that records each request and answers from a script.
 * @param answer - picks how a spawned command ends.
 * @returns the spawn and the requests it saw.
 */
export function fakeSpawn(answer: (spec: SubprocessSpawnSpec) => FakeRun): {
  readonly spawn: (spec: SubprocessSpawnSpec) => SubprocessHandle
  readonly specs: readonly SubprocessSpawnSpec[]
} {
  const specs: SubprocessSpawnSpec[] = []
  const spawn = (spec: SubprocessSpawnSpec): SubprocessHandle => {
    specs.push(spec)
    const run = answer(spec)
    return {
      stdin: undefined,
      stdout: undefined,
      stderr: undefined,
      control: undefined,
      collected: { stdout: reader(run.stdout ?? ''), stderr: reader(run.stderr ?? '') },
      done: doneOf(spec, run),
      terminate: () => undefined,
      waitForExit: () => Promise.resolve(true),
    }
  }
  return { spawn, specs }
}
