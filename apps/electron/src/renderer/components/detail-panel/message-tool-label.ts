/*
 * [INPUT]: 员工工具活动的公开投影。
 * [OUTPUT]: 聊天实时动作、失败计数与轨迹节点共用工具名称、可用的程序名及状态。
 */
import type { ExecutionEvidence } from '@boai/shared/domain/execution'

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' ? value as Record<string, unknown> : {}
}

export function messageToolItem(event: ExecutionEvidence) {
  return record(record(event.payload).item)
}

export function messageToolStatus(event: ExecutionEvidence) {
  switch (event.canonical?.outcome) {
    case 'succeeded': return 'completed'
    case 'failed': return 'failed'
    case 'cancelled': return 'stopped'
    case 'denied': case 'not_executed': return 'skipped'
  }
  const item = messageToolItem(event)
  if (item.isError === true) return 'failed'
  switch (item.status) {
    case 'error': case 'failed': return 'failed'
    case 'completed': case 'succeeded': return 'completed'
    case 'cancelled': case 'interrupted': return 'stopped'
    case 'denied': case 'skipped': return 'skipped'
  }
  if (event.canonical?.phase === 'terminal' || event.eventType === 'activity.completed') return 'recorded'
  return 'running'
}

export function messageToolLabel(event: ExecutionEvidence) {
  const item = messageToolItem(event)
  const input = record(item.input)
  const name = event.canonical?.toolName || String(item.name ?? '')
  const filename = typeof input.file_path === 'string' ? input.file_path.split(/[\\/]/).at(-1) : undefined
  switch (name.toLowerCase()) {
    case 'read': return filename ? `读取 ${filename}` : '读取文件'
    case 'write': case 'edit': case 'multiedit': return filename ? `编辑 ${filename}` : '编辑文件'
    case 'skill': return typeof input.skill === 'string' && input.skill ? `使用技能 ${input.skill}` : '使用技能'
    case 'toolsearch': return '查找工具'
    case 'grep': case 'glob': return '查找文件'
    case 'filechange': return '编辑文件'
    case 'commandexecution': case 'exec_command': case 'bash':
      if (input.program === 'cd') return '使用终端'
      return typeof input.program === 'string' && input.program ? `运行 ${input.program}` : '运行命令'
    case 'webfetch': return '读取网页'
    case 'websearch': case 'web_search': {
      const query = input.query ?? record(input.input).query
      return typeof query === 'string' && query.trim() ? `搜索网页 · ${query.trim()}` : '搜索网页'
    }
    case 'browser_tool': case 'mcp__boai__browser_tool':
      switch (input.action) {
        case 'navigate': case 'open': return '打开网页'
        case 'snapshot': return '读取网页'
        case 'screenshot': return '截取网页画面'
        case 'search': return '搜索网页'
        case 'click': return '点击网页元素'
        default: return '使用浏览器'
      }
    default: return name ? `使用 ${name}` : '执行工具'
  }
}
