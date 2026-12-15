/**
 * Which vendor mark a model row shows in the model picker. A CLI such as OpenCode lists
 * models from many vendors under one provider, so the mark is read from the model itself
 * and the provider's own mark is only the fallback.
 * @module dsh-anycli/client/model-marks
 */

import { makerMarkOf } from './provider-marks.ts'
import type { ProviderMarkId } from './provider-marks.ts'

/** The fields of a row this reads; the id and the display name are matched together. */
export interface ModelIdentity {
  readonly provider: string
  readonly model: string
  readonly name: string
}

// Short family names (K3, o4, Hy4, Ling, KAT, Llama) only count at the start of a word, so
// `pro3`, `polk2`, `spring-2` or `ollama` stay unclaimed. The first match wins, so a maker
// that builds on others' models comes before them: DeepSeek's R1 Distill Qwen stays
// DeepSeek's, and NVIDIA's Nemotron and Minitron on Llama, Qwen or Mistral stay NVIDIA's.
// These are the makers whose models a CLI may aggregate, not the CLI itself.
const FAMILIES: readonly (readonly [ProviderMarkId, RegExp])[] = [
  ['deepseek', /deepseek/i],
  ['nvidia', /nemotron|nvidia/i],
  ['hunyuan', /(?:^|[\s/_.-])hy\d|hunyuan|混元/i],
  ['zhipu', /glm[-_]?\d|zhipu|chatglm|智谱/i],
  ['minimax', /minimax/i],
  ['stepfun', /stepfun|阶跃|(?:^|[\s/_.-])step[-_ ]?\d/i],
  ['xiaomi', /mimo|xiaomi|小米/i],
  ['qwen', /qwen|qwq|qvq|tongyi|通义|千问/i],
  ['doubao', /doubao|豆包|bytedance|(?:^|[\s/_.-])seed[-_ ]?(?:oss|code|\d)/i],
  ['wenxin', /(?:^|[\s/_.-])ernie|wenxin|文心|baidu/i],
  ['longcat', /longcat|meituan|美团/i],
  ['ling', /inclusionai|bailing|百灵|(?:^|[\s/_.-])(?:ling|ring)[-_ ](?:\d|flash|mini|lite|plus|pro|coder)/i],
  ['kwaikat', /kwaipilot|kwaicoder|kuaishou|快手|(?:^|[\s/_.-])kat[-_ ](?:coder|dev|v?\d)/i],
  ['kimi', /kimi|moonshot|(?:^|[\s/_.-])k\d/i],
  ['claude', /claude|(?:^|[\s/_.-])(?:opus|sonnet|haiku)(?:$|[\s/_.-]|\d)/i],
  ['codex', /gpt|codex|openai|(?:^|[\s/_.-])o\d(?:$|[\s/_.-])/i],
  ['grok', /grok/i],
  ['mistral', /mistral|mixtral|(?:code|dev|magi|math|mini|pix|vox)stral/i],
  ['meta', /(?:^|[\s/_.-])(?:code)?llama/i],
  ['gemma', /gemma/i],
]

/** Marks that name a model's maker. A CLI's own brand is not one of them. */
const VENDOR_MARKS: ReadonlySet<ProviderMarkId> = new Set(FAMILIES.map(([mark]) => mark))

/**
 * Pick a model row's mark.
 * @param row - the row's provider, model id and display name.
 * @returns the maker the model is recognised as, else the provider's mark when the provider
 * *is* that maker, else a neutral mark as a placeholder for a CLI's unidentifiable model,
 * else undefined. An aggregator CLI's logo never stands in for the model's maker: CodeBuddy
 * lists Hunyuan, Zhipu and MiniMax side by side, and an anonymous model has no logo to claim.
 */
export function modelMarkOf({ provider, model, name }: ModelIdentity): ProviderMarkId | undefined {
  const text = `${model} ${name}`
  const family = FAMILIES.find(([, pattern]) => pattern.test(text))
  if (family !== undefined) return family[0]
  const own = makerMarkOf(provider)
  if (own === undefined) return undefined
  return VENDOR_MARKS.has(own) ? own : 'unknown'
}
