/* API connection presets, their transport defaults and locally bundled provider marks. */
import { connectionPresetIds, MAGPIE_DEFAULT_URL, type ConnectionInput, type ConnectionPresetId, type Provider } from '@boai/shared/domain'
import aiHubMixIcon from '@lobehub/icons-static-svg/icons/aihubmix.svg'
import anthropicIcon from '@lobehub/icons-static-svg/icons/anthropic.svg'
import azureIcon from '@lobehub/icons-static-svg/icons/azure.svg'
import deepseekIcon from '@lobehub/icons-static-svg/icons/deepseek.svg'
import geminiIcon from '@lobehub/icons-static-svg/icons/gemini.svg'
import kimiIcon from '@lobehub/icons-static-svg/icons/kimi.svg'
import moonshotIcon from '@lobehub/icons-static-svg/icons/moonshot.svg'
import openaiIcon from '@lobehub/icons-static-svg/icons/openai.svg'
import opencodeIcon from '@lobehub/icons-static-svg/icons/opencode.svg'
import openrouterIcon from '@lobehub/icons-static-svg/icons/openrouter.svg'
import zaiIcon from '@lobehub/icons-static-svg/icons/zai.svg'
import magpieIcon from '@/assets/magpie-small.svg'

interface ProviderPreset {
  label: string
  icon: string
  baseUrl: string
  provider: Provider
  api?: ConnectionInput['api']
  gateway?: ConnectionInput['gateway']
  placeholder?: string
}

export const presets: Record<ConnectionPresetId, ProviderPreset> = {
  deepseek: { label: 'DeepSeek', icon: deepseekIcon, baseUrl: 'https://api.deepseek.com/v1', provider: 'openai-compatible' },
  magpie: { label: 'Magpie', icon: magpieIcon, baseUrl: MAGPIE_DEFAULT_URL, provider: 'openai-compatible', gateway: { kind: 'magpie', protocol: 'chat', auth: 'local' } },
  openai: { label: 'OpenAI', icon: openaiIcon, baseUrl: 'https://api.openai.com/v1', provider: 'openai' },
  anthropic: { label: 'Anthropic', icon: anthropicIcon, baseUrl: 'https://api.anthropic.com/v1', provider: 'anthropic' },
  gemini: { label: 'Google Gemini', icon: geminiIcon, baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', provider: 'openai-compatible' },
  aihubmix: { label: 'AiHubMix', icon: aiHubMixIcon, baseUrl: 'https://aihubmix.com/v1', provider: 'openai-compatible' },
  moonshot: { label: 'Moonshot', icon: moonshotIcon, baseUrl: 'https://api.moonshot.cn/v1', provider: 'openai-compatible' },
  'zai-coding': { label: 'Z.AI Coding Plan', icon: zaiIcon, baseUrl: 'https://api.z.ai/api/coding/paas/v4', provider: 'openai-compatible' },
  'kimi-coding': { label: 'Kimi Coding Plan', icon: kimiIcon, baseUrl: 'https://api.kimi.com/coding/v1', provider: 'openai-compatible' },
  'opencode-go': { label: 'OpenCode Go', icon: opencodeIcon, baseUrl: 'https://opencode.ai/zen/go/v1', provider: 'openai-compatible' },
  openrouter: { label: 'OpenRouter', icon: openrouterIcon, baseUrl: 'https://openrouter.ai/api/v1', provider: 'openai-compatible' },
  'azure-openai': { label: 'Azure OpenAI', icon: azureIcon, baseUrl: '', placeholder: 'https://<resource>.openai.azure.com/openai/v1', provider: 'openai-compatible', api: 'responses' },
  'openai-compatible': { label: 'OpenAI 兼容接口', icon: openaiIcon, baseUrl: '', provider: 'openai-compatible' },
}

export const providers = {
  openai: { ...presets.openai, description: '使用 OpenAI API Key 连接官方模型。' },
  anthropic: { ...presets.anthropic, description: '使用 Anthropic API Key 连接 Claude。' },
  'openai-compatible': { ...presets['openai-compatible'], description: '连接第三方模型服务或本地部署的模型。' },
}

type PresetSource = Pick<ConnectionInput, 'provider' | 'providerPreset' | 'gateway' | 'baseUrl'>
export function connectionPresetId(connection: PresetSource): ConnectionPresetId {
  if (connection.gateway) return 'magpie'
  if (connection.providerPreset) return connection.providerPreset
  if (connection.provider !== 'openai-compatible') return connection.provider
  const url = connection.baseUrl.trim().replace(/\/+$/, '')
  if (url === 'https://api.deepseek.com') return 'deepseek'
  return connectionPresetIds.find(id => id !== 'magpie' && url && presets[id].baseUrl === url) ?? 'openai-compatible'
}

export function connectionPreset(connection: PresetSource) {
  return presets[connectionPresetId(connection)]
}

export function ProviderMark({ preset }: { preset: ProviderPreset }) {
  return <span aria-hidden="true" className="connection-brand-icon" style={{ maskImage: `url("${preset.icon}")` }} />
}

export function ProviderIcon({ preset }: { preset: ProviderPreset }) {
  return <span className="connection-provider-icon" aria-hidden="true"><ProviderMark preset={preset} /></span>
}
