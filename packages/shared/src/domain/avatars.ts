/*
 * [OUTPUT]: 员工可选动态角色与静态生肖，未标记的旧预设沿用原角色映射。个人头像仍按原图展示预设。
 * [INPUT]: 历史员工头像标识、十二生肖与毛绒角色显示顺序及上传图片的数据约束。
 * [OUTPUT]: 员工头像类型、21 款预设名称和兼容旧索引的稳定默认选择。
 * [POS]: 跨进程头像合同；不包含浏览器 API 或图片二进制。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import { resolveBotAvatarId, type BotAvatarId } from '@boai/bot-avatar'
export { botAvatarPresets } from '@boai/bot-avatar'

export const zodiacAvatarPresets = [
  { id: 'owl', name: '小老鼠' }, { id: 'fox', name: '小牛' },
  { id: 'cat', name: '小老虎' }, { id: 'rabbit', name: '小兔子' },
  { id: 'bear', name: '小龙' }, { id: 'panda', name: '小蛇' },
  { id: 'koala', name: '小马' }, { id: 'frog', name: '小羊' },
  { id: 'penguin', name: '小猴子' }, { id: 'hamster', name: '小鸡' },
  { id: 'dog', name: '小狗' }, { id: 'robot', name: '小猪' },
] as const
export const avatarPresets = [
  ...zodiacAvatarPresets,
  { id: 'mint-cap', name: '帽子团子' }, { id: 'coral-headphones', name: '耳机团子' },
  { id: 'purple-star', name: '眼镜星星' }, { id: 'yellow-square', name: '眼镜方块' },
  { id: 'blue-moon', name: '小月亮' }, { id: 'red-mushroom', name: '小蘑菇' },
  { id: 'mint-ring', name: '薄荷圆环' }, { id: 'pink-beret', name: '贝雷团子' },
  { id: 'purple-scarf', name: '围巾团子' },
] as const
export type AvatarPresetId = typeof avatarPresets[number]['id']
export type AgentAvatar = { kind: 'preset'; id: AvatarPresetId; static?: true } | { kind: 'bot'; id: BotAvatarId } | { kind: 'image'; dataUrl: string }
export const AVATAR_IMAGE_MAX_LENGTH = 400_000

// 旧员工的 preset 曾统一映射到动态角色。只在明确选择生肖时保留原画，不改写历史配置。
export function resolveEmployeeAvatar(avatar: AgentAvatar | undefined, seed: string): AgentAvatar {
  if (avatar && (avatar.kind !== 'preset' || avatar.static)) return avatar
  return { kind: 'bot', id: resolveBotAvatarId(avatar?.id ?? defaultAvatar(seed)) }
}

// 保留历史索引，选择器换序或追加素材不改变已有员工的默认头像 ID。
const defaultAvatarIds: readonly AvatarPresetId[] = ['owl', 'fox', 'cat', 'rabbit', 'bear', 'panda', 'dog', 'koala', 'frog', 'penguin', 'hamster', 'robot']
export function defaultAvatar(seed: string): AvatarPresetId {
  if (seed === 'researcher') return 'owl'
  if (seed === 'writer') return 'fox'
  if (seed === 'reviewer') return 'cat'
  let hash = 0
  for (const char of seed) hash = (hash * 31 + char.codePointAt(0)!) >>> 0
  return defaultAvatarIds[hash % defaultAvatarIds.length]
}
