import { describe, expect, it } from 'vitest'
import { modelMarkOf } from '../../src/client/model-marks.ts'

describe('modelMarkOf', () => {
  it.each([
    // [provider, model id, display name, expected mark]
    ['cli-opencode', 'opencode/deepseek-v4.1-flash', 'DeepSeek-V4.1-Flash（默认）', 'deepseek'],
    ['cli-opencode', 'default', 'DeepSeek-V4.1-Flash（默认）', 'deepseek'],
    ['cli-opencode', 'opencode/k3', 'K3', 'kimi'],
    ['cli-opencode', 'opencode/k3-256k', 'K3-256k', 'kimi'],
    ['cli-opencode', 'x/k2.8-preview', 'K2.8 Preview', 'kimi'],
    ['cli-opencode', 'moonshotai/kimi-k2-turbo', 'Kimi K2 Turbo', 'kimi'],
    ['cli-opencode', 'anthropic/claude-opus-5-5', 'Claude Opus 5.5', 'claude'],
    ['cli-claude', 'opus', 'Opus', 'claude'],
    ['cli-claude', 'haiku', 'Haiku 5.5', 'claude'],
    ['cli-opencode', 'openai/gpt-5.5', 'GPT-5.5', 'codex'],
    ['cli-opencode', 'openai/o4-mini', 'o4-mini', 'codex'],
    ['cli-codex', 'gpt-5-codex', 'gpt-5-codex', 'codex'],
    // What Grok Build 1.0.106 reports before sign-in, from its initialize response.
    ['cli-grok', 'grok-4.6', 'Grok 4.6', 'grok'],
    ['cli-grok', 'grok-4.5', 'Grok 4.5', 'grok'],
    ['cli-opencode', 'xai/grok-code-fast-1', 'Grok Code Fast 1', 'grok'],
    // Every model CodeBuddy currently reports, read from ~/.dsh/anycli/models.json.
    ['cli-codebuddy', 'hy4free', 'Hy4', 'hunyuan'],
    ['cli-codebuddy', 'hy4std', 'Hy4', 'hunyuan'],
    ['cli-codebuddy', 'hy3', 'Hy3', 'hunyuan'],
    ['cli-codebuddy', 'hy3-x', 'Hy3', 'hunyuan'],
    ['cli-codebuddy', 'deepseek-v4.1-flash', 'DeepSeek-V4.1-Flash', 'deepseek'],
    ['cli-codebuddy', 'glm-5.3', 'GLM-5.3', 'zhipu'],
    ['cli-codebuddy', 'glm-5.3-flash', 'GLM-5.3-Flash', 'zhipu'],
    ['cli-codebuddy', 'glm-5.2', 'GLM-5.2', 'zhipu'],
    ['cli-codebuddy', 'minimax-m3.1-flash', 'MiniMax-M3.1-Flash', 'minimax'],
    ['cli-codebuddy', 'minimax-m2.7', 'MiniMax-M2.7', 'minimax'],
    ['cli-codebuddy', 'kimi-k3.1-pro', 'Kimi-K3.1-Pro', 'kimi'],
    ['cli-codebuddy', 'kimi-k3-1', 'Kimi-K3', 'kimi'],
    ['cli-codebuddy', 'kimi-k2.8-preview', 'Kimi-K2.8-Preview', 'kimi'],
    ['cli-codebuddy', 'deepseek-v4-pro', 'DeepSeek-V4-Pro', 'deepseek'],
    ['cli-codebuddy', 'step-5-preview', 'Step-5-Preview', 'stepfun'],
    ['cli-codebuddy', 'mimo-v2.6-pro', 'Xiaomi MiMo-V2.6-Pro', 'xiaomi'],
    // The same families when another provider lists them.
    ['openrouter', 'tencent/hy4-preview', 'Hy4 preview', 'hunyuan'],
    ['openrouter', 'zhipu/glm-5.3', 'GLM 5.3', 'zhipu'],
    ['openrouter', 'stepfun/step-4', 'Step-4', 'stepfun'],
    // Chinese makers whose models aggregators such as OpenRouter and OpenCode list.
    ['openrouter', 'qwen/qwen3-coder', 'Qwen3 Coder', 'qwen'],
    ['cli-opencode', 'alibaba/qwq-32b', 'QwQ 32B', 'qwen'],
    ['openrouter', 'x/max-preview', '通义千问 Max', 'qwen'],
    ['cli-opencode', 'volcengine/doubao-seed-code', 'Doubao Seed Code', 'doubao'],
    ['openrouter', 'bytedance-seed/seed-oss-36b-instruct', 'Seed OSS 36B', 'doubao'],
    ['openrouter', 'baidu/ernie-4.5-300b-a47b', 'ERNIE 4.5 300B A47B', 'wenxin'],
    ['openrouter', 'x/x1-turbo', '文心 X1 Turbo', 'wenxin'],
    ['openrouter', 'meituan/longcat-flash-chat', 'LongCat Flash Chat', 'longcat'],
    ['openrouter', 'inclusionai/ling-1t', 'Ling-1T', 'ling'],
    ['openrouter', 'x/ring-flash-2.0', 'Ring Flash 2.0', 'ling'],
    ['openrouter', 'kwaipilot/kat-coder-pro', 'KAT-Coder-Pro V1', 'kwaikat'],
    ['openrouter', 'x/kat-dev-72b-exp', 'KAT Dev 72B', 'kwaikat'],
    ['ollama', 'kat-v1-40b', 'kat-v1-40b', 'kwaikat'],
    ['openrouter', 'x/coder-1', '快手 Coder', 'kwaikat'],
    ['ollama', 'ling-coder-lite', 'ling-coder-lite', 'ling'],
    ['ollama', 'ling-pro', 'ling-pro', 'ling'],
    // And makers from elsewhere.
    ['openrouter', 'mistralai/devstral-medium', 'Devstral Medium', 'mistral'],
    ['cli-opencode', 'mistral/codestral-latest', 'Codestral', 'mistral'],
    ['openrouter', 'x/magistral-medium-2506', 'Magistral Medium', 'mistral'],
    ['cli-opencode', 'open-mixtral-8x22b', 'Mixtral 8x22B', 'mistral'],
    ['ollama', 'mathstral:7b', 'mathstral:7b', 'mistral'],
    ['openrouter', 'meta-llama/llama-4-maverick', 'Llama 4 Maverick', 'meta'],
    ['ollama', 'codellama:13b', 'CodeLlama 13B', 'meta'],
    ['openrouter', 'google/gemma-3-27b-it', 'Gemma 3 27B', 'gemma'],
    ['openrouter', 'nvidia/nemotron-nano-9b-v2', 'Nemotron Nano 9B V2', 'nvidia'],
    // A model one maker builds on another's is the builder's.
    ['openrouter', 'nvidia/llama-3.3-nemotron-super-49b', 'Llama 3.3 Nemotron Super 49B', 'nvidia'],
    ['openrouter', 'nvidia/qwen3-nemotron-32b', 'Qwen3 Nemotron 32B', 'nvidia'],
    ['openrouter', 'nvidia/mistral-nemo-minitron-8b-base', 'Mistral NeMo Minitron 8B', 'nvidia'],
    ['openrouter', 'deepseek/deepseek-r1-distill-qwen-32b', 'R1 Distill Qwen 32B', 'deepseek'],
  ])('reads %s %s (%s) as %s', (provider, model, name, mark) => {
    expect(modelMarkOf({ provider, model, name })).toBe(mark)
  })

  // A placeholder must not claim a maker either, so it is a neutral glyph, not a brand.
  it('falls back to a neutral mark, never an aggregator CLI’s own logo or another brand', () => {
    expect(modelMarkOf({ provider: 'cli-codebuddy', model: 'space-bunny', name: 'Space-Bunny' })).toBe('unknown')
    expect(modelMarkOf({ provider: 'cli-opencode', model: 'big-pickle', name: 'Big Pickle' })).toBe('unknown')
    expect(modelMarkOf({ provider: 'cli-someone-elses', model: 'x1', name: 'X1' })).toBe('unknown')
  })

  it('keeps a provider’s mark when the provider really is the model’s maker', () => {
    expect(modelMarkOf({ provider: 'deepseek-official', model: 'chat', name: 'Chat' })).toBe('deepseek')
    expect(modelMarkOf({ provider: 'cli-claude', model: 'unknown-4', name: 'Unknown 4' })).toBe('claude')
    expect(modelMarkOf({ provider: 'cli-kimi', model: 'unknown-4', name: 'Unknown 4' })).toBe('kimi')
    expect(modelMarkOf({ provider: 'cli-grok', model: 'unknown-4', name: 'Unknown 4' })).toBe('grok')
  })

  it('claims nothing for a provider it knows nothing about', () => {
    expect(modelMarkOf({ provider: 'openrouter', model: 'big-pickle', name: 'Big Pickle' })).toBeUndefined()
  })

  it('does not mistake words that merely contain the vendor hints', () => {
    expect(modelMarkOf({ provider: 'openrouter', model: 'polk2', name: 'Polk2' })).toBeUndefined()
    expect(modelMarkOf({ provider: 'openrouter', model: 'pro3', name: 'Pro3' })).toBeUndefined()
    expect(modelMarkOf({ provider: 'openrouter', model: 'one-step-guide', name: 'One Step Guide' })).toBeUndefined()
    expect(modelMarkOf({ provider: 'openrouter', model: 'ollama-bridge', name: 'Ollama Bridge' })).toBeUndefined()
    expect(modelMarkOf({ provider: 'openrouter', model: 'spring-2', name: 'Spring 2' })).toBeUndefined()
    expect(modelMarkOf({ provider: 'openrouter', model: 'bernie-1', name: 'Bernie 1' })).toBeUndefined()
    expect(modelMarkOf({ provider: 'openrouter', model: 'katana-2', name: 'Katana 2' })).toBeUndefined()
    expect(modelMarkOf({ provider: 'openrouter', model: 'seedling-1', name: 'Seedling 1' })).toBeUndefined()
  })
})
