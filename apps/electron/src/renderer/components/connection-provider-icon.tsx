/* Shared provider labels and brand marks for settings and the conversation model picker. */
import type { Provider } from '@boai/shared/domain'
import openaiIcon from '@lobehub/icons-static-svg/icons/openai.svg'
import anthropicIcon from '@lobehub/icons-static-svg/icons/anthropic.svg'
import magpieIcon from '@/assets/magpie-small.svg'

export const providers = {
  openai: { label: 'OpenAI', description: '使用 OpenAI API Key 连接官方模型。', icon: openaiIcon },
  anthropic: { label: 'Anthropic', description: '使用 Anthropic API Key 连接 Claude。', icon: anthropicIcon },
  'openai-compatible': { label: 'OpenAI 兼容接口', description: '连接第三方模型服务或本地部署的模型。', icon: openaiIcon },
} satisfies Record<Provider, { label: string; description: string; icon: string }>

export function ProviderIcon({ provider, gateway = false }: { provider: Provider; gateway?: boolean }) {
  const icon = gateway ? magpieIcon : providers[provider].icon
  return <span className="connection-provider-icon" aria-hidden="true"><span className="connection-brand-icon" style={{ maskImage: `url("${icon}")` }} /></span>
}
