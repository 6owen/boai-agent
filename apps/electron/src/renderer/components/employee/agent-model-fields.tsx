/*
 * [OUTPUT]: 创建和编辑可选择服务商发现的程序；候选转为已验证连接时保留明确选择。
 * [OUTPUT]: 2026-10-19本机目录限制按用户要求退役；原生配置/工具保持，显式权限可返回本机配置；API目录授权及产品资源核验保持。
 * [OUTPUT]: Codex/Claude权限只展示整体执行权限，选择同步访问范围与审批；API模型默认继承连接模型。
 * [OUTPUT]: 员工运行方式/连接直接复用ConnectionSettingRow横向行；模型选择复用连接设置的分组与模型ID横向布局。
 * [OUTPUT]: Runtime API v2私有模型来源按清单/握手/会话三次核对，Pi与OpenCode明确网关接入；v1原生来源兼容，凭据不进入公共配置或回执。
 * [OUTPUT]: Codex明确网关来源固定Responses/原模型与连接revision，进程私有provider与凭据环境；原生来源选项和非模型能力保持。
 * [OUTPUT]: 网关目录请求携带所见连接revision，旧来源不能安装为当前模型能力。
 * [OUTPUT]: API员工沿原模型选择支持Magpie三协议目录，绑定仍由明确保存决定。
 * [OUTPUT]: 员工运行选择支持通用插件绑定、原生默认模型和连接能力事实。
 * [OUTPUT]: 2026-10-11 第13组原生员工与Rovai执行过程接线，沿用BOAI视觉组件；消息流程卡片退役，输入框工具栏保持。
 * [OUTPUT]: 2026-10-10 恢复共用本机执行能力入口，Codex支持显式目录/手动模型，Claude仅列宿主认可的API来源；员工绑定仍按实际协议。
 * [INPUT]: 共用运行配置选择合同、实际API连接/本机启动项及受控草稿。
 * [OUTPUT]: 创建/配置/聊天共用模型API/本机入口，沿原协议/来源字段，已保存绑定不自动换绑。
 * [OUTPUT]: 本机 Agent 的空值提示仅显示在触发器；连接选项仅含实际连接；模型与设置页共用列表获取/手动编辑，默认模型作为当前值和输入占位，不重复显示说明。
 * [POS]: 员工创建、配置和聊天模型选择共用字段。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import type { Connection, LaunchProfile } from '@boai/shared/domain'
import type { DetectedLocalAgent } from '@boai/shared/domain/local-configs'
import type { DesktopApi } from '@boai/shared/ipc'
import { ConnectionSettingRow } from '@/pages/settings/connection-layout'
import { ModelPicker } from '@/components/common/model-picker'
import { SelectField } from '@/components/ui/select-field'
import { Input } from '@/components/ui/input'
import { executionPermissionNativeOptions, type NativeRuntimeOptions } from '@boai/shared/domain/execution'
import { AgentPermissionField } from './agent-permission-field'
import { agentModelConnections, agentRunMode, agentRunModes, changeAgentRunMode, localAgentSetupEnabled, modelConnectionOptions, selectAgentProfile, type AgentModelSelection } from './agent-model-selection'

export { agentModelLabel, agentModelSelectionReady, type AgentModelSelection } from './agent-model-selection'

export function AgentModelFields({ api, value, connections, profiles, onChange, disabled = false, allowTaskOnly = true, profileError, discovery, full = false }: {
  api: DesktopApi; value: AgentModelSelection; connections: Connection[]; profiles: LaunchProfile[]; onChange(value: AgentModelSelection): void
  discovery?: { candidates: DetectedLocalAgent[]; pendingId?: string; select(candidate: DetectedLocalAgent | LaunchProfile): void }
  disabled?: boolean; allowTaskOnly?: boolean; profileError?: string; full?: boolean
}) {
  const mode = agentRunMode(value), backend = value.executionBackend
  const profileId = backend && backend.kind !== 'mastra-model' ? backend.profileId : ''
  const profile = profiles.find(item => item.id === profileId)
  const availableConnections = agentModelConnections(value, connections, profile)
  const connection = availableConnections.find(item => item.id === value.connectionId)
  const optionalSource = backend?.kind === 'codex-local' || backend?.kind === 'runtime-plugin' && (!!profile?.verified?.modelSource || !!value.connectionId)
  const taskOnly = profile && (profile.protocol ?? 'acp') === 'acp'
  const localUnavailable = mode === 'local' && !localAgentSetupEnabled
  const modeOptions = localUnavailable ? [...agentRunModes, { value: 'local', label: '本机 Agent（暂不开放）', disabled: true }] : agentRunModes
  const needsApi = mode === 'api' || localAgentSetupEnabled && (backend?.kind === 'claude-local' && !profile?.useExistingLogin || optionalSource && !!value.connectionId)
  const native = mode === 'local' && (backend?.kind === 'codex-local' || backend?.kind === 'claude-local')
  const option = <K extends keyof NativeRuntimeOptions>(key: K, selected: string) => onChange({ ...value, nativeOptions: { ...value.nativeOptions, [key]: selected || undefined } })
  return <>
    <ConnectionSettingRow label="运行方式" full={full} hint={localUnavailable ? '已保存的本机配置保留，可选择模型 API。' : undefined}><SelectField disabled={disabled} value={mode} onValueChange={selected => { if (selected === 'local' && !localAgentSetupEnabled) return; onChange(changeAgentRunMode(value, selected === 'local' ? 'local' : 'api')) }} options={modeOptions} /></ConnectionSettingRow>
    {localAgentSetupEnabled && mode === 'local' && <ConnectionSettingRow label="本机 Agent" full={full} hint={profileError || (!profiles.length && !discovery?.candidates.length ? '可在设置 → 服务商中手动添加本机 Agent。' : taskOnly ? '此连接仅支持显式任务，不支持普通聊天、群协作或资源绑定。' : discovery ? '首次选择会在本机测试并保存此 Agent。' : '选择已添加并测试的本机连接。')}>
      <SelectField required disabled={disabled} value={discovery?.pendingId ?? profileId} placeholder="请选择本机 Agent" onValueChange={(id, details) => {
        // A verified candidate acquires a profile ID. Base UI may propose the first item when the list changes.
        if (details.reason === 'none') { details.cancel(); return }
        const candidate = discovery?.candidates.find(item => 'candidate:' + item.candidateId === id)
        if (candidate && discovery) { discovery.select(candidate); return }
        const selected = profiles.find(item => item.id === id)
        if (!selected || selected.disabled || (!allowTaskOnly && (selected.protocol ?? 'acp') === 'acp')) return
        if (selected.verified) onChange(selectAgentProfile(value, selected))
        else discovery?.select(selected)
      }} options={[
        ...(profileId && !profile ? [{ value: profileId, label: '原本机 Agent 已不可用', disabled: true }] : []),
        ...profiles.map(item => {
          const taskOnly = (item.protocol ?? 'acp') === 'acp'
          const restricted = taskOnly && !allowTaskOnly
          let status = taskOnly ? ' · 仅显式任务' : ''
          if (!item.verified) status = discovery ? ' · 待验证' : ' · 请先测试'
          if (restricted) status = ' · 不适用于当前员工'
          if (item.disabled) status = ' · 已停用'
          return { value: item.id, label: item.name + status, disabled: !!item.disabled || restricted || (!item.verified && !discovery) }
        }),
        ...(discovery?.candidates ?? []).map(item => ({ value: 'candidate:' + item.candidateId, label: item.name + (item.protocol === 'acp' ? ' · 仅显式任务' : ''), disabled: !allowTaskOnly && item.protocol === 'acp' })),
      ]} />
    </ConnectionSettingRow>}
    {localAgentSetupEnabled && mode === 'local' && optionalSource && <ConnectionSettingRow label="模型来源" full={full}><SelectField disabled={disabled} value={value.connectionId} onValueChange={connectionId => onChange({ ...value, connectionId, modelId: '', thinkingLevel: 'auto' })} options={[{ value: '', label: backend?.kind === 'codex-local' ? '沿用 Codex 原生配置' : '沿用本机 Agent 原生配置' }, ...(value.connectionId && !connection ? [{ value: value.connectionId, label: '原网关连接已不可用', disabled: true }] : []), ...modelConnectionOptions(availableConnections)]} /></ConnectionSettingRow>}
    {localAgentSetupEnabled && mode === 'local' && (native || backend?.kind === 'runtime-plugin') && !value.connectionId && <ModelPicker layout="row" key={profileId} api={api} draft={{ defaultModel: value.modelId, baseUrl: '' }} catalogSource={`local:${profileId}:${profile?.revision}:${profile?.verified?.checkedAt}`} fetchModels={() => api.request('listLaunchProfileModels', { id: profileId })} disabled={disabled || !profile?.verified} full={full} defaultOption="使用本机 Agent 默认模型" placeholder="输入模型 ID" onChange={modelId => onChange({ ...value, modelId })} />}
    {native && <ConnectionSettingRow label="思考强度" full={full}><Input value={value.nativeOptions?.effort ?? ''} disabled={disabled} placeholder="遵循本机 Agent 默认值" onChange={event => option('effort', event.target.value)} /></ConnectionSettingRow>}
    {native && <AgentPermissionField value={value.nativeOptions?.useNativePermissions ? undefined : value.executionPermission} onNativeDefault={() => onChange({ ...value, executionPermission: undefined, nativeOptions: { useNativePermissions: true, ...(value.nativeOptions?.effort ? { effort: value.nativeOptions.effort } : {}) } })} disabled={disabled} full={full} onChange={executionPermission => onChange({ ...value, executionPermission, nativeOptions: executionPermissionNativeOptions(backend!.kind, { ...value.nativeOptions, useNativePermissions: false }, executionPermission) })} />}
    {needsApi && <>
      {!optionalSource && <ConnectionSettingRow label={mode === 'api' ? '模型连接' : 'Agent 的模型 API'} full={full} hint={mode === 'local' ? '选择本机 Agent 调用的模型来源。' : !connections.length ? '还没有模型连接，请先在设置中添加。' : undefined}>
        <SelectField required disabled={disabled || !availableConnections.length} value={connection ? value.connectionId : ''} placeholder={value.connectionId && !connection ? '原模型连接不适用于此引擎' : '请选择模型连接'} onValueChange={connectionId => onChange({ ...value, connectionId, modelId: '', ...(value.thinkingLevel ? { thinkingLevel: 'auto' } : {}) })} options={modelConnectionOptions(availableConnections)} />
      </ConnectionSettingRow>}
      <ModelPicker layout="row" key={connection?.id ?? 'unselected'} api={api} draft={{ id: connection?.id, baseUrl: connection?.baseUrl ?? '', defaultModel: value.modelId, ...(connection?.gateway ? { gateway: connection.gateway, expectedRevision: connection.revision } : {}) }} fallbackModel={connection?.defaultModel} defaultOption={connection?.defaultModel ? `使用连接默认模型（${connection.defaultModel}）` : undefined} catalogAvailable={connection?.provider === 'openai-compatible' || !!connection?.gateway} disabled={disabled || !connection} full={full} placeholder={connection?.defaultModel || '输入模型 ID'} onChange={modelId => onChange({ ...value, modelId, ...(value.thinkingLevel ? { thinkingLevel: 'auto' } : {}) })} />
    </>}
  </>
}
