/**
 * Where the auto-review requests of a CLI session go: a stateless, non-CLI model route the user
 * configured, never one picked for them and never the CLI itself.
 * @module dsh-anycli/review-route
 */

import { LlmError } from '@deepseek-ai/dsh-llm'
import type { GenerateOptions, StreamChunk } from '@deepseek-ai/dsh-llm'
import { isCliRoute } from './constants.ts'

const REVIEW_ROUTE_UNSET =
  '「EXP 自动审查」需要一个独立的审查模型，插件不会替你挑选：请在插件配置里设置 reviewProvider（以及可选的 reviewModel），或用 /permission 改用其它访问模式。'
const REVIEW_ROUTE_IS_CLI = '「EXP 自动审查」的 reviewProvider 不能是 CLI，请设置为 DeepSeek 等非 CLI 的模型提供方。'
const REVIEW_MODEL_MISSING =
  '「EXP 自动审查」读不到 reviewProvider 的模型列表，无法确定审查模型：请在插件配置里设置 reviewModel，或检查该提供方的配置。'

/** A stateless provider/model pair that can serve auxiliary requests. */
interface ReviewRoute {
  readonly provider: string
  readonly model: string
}

/** What the review route needs from the plugin. */
export interface ReviewRouteDeps {
  /** Read per request, so editing the configuration applies at once. */
  readonly config: () => { readonly reviewProvider: string; readonly reviewModel: string }
  readonly firstModel: (provider: string) => Promise<string | undefined>
  readonly stream: (options: GenerateOptions) => AsyncIterable<StreamChunk>
}

/**
 * The reviewer's route, only ever the one the user configured. The review carries the
 * conversation, so picking a provider on the user's behalf would send their code, and the
 * bill, somewhere they never chose. A CLI route would hand the review back to this adapter.
 */
async function reviewRoute({ config, firstModel }: ReviewRouteDeps): Promise<ReviewRoute> {
  const { reviewProvider, reviewModel } = config()
  if (reviewProvider === '') throw new LlmError(REVIEW_ROUTE_UNSET, 'UNSUPPORTED_OPTION')
  if (isCliRoute(reviewProvider)) throw new LlmError(REVIEW_ROUTE_IS_CLI, 'UNSUPPORTED_OPTION')
  const model = reviewModel === '' ? await firstModel(reviewProvider) : reviewModel
  if (model === undefined) throw new LlmError(REVIEW_MODEL_MISSING, 'UNSUPPORTED_OPTION')
  return { provider: reviewProvider, model }
}

/**
 * Reviewer calls arrive stamped with the main agent's CLI route. Re-route them
 * to a stateless provider, keeping the frozen request intact, so the review
 * policy and history never become a `session/prompt` in the user's CLI turn. The
 * reasoning level stays behind: it was chosen for the CLI's model, and the harness
 * refuses a level the reviewer's model does not offer.
 * @param deps - the configuration, the provider lookup and the harness's stream.
 * @param options - the reviewer's request as the harness made it.
 * @yields the review model's stream.
 */
export async function* auxiliaryStream(deps: ReviewRouteDeps, options: GenerateOptions): AsyncGenerator<StreamChunk> {
  const route = await reviewRoute(deps)
  const { reasoningEffort: _cliEffort, ...request } = options
  yield* deps.stream({ ...request, provider: route.provider, model: route.model })
}
