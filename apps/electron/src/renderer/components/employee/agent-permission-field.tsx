/*
 * [OUTPUT]: 2026-10-19本机目录限制按用户要求退役；原生配置/工具保持，显式权限可返回本机配置；API目录授权及产品资源核验保持。
 * [OUTPUT]: API与本机共用权限占位；目录预授权直接生效，其他操作按各自审批办理。
 * [INPUT]: 员工整体执行权限、旧原生配置占位、禁用状态与配置变更回调。
 * [OUTPUT]: 创建/编辑共用三档执行权限；当前权限说明放在标题后的信息图标Tooltip，控件下方不显示说明。
 * [OUTPUT]: 完全访问选项使用较深橘色，深色主题及聚焦时保持强调。
 * [POS]: API/Codex/Claude共用的整体权限入口，不拆分访问范围与审批策略。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新Header，并上浮检查所属目录.folder.md。
 */
import { useId } from 'react'
import { executionPermissionLabels, type ExecutionPermission } from '@boai/shared/domain/execution'
import { ConnectionSettingRow } from '@/pages/settings/connection-layout'
import { SelectField } from '@/components/ui/select-field'

const descriptions: Record<ExecutionPermission, string> = {
  'read-only': '仅查看资料，禁止修改文件、写入数据源、网页交互和执行命令。',
  ask: '已授权目录按许可访问；其他文件访问、远端写入、网页交互和命令执行按需批准。',
  'full-access': '允许执行操作，无需逐次批准。',
}
export function AgentPermissionField({ value, onChange, disabled, full, onNativeDefault, acpRequests }: { value?: ExecutionPermission; onChange(value: ExecutionPermission): void; disabled?: boolean; full?: boolean; acpRequests?: boolean; onNativeDefault?(): void }) {
  const id = useId()
  const label = acpRequests ? 'ACP 工具审批' : '执行权限'
  const labels = acpRequests ? { 'read-only': '拒绝请求', ask: '逐次询问', 'full-access': '允许本次操作' } : executionPermissionLabels
  return <ConnectionSettingRow label={label} htmlFor={id} full={full} hint={acpRequests ? '适用于此 Agent 通过 ACP 发给 BOAI 的工具审批请求。' : value ? descriptions[value] : '当前沿用已有权限；选择后设置访问范围与操作审批。'}><div className="connection-setting-control">
    <SelectField id={id} aria-label={label} value={value ?? (onNativeDefault ? 'native' : '')} disabled={disabled} onValueChange={selected => { if (selected === 'native') onNativeDefault?.(); else if (selected === 'read-only' || selected === 'ask' || selected === 'full-access') onChange(selected) }} options={[...(onNativeDefault ? [{ value: 'native', label: '遵循本机配置' }] : !value ? [{ value: '', label: '沿用当前权限' }] : []), ...Object.entries(labels).map(([value, label]) => ({ value, label, className: value === 'full-access' ? 'text-orange-600 dark:text-orange-400 [--accent-foreground:var(--color-orange-600)] dark:[--accent-foreground:var(--color-orange-400)]' : undefined }))]} />
  </div></ConnectionSettingRow>
}
