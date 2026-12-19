/*
 * [OUTPUT]: 仅单员工聊天和首发草稿共享显示选择，群聊与侧栏保持原样。
 * [OUTPUT]: 右侧员工会话通过聊天标题切换，沿用详情面板宽度。
 * [OUTPUT]: 分配任务后等待工作会话出现，列表暂空时保持已定位的右侧面板。
 * [OUTPUT]: 群主聊与话题保持在中间。分配成功和任务链接定位右侧员工会话，草稿按会话分开。
 * [OUTPUT]: 从存储定位聊天后展示会话列表，收起旧员工或群组详情，保留详情标签。
 * [INPUT]: 类型化桌面请求和事件、会话与员工上下文、页面导航、草稿及关闭守卫。
 * [OUTPUT]: 主窗口同步装载新聊天输入，历史聊天和非首页视图首次进入才装载，设置和定时页保留已打开的编辑状态。
 *           员工配置沿通讯录打开，聊天输入、上传、历史和执行投影保留各自生命周期。
 * [POS]: apps/electron/src/renderer/components/app-shell/index.tsx，主界面装配及导航。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import { shortcuts } from '@/stores/shortcuts'
import { matchShortcut } from '@boai/shared/shortcuts'
import { WorkspacePanel } from '../detail-panel/workspace-panel'
import { WorkspaceHome } from '../detail-panel/workspace-home'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useCanvasEnabled, useFileExplorerEnabled, WORKSPACE_UI_ENABLED } from '@/stores/plugins'
import { CanvasMenu } from '../canvas/menu'
import { createCanvasHostBarrier } from '../canvas/host-barrier'
import type { CanvasPlacement, CanvasWorkspaceHandle } from '../canvas/workspace'
import { closeWorkspaceTerminal } from '../detail-panel/workspace-terminal-sessions'
import type { TerminalInfo } from '@boai/shared/domain/workspace-tools'
import { appendDraftReference, draftResourceReferences } from '@/pages/conversations/inline-mentions'
import { managementSkillReference } from '@/pages/conversations/composer-commands'
import type { ManagementSkillId } from '@boai/shared/domain/management-skills'
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger, DropdownMenuSub, DropdownMenuSubTrigger, DropdownMenuSubContent } from '@/components/ui/dropdown-menu'
import { Button } from '@/components/ui/button'
import { FloatingLayerScope } from '@/components/ui/floating-layer-scope'
import { Dialog, DialogTrigger } from '@/components/ui/dialog'
import { Tabs } from '@/components/ui/tabs'
import { useEditorGuard } from '@/components/common/use-editor-guard'
import { detailWorkspacesReducer, detailTargetKey, emptyDetailTabs, type DetailWorkspaces, type DetailTabsAction, type DetailTarget as Panel } from '../detail-panel/tabs-state'
import { DetailTabSession, type DetailTabHandle } from '../detail-panel/tab-session'
import type { ChannelChatWindow } from '../detail-panel/channels-tab'
import { EmployeeExecutionNavigation } from '../employee/execution-pane'
import { EmployeeResourceNavigation } from '../employee/resource-navigation'
import { useChatArtifacts } from '@/pages/conversations/use-chat-artifacts'
import type { ArtifactRevisionInput } from '@boai/shared/domain/artifacts'
import { fileEditContent } from '@boai/shared/domain/file-edit'
import { artifactRevisionTarget } from '../detail-panel/artifact-state'
import { ARTIFACT_PENDING_KEY, restoreArtifactPending, updateArtifactPending, type ArtifactPending, type ArtifactPendingMap } from '../detail-panel/artifact-state'
import { useChatMaterials } from './use-chat-materials'
import { withFirstMessageUploads } from './first-message-uploads'
import { getDesktopClient } from '@/services/request/desktop-client'
import { MachineMeter, UsageRail } from './usage-monitors'
import { DesktopToolbar } from './desktop-toolbar'
// import { ConversationIdentityTab } from './conversation-identity-tab'
import { DesktopNotificationProvider } from './notification-center'
import type { NotificationTarget } from '@boai/shared/ipc/notifications'
import { PanelResize } from '@/components/common/panel-resize'
import { HeaderBrowser } from './header-browser'
import { GatewayImportDialog } from '@/pages/settings/gateway-import-dialog'
import { SkillsNavigation } from './skills-navigation'
import { DetailPanel, DetailPanelHeader, useDetailPanelLayout } from '../detail-panel/index'
import { lazy, Suspense, type ComponentType, useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState, type ReactNode, type CSSProperties, type PointerEvent, type KeyboardEvent } from 'react'
import { ArrowLeft, Clock, Home, Contact, MessageCircle, Users, FileText, Workflow, Search, Sliders, Plus, BookOpen } from '@/components/icons/index'
import { channelConversations, conversationSection, isEmployeeMainChat, isChannelConversation, type ConversationListChange } from '@boai/shared/domain/conversation-list'
import type { AppEvent, Methods } from '@boai/shared/ipc'
import type { Artifact, DigitalAgent, Conversation, Message, Snapshot } from '@boai/shared/domain'
import { READING_LIMITS, type ConversationReadingState, type ConversationSearchResult, type ConversationSearchTarget, type ConversationView } from '@boai/shared/domain/reading'
import { mergeMessagePages, mergeReadingState, readingSourceKey, sameSearchTarget, updateLiveMessage, withMessagePage } from '@/pages/conversations/reading-state'
import { LiveMessageBuffer } from '@/pages/conversations/live-message-buffer'
import type { ConversationSearchRequest } from '@/pages/conversations/-components/conversation-search'
import { MATERIAL_LIMITS, type ConversationMaterial } from '@boai/shared/domain/materials'
import { CORE_AGENT_ID, isCoreAgent } from '@boai/shared/domain/core-agent'
import { IllustratedEmpty } from '@/components/common/illustrated-empty'
import type { ConversationFileItem, ConversationFileTarget } from '@boai/shared/domain/work-views'
import type { SelectionMessage } from '@/pages/conversations/-components/chat-selection-actions'
import type { ChatViewProps } from '@/pages/conversations/-components/chat-view'
import { useChatQuestionReplies } from '@/pages/conversations/question-reply'
import { CoreChatStart } from '@/pages/conversations/-components/core-chat-start'
import type { ComposerAgentPatch, ComposerAgentSaveResult } from '@/pages/conversations/-components/composer-toolbar'
import { ConversationList } from '@/pages/conversations/-components/conversation-list'
import { ConversationTopics } from '@/pages/conversations/-components/conversation-header'
import { ConversationTitleDialog } from '@/pages/conversations/-components/conversation-title-dialog'
import { groupEmployeeHistory } from '@/pages/conversations/group-chat'
import { groupAssignment, MESSAGE_SEND_PENDING_KEY, pendingMessageRequests, restorePendingMessageDrafts, draftFingerprint, matchingMessageSubmission } from '@/pages/conversations/message-send-state'
import { conversationDisplayTitle, type ChatDraft } from '@/pages/conversations/presentation'
import { draftContent } from '@/pages/conversations/inline-mentions'
import { ChannelConversationInfo } from '@/components/employee/channel-conversation-info'
import { TeamCreator } from '@/pages/contacts/team-creator'
import type { ContactSelection } from '@/pages/contacts'
import type { SkillsSection } from '@/pages/library/skills-workspace'
import type { SkillMarketplaceProvider } from '@boai/shared/domain/skill-marketplace'
import { useLocalSkillUpdates } from '@/pages/library/local-skill-cli'
import { ScheduleNavigationContext } from '@/pages/schedules/owner-automations'
import { EmployeeTasksNavigation, EMPLOYEE_TASK_BOARD_ENABLED, isEmployeeTaskHost, resolveEmployeeTaskDestination, type EmployeeTaskTarget } from './employee-task-navigation'
import type { ScheduleLocation } from '@/pages/schedules'
import { UserAvatar } from '@/components/common/user-avatar'
import type { SettingsTab } from '@/pages/settings'
import { personalSettingsShortcuts, configurationSettingsShortcuts } from '@/pages/settings/settings-navigation'
import type { LocalAgentTarget } from '@/pages/settings/local-agents'
import { Banner, errorText, GuardContext, Loading } from '@/components/common/index'
import { notify as toast } from '@boai/ui/sonner'
import { initializeSettingsQueries } from '@/stores/settings-query'

// Keep suspension local to each view. Opening a tab must not hide the chat
// or tear down another tab's editor, terminal or unsaved-change guard.
function lazyView<P extends object>(load: () => Promise<ComponentType<P>>) {
  const View = lazy(async () => ({ default: await load() }))
  return function DeferredView(props: P) {
    return <Suspense fallback={null}><View {...props} /></Suspense>
  }
}

const ArtifactTab = lazyView(async () => (await import('../detail-panel/artifact-tab')).ArtifactTab)
const AutomationEditorTab = lazyView(async () => (await import('@/pages/schedules/automation-editor')).AutomationEditorTab)
const AutomationOccurrenceView = lazyView(async () => (await import('@/pages/schedules/automation-history')).AutomationOccurrenceView)
const ChannelPublishPanel = lazyView(async () => (await import('../detail-panel/channel-publish-panel')).ChannelPublishPanel)
const GroupSessions = lazyView(async () => (await import('../detail-panel/group-sessions')).GroupSessions)
const workerDraftKey = (id: string, worker?: DigitalAgent) => worker ? id + '/worker/' + worker.id : id
const ChannelsTab = lazyView(async () => (await import('../detail-panel/channels-tab')).ChannelsTab)
const ChatView = lazyView(async () => (await import('@/pages/conversations/-components/chat-view')).ChatView)
const ContactsPage = lazyView(async () => (await import('@/pages/contacts')).ContactsPage)
const ConversationFiles = lazyView(async () => (await import('@/components/work-views/conversation-files')).ConversationFiles)
const ConversationSearch = lazyView(async () => (await import('@/pages/conversations/-components/conversation-search')).ConversationSearch)
const CreateAgentDialog = lazyView(async () => (await import('@/components/employee/creation-dialogs')).CreateAgentDialog)
const CreateGroupDialog = lazyView(async () => (await import('@/components/employee/creation-dialogs')).CreateGroupDialog)
const CustomizationWorkspace = lazyView(async () => (await import('@/pages/library/customization-workspace')).CustomizationWorkspace)
const EmployeeDetail = lazyView(async () => (await import('@/components/employee/index')).EmployeeDetail)
const EmployeeKnowledge = lazyView(async () => (await import('@/components/work-views/employee-knowledge')).EmployeeKnowledge)
const EmployeeTasksPanel = lazyView(async () => (await import('@/components/detail-panel/employee-tasks-panel')).EmployeeTasksPanel)
const GroupEditor = lazyView(async () => (await import('@/components/employee/editors')).GroupEditor)
const HelpPage = lazyView(async () => (await import('@/pages/help')).HelpPage)
const KnowledgeCitationPane = lazyView(async () => (await import('@/components/work-views/knowledge-citation')).KnowledgeCitationPane)
const KnowledgePreviewPane = lazyView(async () => (await import('@/components/work-views/employee-knowledge')).KnowledgePreviewPane)
const LocalSkillPanel = lazyView(async () => (await import('@/pages/library/skills-workspace')).LocalSkillPanel)
const MaterialTab = lazyView(async () => (await import('../detail-panel/material-tab')).MaterialTab)
const PromptDetailPanel = lazyView(async () => (await import('@/pages/library/prompt-detail-panel')).PromptDetailPanel)
const ResourceDetail = lazyView(async () => (await import('@/pages/library/resource-detail')).ResourceDetail)
const ScheduleDetail = lazyView(async () => (await import('@/pages/schedules')).ScheduleDetail)
const SchedulePage = lazyView(async () => (await import('@/pages/schedules')).SchedulePage)
const SettingsPage = lazyView(async () => (await import('@/pages/settings')).SettingsPage)
const SkillMarketplaceDetail = lazyView(async () => (await import('@/pages/library/skill-marketplace')).SkillMarketplaceDetail)
const SourceDetailPanel = lazyView(async () => (await import('@/pages/sources/source-detail')).SourceDetailPanel)
const TraceTab = lazyView(async () => (await import('../detail-panel/trace-tab')).TraceTab)
const UsagePage = lazyView(async () => (await import('@/pages/usage/usage-page')).UsagePage)
const WorkspaceFiles = lazyView(async () => (await import('../detail-panel/workspace-files')).WorkspaceFiles)
const WorkspaceTerminal = lazyView(async () => (await import('../detail-panel/workspace-terminal')).WorkspaceTerminal)
const CanvasWorkspace = lazy(() => import('../canvas/workspace').then(module => ({ default: module.CanvasWorkspace })))

type Page = 'conversations' | 'contacts' | 'schedules' | 'skills' | 'settings' | 'help' | 'usage'
type Creation = { type: 'agent'; template?: number } | { type: 'group' | 'team' }
type EmployeeChatDraft = { employeeId: string; role: 'main' | 'topic' }
type CoreChatDraftRequest = Pick<Methods['sendEmployeeMessage']['input'], 'requestId' | 'content' | 'composerReferences'> & { files: readonly File[] }
function firstMessageRequest(previous: CoreChatDraftRequest | undefined, draft: ChatDraft, content: string): CoreChatDraftRequest {
  const files = draft.firstMessageFiles ?? []
  const references = draftResourceReferences(draft)
  if (previous?.content === content && previous.files.length === files.length &&
      previous.files.every((file, i) => file === files[i]) &&
      JSON.stringify(previous.composerReferences ?? []) === JSON.stringify(references)) return previous
  return { requestId: crypto.randomUUID(), content, files, ...(references.length ? { composerReferences: references } : {}) }
}
type EmployeeChatDraftRequest = CoreChatDraftRequest & Pick<Methods['startEmployeeTopic']['input'], 'employeeId'>
const employeeChatDraftKey = (target?: EmployeeChatDraft) => target ? `${target.role}:${target.employeeId}` : undefined
interface Route { employeeChatDraft?: EmployeeChatDraft; page: Page; conversationId: string | null; coreDraft?: true; focusMessage?: { id: string; requestId: string }; focusApproval?: { id: string; requestId: string } }
const EMPTY: Snapshot = { agents: [], conversations: [], connections: [], resources: [], approvals: [], dataPath: '' }
const DEFAULT_LIST_WIDTH = 312
const EMPTY_DRAFT: ChatDraft = { text: '', mentionIds: [] }
const labels: Record<Page, string> = { conversations: '会话', contacts: '通讯录', schedules: '定时任务', skills: '资源库', settings: '设置', help: '帮助', usage: '用量' }
function pref(key: string, fallback: number) { try { return Number(localStorage.getItem(`boai.v2.${key}`)) || fallback } catch { return fallback } }
function initialRoute(): Route { try { const p = localStorage.getItem('boai.v2.page'); return { page: p === 'marketplace' ? 'skills' : p && p in labels ? p as Page : 'conversations', conversationId: null } } catch { return { page: 'conversations', conversationId: null } } }

export function AppShell() {
  const api = getDesktopClient()
  useEffect(() => { if (api) return initializeSettingsQueries(api) }, [api])
  const [snapshot, setSnapshot] = useState<Snapshot>(EMPTY), [detail, setDetail] = useState<ConversationView | null>(null)
  const snapshotRef = useRef(snapshot); snapshotRef.current = snapshot
  const [snapshotReady, setSnapshotReady] = useState(false)
  const [restoredArtifacts] = useState(() => {
    try { return { pending: restoreArtifactPending(JSON.parse(localStorage.getItem(ARTIFACT_PENDING_KEY) ?? 'null')), error: '' } }
    catch { return { pending: {} as ArtifactPendingMap, error: '未能读取成果未决请求，请恢复本地存储后核对原请求。' } }
  })
  const [artifactPending, setArtifactPending] = useState<ArtifactPendingMap>(restoredArtifacts.pending), artifactPendingRef = useRef(restoredArtifacts.pending)
  const [route, setRoute] = useState<Route>(initialRoute)
  const [terminalEmployee, setTerminalEmployee] = useState<string>()
  const terminalFor = (id: string) => ({
    open: terminalEmployee === id,
    setOpen: (open: boolean) => setTerminalEmployee(open ? id : undefined),
  })
  const routeRef = useRef(route); routeRef.current = route
  const sourceNavigationRequest = useRef(0), sourceNavigationEpochs = useRef(new Map<string, number>())
  const detailRef = useRef(detail); detailRef.current = detail
  const viewLocations = useRef(new Map<string, { messageId?: string; offset?: number; initialized: boolean; focusRequestId?: string }>())
  const [searchRequest, setSearchRequest] = useState<ConversationSearchRequest>(), [conversationSearchOpen, setConversationSearchOpen] = useState(false), [paging, setPaging] = useState(false), [pageEdges, setPageEdges] = useState({ before: true, after: true })
  useEffect(() => { setConversationSearchOpen(false) }, [route.page])
  const [editingTitle, setEditingTitle] = useState<Conversation | null>(null)
  const pagingFlight = useRef(0), refreshAfterPaging = useRef(false)
  const clearingConversations = useRef(new Set<string>()), cleanupRequests = useRef(new Set<string>())
  const [sourceChecks, setSourceChecks] = useState<Record<string, number>>({})
  const [skillsSection, setSkillsSection] = useState<SkillsSection>('all')
  const [skillProvider, setSkillProvider] = useState<SkillMarketplaceProvider>(() => { try { const value = localStorage.getItem('boai.skills.provider'); return ['skills-sh','clawhub','skillhub'].includes(value ?? '') ? value as SkillMarketplaceProvider : 'skills-sh' } catch { return 'skills-sh' } })
  useEffect(() => { try { localStorage.setItem('boai.skills.section', skillsSection); localStorage.setItem('boai.skills.provider', skillProvider) } catch { /* Optional navigation preferences. */ } }, [skillsSection, skillProvider])
  const [focusedSkill, setFocusedSkill] = useState<{ id: string; requestId: string }>()
  const [focusedSource, setFocusedSource] = useState<{ id: string; requestId: string }>()
  const [skillsRevision, setSkillsRevision] = useState(0)
  const skillUpdated = useCallback(() => setSkillsRevision(value => value + 1), [])
  const skillUpdates = useLocalSkillUpdates(api, skillUpdated)
  const skillsNavigation = route.page === 'skills'
  const taskNavigationRequest = useRef(0)
  const [scheduleLocation, setScheduleLocation] = useState<ScheduleLocation>({ kind: 'overview' })
  const [detailWorkspaces, dispatchWorkspace] = useReducer(detailWorkspacesReducer, {} as DetailWorkspaces)
  useEffect(() => { dispatchWorkspace({ type: 'remove-misplaced-employee-tasks' }) }, [])
  const detailTabs = detailWorkspaces[route.page] ?? emptyDetailTabs
  const allDetailTabs = Object.entries(detailWorkspaces).flatMap(([scope, state]) => state.tabs.map(tab => ({ scope, ...tab })))
  const dispatchDetails = (action: DetailTabsAction, scope: string = route.page) => dispatchWorkspace({ scope, action })
  const filesEnabled = useFileExplorerEnabled(), canvasEnabled = useCanvasEnabled()
  const [canvasLocation, setCanvasLocation] = useState<{ key: string; placement: Exclude<CanvasPlacement, 'right'> } | null>(null)
  const [canvasCenterHost, setCanvasCenterHost] = useState<HTMLDivElement | null>(null)
  const canvasHandles = useRef(new Map<string, CanvasWorkspaceHandle>()), closingCanvases = useRef(new Set<string>())
  const canvasTabsRef = useRef(allDetailTabs); canvasTabsRef.current = allDetailTabs
  useEffect(() => {
    if (!api) return
    const barrier = createCanvasHostBarrier({
      targets: () => canvasTabsRef.current.flatMap(tab => {
        const target = tab.target, handle = canvasHandles.current.get(tab.key)
        return target.type === 'canvas' && handle ? [{ scope: { employeeId: target.employeeId, conversationId: target.conversationId }, boardId: target.id, handle }] : []
      }),
      reply: result => api.request('canvasFlushed', result), errorText, onError: error => toast.error(errorText(error)),
    })
    const unsubscribe = api.subscribe(event => { if (event.type === 'canvas:flush' || event.type === 'canvas:resume') void barrier.receive(event) })
    return () => { unsubscribe(); barrier.release() }
  }, [api])
  useEffect(() => {
    if (!snapshotReady) return
    for (const tab of allDetailTabs) {
      const target = tab.target
      if (!EMPLOYEE_TASK_BOARD_ENABLED && target.type === 'employee-tasks' || !WORKSPACE_UI_ENABLED && (target.type === 'employee-workspace' || target.type === 'user-workspace')) {
        dispatchWorkspace({ scope: tab.scope, action: { type: 'close', key: tab.key } })
        continue
      }
      if (target.type === 'canvas' && (!snapshot.agents.some(agent => agent.id === target.employeeId) || !snapshot.conversations.some(room => room.id === target.conversationId && room.agentIds.includes(target.employeeId)))) {
        dispatchWorkspace({ scope: tab.scope, action: { type: 'close', key: tab.key } })
        continue
      }
      const employee = target.type === 'employee-workspace' ? snapshot.agents.find(agent => agent.id === target.id)
        : target.type === 'user-workspace' && target.view === 'files' ? snapshot.agents.find(agent => agent.id === target.employeeId) : undefined
      if (target.type === 'employee-workspace' || target.type === 'user-workspace' && target.view === 'files') {
        const valid = filesEnabled && employee && (target.type === 'employee-workspace' || employee.directoryGrants?.length && snapshot.conversations.some(room => room.id === target.id && room.agentIds.includes(employee.id)))
        if (!valid) dispatchWorkspace({ scope: tab.scope, action: { type: 'close', key: tab.key } })
      }
    }
  }, [filesEnabled, snapshotReady, snapshot.agents, snapshot.conversations, detailWorkspaces])
  const tabHandles = useRef(new Map<string, DetailTabHandle>())
  const closingTerminals = useRef(new Set<string>())
  const [tabDirty, setTabDirty] = useState<Record<string, boolean>>({})
  const onTabDirty = useCallback((key: string, value: boolean) => setTabDirty(previous => {
    if (Boolean(previous[key]) === value) return previous
    const next = { ...previous }; if (value) next[key] = true; else delete next[key]; return next
  }), [])
  const [contactSelection, setContactSelection] = useState<ContactSelection | null>(null)
  const [creation, setCreation] = useState<Creation | null>(null)
  const [loading, setLoading] = useState(true), [detailLoading, setDetailLoading] = useState(false), [artifactStorageError, setArtifactStorageError] = useState(restoredArtifacts.error)
  const saveArtifactPending = useCallback((key: string, value?: ArtifactPending) => {
    const next = updateArtifactPending(artifactPendingRef.current, key, value)
    artifactPendingRef.current = next; setArtifactPending(next)
    try { if (Object.keys(next).length) localStorage.setItem(ARTIFACT_PENDING_KEY, JSON.stringify(next)); else localStorage.removeItem(ARTIFACT_PENDING_KEY); return true }
    catch { setArtifactStorageError('未能保存成果请求身份，跨重启核对尚无保证。请恢复本地存储后重试。'); return false }
  }, [])
  const clearArtifactPending = useCallback((conversationId: string) => {
    for (const [key, value] of Object.entries(artifactPendingRef.current)) if (value.conversationId === conversationId) saveArtifactPending(key)
  }, [saveArtifactPending])
  useEffect(() => {
    if (!snapshotReady) return
    for (const value of Object.values(artifactPendingRef.current)) if (!snapshot.conversations.some(conversation => conversation.id === value.conversationId)) clearArtifactPending(value.conversationId)
  }, [snapshotReady, snapshot.conversations, clearArtifactPending])
  const [busy, setBusy] = useState(false), busyRef = useRef(false)
  const [panelGeneration, setPanelGeneration] = useState(0)
  const { guard, dirty, dirtyRef, navigate, saved, leaving, confirmation } = useEditorGuard({
    reset: () => setPanelGeneration(value => value + 1),
  })
  const anyDirty = dirty || Object.values(tabDirty).some(Boolean)
  const [listShown, setListShown] = useState(true), [listWidth, setListWidth] = useState(() => { const width = pref('listWidth', DEFAULT_LIST_WIDTH); return width === 272 ? DEFAULT_LIST_WIDTH : width })
  const [listResizing, setListResizing] = useState(false)
  const [restoredDrafts] = useState(() => {
    try { return restorePendingMessageDrafts(JSON.parse(localStorage.getItem(MESSAGE_SEND_PENDING_KEY) ?? '{}')) }
    catch { return new Map<string, ChatDraft>() }
  })
  const [, setDraftVersion] = useState(0), drafts = useRef(restoredDrafts), scrollPositions = useRef(new Map<string, number>())
  const persistMessageRequests = useCallback(() => {
    try { localStorage.setItem(MESSAGE_SEND_PENDING_KEY, JSON.stringify(pendingMessageRequests(drafts.current))) }
    catch { /* The live IPC request still owns its receipt when local storage is unavailable. */ }
  }, [])
  const clearRoomDrafts = useCallback((id: string) => {
    drafts.current.delete(id)
    for (const key of drafts.current.keys()) if (key.startsWith(id + '/worker/')) drafts.current.delete(key)
    persistMessageRequests()
  }, [persistMessageRequests])
  const bumpDrafts = useCallback(() => setDraftVersion(value => value + 1), [])
  useEffect(() => {
    if (!snapshotReady) return
    let changed = false
    for (const [id, draft] of drafts.current) if (draft.submission && !snapshot.conversations.some(conversation => conversation.id === id.split('/worker/')[0])) { drafts.current.delete(id); changed = true }
    if (changed) { persistMessageRequests(); bumpDrafts() }
  }, [snapshotReady, snapshot.conversations, persistMessageRequests, bumpDrafts])
  const materialDrafts = useChatMaterials({ api, snapshot, drafts, onChange: bumpDrafts, onError: toast.error })
  const [previews, setPreviews] = useState<Record<string,string>>({})
  const [messageTimes, setMessageTimes] = useState<Record<string,string>>({})
  const visited = useRef(new Set<Page>())
  visited.current.add(route.page)
  const [settingsSection,setSettingsSection]=useState<SettingsTab>('connections')
  const [usageToolbar, setUsageToolbar] = useState<HTMLDivElement | null>(null)
  const [localAgentTarget, setLocalAgentTarget] = useState<LocalAgentTarget>()
  const userMenuOpen = useRef(false)
  const userMenuActions = useRef<{ close(): void; unmount(): void } | null>(null)
  const detailTrigger = useRef<{ scope: string; element: HTMLElement | null } | null>(null)
  const history = useRef<Route[]>([route]), historyIndex = useRef(0)
  const mounted = useRef(true), selectedRef = useRef<string | null>(route.conversationId), snapshotRequest = useRef(0), detailRequest = useRef(0)
  const coreConversationRequest = useRef<CoreChatDraftRequest | undefined>(undefined)
  const coreDraft = useRef<ChatDraft>(EMPTY_DRAFT)
  const employeeChatDrafts = useRef(new Map<string, ChatDraft>())
  const employeeChatRequests = useRef(new Map<string, EmployeeChatDraftRequest>())
  const liveMessages = useRef(new LiveMessageBuffer())
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const activeTab = detailTabs.tabs.find(tab => tab.key === detailTabs.activeKey)
  const panel = detailTabs.shown ? activeTab?.detail ?? activeTab?.target : undefined, selectedId = route.conversationId
  const detailLayout = useDetailPanelLayout()
  const detailOpen = Boolean(panel)
  const lastDetailView = useRef({ page: route.page, open: detailOpen, key: detailTabs.activeKey, animate: true })
  const previousDetail = lastDetailView.current
  // A page restores its saved layout without motion until the panel or selected tab changes.
  const animateDetail = previousDetail.page === route.page &&
    (previousDetail.animate || previousDetail.open !== detailOpen || previousDetail.key !== detailTabs.activeKey)
  useLayoutEffect(() => {
    lastDetailView.current = { page: route.page, open: detailOpen, key: detailTabs.activeKey, animate: animateDetail }
  }, [route.page, detailOpen, detailTabs.activeKey, animateDetail])
  const panelRef = useRef(panel); panelRef.current = panel
  const conversation = snapshot.conversations.find(c => c.id === selectedId)
  const relocatedCanvas = canvasLocation && allDetailTabs.find(tab => tab.key === canvasLocation.key)?.target
  const canvasCentered = canvasEnabled && canvasLocation?.placement === 'center' && relocatedCanvas?.type === 'canvas' && relocatedCanvas.conversationId === selectedId && route.page === 'conversations'
  const currentDetail = detail?.conversation.id === selectedId ? detail : null
  const groupOwners = conversation?.kind === 'group' && !conversation.groupWork && !conversation.channel && !conversation.channelDiscussion &&
    conversation.purpose !== 'automation' ? conversation.agentIds.filter(id => conversation.groupWorkerIds?.includes(id) ||
      currentDetail?.workItems?.some(item => item.ownerAgentId === id)) : []
  const groupSessions = conversation?.kind === 'group' && !conversation.groupWork
    ? snapshot.conversations.filter(room => room.groupWork?.groupId === selectedId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)) : []
  const hasSideChat = groupOwners.length > 0 || groupSessions.length > 0
  useEffect(() => {
    for (const tab of detailWorkspaces.conversations?.tabs ?? []) {
      if (tab.target.type !== 'group-sessions') continue
      // The assignment receipt can precede the snapshot containing its first session.
      if (tab.target.id !== selectedId || (!tab.target.initialId && currentDetail && !hasSideChat)) {
        dispatchWorkspace({ scope: 'conversations', action: { type: 'close', key: tab.key } })
      }
    }
  }, [selectedId, hasSideChat, currentDetail, detailWorkspaces.conversations])
  useEffect(() => {
    const target = snapshot.conversations.find(room => room.id === selectedRef.current)?.mergedInto
    if (!target) return
    const next = { ...routeRef.current, conversationId: target }
    routeRef.current = next; selectedRef.current = target; setRoute(next)
  }, [snapshot.conversations])
  useEffect(() => { const trigger = detailTrigger.current; if (!panel && trigger?.scope === route.page && trigger.element?.isConnected) trigger.element.focus() }, [Boolean(panel), route.page])

  const refreshSnapshot = useCallback(async () => {
    if (!api) return
    const token = ++snapshotRequest.current, result = await api.request('snapshot', undefined)
    if (mounted.current && token === snapshotRequest.current) { setSnapshot(result); setSnapshotReady(true); setLoading(false) }
  }, [api])
  const updateAgentSnapshot = useCallback((agent: DigitalAgent) => {
    if (!mounted.current) return
    // An earlier whole-snapshot response must not roll back this committed employee.
    snapshotRequest.current++
    setSnapshot(current => {
      const existing = current.agents.find(item => item.id === agent.id)
      if (!existing || existing.configVersion >= agent.configVersion) return current
      return { ...current, agents: current.agents.map(item => item.id === agent.id ? agent : item) }
    })
  }, [])
  const updateGroupSnapshot = useCallback((group: Conversation) => {
    if (!mounted.current) return
    snapshotRequest.current++
    setSnapshot(current => {
      const existing = current.conversations.find(item => item.id === group.id)
      if (!existing || (existing.configVersion ?? 0) > (group.configVersion ?? 0)) return current
      return { ...current, conversations: current.conversations.map(item => item.id === group.id ? { ...item, title: group.title, agentIds: group.agentIds, sharedKnowledgeIds: group.sharedKnowledgeIds, memoryScope: group.memoryScope, memoryContextRef: group.memoryContextRef, teamSetup: group.teamSetup, mode: group.mode, configVersion: group.configVersion, updatedAt: group.updatedAt } : item) }
    })
  }, [])
  const clearConversationLocation = useCallback((id: string, removed: boolean) => {
    sourceNavigationEpochs.current.set(id, (sourceNavigationEpochs.current.get(id) ?? 0) + 1)
    viewLocations.current.delete(id); scrollPositions.current.delete(id)
    history.current = history.current.map(entry => entry.conversationId === id ? { ...entry, conversationId: removed ? null : id, focusMessage: undefined, focusApproval: undefined } : entry)
    if (selectedRef.current !== id) return
    detailRequest.current++; pagingFlight.current = 0; refreshAfterPaging.current = false; setPaging(false)
    setDetail(null); setDetailLoading(!removed)
    const next = { ...routeRef.current, conversationId: removed ? null : id, focusMessage: undefined, focusApproval: undefined }
    routeRef.current = next; selectedRef.current = next.conversationId; setRoute(next)
  }, [])
  const refreshDetail = useCallback(async (id: string, window?: ConversationView['messagePage'], isCurrent: () => boolean = () => true) => {
    if (!api || !mounted.current || selectedRef.current !== id || routeRef.current.page !== 'conversations' || clearingConversations.current.has(id) || cleanupRequests.current.has(id)) return
    if (pagingFlight.current) { refreshAfterPaging.current = true; return }
    const token = ++detailRequest.current, capture = liveMessages.current.begin(id), focus = routeRef.current.focusMessage
    const current = () => mounted.current && token === detailRequest.current && selectedRef.current === id && routeRef.current.page === 'conversations' && !clearingConversations.current.has(id) && !cleanupRequests.current.has(id) && isCurrent()
    try {
      let location = viewLocations.current.get(id) ?? { initialized: false }
      if (focus && location.focusRequestId !== focus.requestId) location = { initialized: true, messageId: focus.id, focusRequestId: focus.requestId }
      if (!location.initialized) {
        const reading = await api.request('getConversationReading', { conversationId: id })
        if (!current()) return
        location = { initialized: true, messageId: reading.anchor?.messageId, offset: reading.anchor?.offset }
      }
      viewLocations.current.set(id, location)
      // Refresh the loaded range around its center, not around the visible row:
      // recentering on the scroll anchor would evict the page the user just loaded.
      const loadedWindow = window ?? (detailRef.current?.conversation.id === id ? detailRef.current.messagePage : undefined)
      const aroundMessageId = location.messageId && loadedWindow?.conversationId === id && loadedWindow.items.some(item => item.messageId === location.messageId)
        ? loadedWindow.items[Math.floor((loadedWindow.items.length - 1) / 2)]?.messageId : location.messageId
      const limit = Math.min(READING_LIMITS.maxPage, Math.max(READING_LIMITS.page, loadedWindow?.items.length ?? 0))
      const result = await api.request('getConversationView', { conversationId: id, limit, aroundMessageId })
      if (!current()) return
      const anchor = viewLocations.current.get(id)?.messageId
      if (anchor && anchor !== aroundMessageId && !result.messagePage.items.some(item => item.messageId === anchor)) return
      let messagePage = result.messagePage
      for (const message of capture.messages.values()) messagePage = updateLiveMessage(messagePage, message, !location.messageId)
      const previous = detailRef.current
      const reading = previous?.conversation.id === id ? mergeReadingState(previous.reading, result.reading) : result.reading
      const updated = withMessagePage(result, messagePage, reading)
      materialDrafts.reconcile(id, result.materials ?? [])
      setDetail(updated); setDetailLoading(false); setPageEdges({ before: true, after: true })
      const last = updated.messages.filter(message => message.status === 'completed').at(-1)
      // An anchored reading window is not the conversation tail. Preserve the
      // latest list summary from the snapshot or live messages while browsing it.
      if (last && !aroundMessageId) {
        setPreviews(previous => ({ ...previous, [id]: `${last.senderName}：${last.content.slice(0,90)}` }))
        setMessageTimes(previous => ({ ...previous, [id]: previous[id] && previous[id] > last.createdAt ? previous[id] : last.createdAt }))
      }
      return true
    } catch (failure) { if (current()) { setDetail(null); setDetailLoading(false); toast.error(errorText(failure)) } }
    finally { liveMessages.current.finish(capture) }
  }, [api, materialDrafts.reconcile])
  const showLatestMessages = async (id: string, isCurrent: () => boolean) => {
    if (selectedRef.current !== id || routeRef.current.page !== 'conversations' || !isCurrent()) return false
    // A send starts a new reading window; older page responses must not restore it.
    detailRequest.current++; pagingFlight.current = 0; refreshAfterPaging.current = false; setPaging(false)
    viewLocations.current.set(id, { initialized: true, focusRequestId: routeRef.current.focusMessage?.requestId })
    return Boolean(await refreshDetail(id, undefined, isCurrent))
  }
  const [taskSessions, setTaskSessions] = useState<Record<string, Conversation | undefined>>({})
  const questionReplies = useChatQuestionReplies(api, {
    conversationId: selectedId ?? undefined, active: route.page === 'conversations' && !conversationSearchOpen,
    conversationIds: [...(route.page === 'conversations' && !conversationSearchOpen ? [selectedId, panel?.type === 'channels' ? panel.conversationId : undefined, ...Object.values(taskSessions).map(room => room?.id)] : [])].filter((id): id is string => Boolean(id)),
    onSubmitted: (message, target) => {
      const current = drafts.current.get(message.conversationId)
      if (current?.questionReply?.itemId === target.itemId && current.questionReply.questionMessageId === target.questionMessageId && (current.questionReply.occurrenceId ? current.questionReply.occurrenceId === target.occurrenceId : current.questionReply.revision === target.revision)) {
        if (draftContent(current) === message.content && !current.materials?.length && !current.mentionIds.length) drafts.current.delete(message.conversationId)
        else drafts.current.set(message.conversationId, { ...current, questionReply: undefined, replyId: undefined, replyExcerpt: undefined })
        bumpDrafts()
      }
      void refreshSnapshot().catch(failure => toast.error(`补充已提交，列表刷新未完成：${errorText(failure)}`))
      if (selectedRef.current === message.conversationId) void refreshDetail(message.conversationId)
    },
  })
  const artifactActions = useChatArtifacts(api, artifactPending, saveArtifactPending, (target, kind, input) => {
    if (kind === 'revision') {
      const revision = input as ArtifactRevisionInput, current = drafts.current.get(target.conversationId)
      if (current?.artifactRevision?.artifactId === revision.artifactId && current.artifactRevision.contentHash === revision.contentHash && current.artifactRevision.targetAgentId === revision.targetAgentId) {
        if (fileEditContent(draftContent(current), current.artifactRevision.annotation) === revision.content && !current.materials?.length && !current.mentionIds.length) drafts.current.delete(target.conversationId)
        else drafts.current.set(target.conversationId, { ...current, artifactRevision: undefined })
        bumpDrafts()
      }
    }
    if (selectedRef.current === target.conversationId) void refreshDetail(target.conversationId)
  }, (conversationId, artifactId) => {
    const key = readingSourceKey({ kind: 'artifact', conversationId, artifactId })
    setSourceChecks(previous => ({ ...previous, [key]: (previous[key] ?? 0) + 1 }))
  })
  useEffect(() => {
    mounted.current = true
    if (!api) { setLoading(false); return }
    const report = (e: unknown) => { if (mounted.current) { toast.error(errorText(e)); setLoading(false); setDetailLoading(false) } }
    void refreshSnapshot().catch(report)
    const schedule = () => { if (refreshTimer.current) return; refreshTimer.current = setTimeout(() => { refreshTimer.current = null; void refreshSnapshot().catch(report); if (selectedRef.current && routeRef.current.page === 'conversations') void refreshDetail(selectedRef.current, detailRef.current?.messagePage) }, 100) }
    const openAutomationNotice = () => { void api.request('getPendingAutomationNavigation', undefined).then(target => {
      if (target) return openAutomationResult(target)
    }).catch(report) }
    const unsubscribe = api.subscribe((event: AppEvent) => {
      if (event.type === 'desktop:lifecycle') { if (event.state.power === 'awake' && !event.state.locked) schedule(); return }
      if (event.type === 'workspace:show') { if (event.view !== 'preview') return; dispatchDetails({ type: 'open', target: { type: 'workspace', id: event.conversationId, employeeId: event.employeeId, view: event.view } }, 'conversations'); return }
      if (event.type === 'automation:history-deleted') { dispatchWorkspace({ type: 'remove-automation-occurrence', id: event.occurrenceId }); schedule(); return }
      if (event.type === 'automation:navigate') { openAutomationNotice(); return }
      if(event.type==='focus-conversation'){navigate(()=>applyRoute({page:'conversations',conversationId:event.conversationId,focusMessage:event.messageId?{id:event.messageId,requestId:crypto.randomUUID()}:undefined}));return}
      if (event.type === 'runtime-error') { toast.error(event.error); return }
      if (event.type === 'conversation:clearing') {
        clearingConversations.current.add(event.conversationId)
        if (selectedRef.current === event.conversationId) detailRequest.current++
        return
      }
      if (event.type === 'conversation:cleared' || event.type === 'conversation:deleted') {
        const id = event.conversationId
        clearingConversations.current.delete(id)
        dispatchWorkspace({ type: 'remove-workspace', id })
        clearArtifactPending(id)
        materialDrafts.invalidate(id)
        liveMessages.current.clear(id)
        clearRoomDrafts(id)
        clearConversationLocation(id, event.type === 'conversation:deleted' || Boolean(event.hidden))
        setPreviews(previous => ({ ...previous, [id]: '' })); setMessageTimes(previous => ({ ...previous, [id]: '' }))
        schedule(); return
      }
      if (event.type === 'changed') { if (!event.conversationId) skillUpdated(); schedule(); return }
      if (event.type !== 'message') return
      setMessageTimes(previous => { const id = event.message.conversationId, time = event.message.createdAt; return previous[id] && previous[id] >= time ? previous : { ...previous, [id]: time } })
      liveMessages.current.add(event.message)
      if (event.message.conversationId === selectedRef.current && routeRef.current.page === 'conversations') setDetail(previous => { if (!previous || previous.conversation.id !== event.message.conversationId) return previous; const messagePage = updateLiveMessage(previous.messagePage, event.message, !viewLocations.current.get(event.message.conversationId)?.messageId); return withMessagePage(previous, messagePage) })
      if (event.message.status !== 'streaming') {
        if (event.message.status === 'completed') setPreviews(previous => ({ ...previous, [event.message.conversationId]: `${event.message.senderName}：${event.message.content.slice(0,90)}` }))
        schedule()
      }
    })
    openAutomationNotice()
    return () => { mounted.current = false; liveMessages.current.clear(); unsubscribe(); if (refreshTimer.current) clearTimeout(refreshTimer.current); refreshTimer.current = null }
  }, [api, refreshSnapshot, refreshDetail, materialDrafts.invalidate, clearArtifactPending, clearConversationLocation])
  useEffect(() => {
    selectedRef.current = selectedId
    liveMessages.current.clear()
    pagingFlight.current = 0; refreshAfterPaging.current = false; setPaging(false)
    if (!selectedId) { setDetail(null); setDetailLoading(false); return }
    if (route.page !== 'conversations') { detailRequest.current++; setDetailLoading(false); return }
    setDetailLoading(true)
    void refreshDetail(selectedId)
  }, [selectedId, route.page, route.focusMessage?.requestId, route.focusApproval?.requestId, refreshDetail])
  useEffect(() => { try { localStorage.setItem('boai.v2.listWidth', String(listWidth)); localStorage.setItem('boai.v2.page', route.page); localStorage.removeItem('boai.v2.conversation') } catch { /* Preferences are optional. */ } }, [listWidth, route.page])
  useEffect(() => { if (api) void api.request('setUnsavedChanges', { dirty: anyDirty }).catch(e => toast.error(errorText(e))) }, [api, anyDirty])
  useEffect(() => {
    const key = (event: globalThis.KeyboardEvent) => { if (event.key === 'Escape' && !event.defaultPrevented && !event.composedPath().some(node => node instanceof Element && node.matches('[data-canvas-board], [role=dialog], [role=alertdialog], [role=menu], [data-slot=popover-content]')) && !userMenuOpen.current && !leaving && !creation && panel && !document.querySelector('[role=dialog], [role=alertdialog], [data-slot=popover-content][data-open], [data-slot=dropdown-menu-content][data-open]')) { const handle = tabHandles.current.get(detailTabs.activeKey!); if (activeTab?.detail) handle?.navigate(() => dispatchDetails({ type: 'back', key: activeTab.key })); else if (activeTab?.target.type === 'canvas') closeTab(activeTab.key); else handle?.close() } }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [panel, leaving, creation, detailTabs.activeKey, activeTab?.detail])
  const action = async (fn: () => Promise<void>) => { if (busyRef.current) return; busyRef.current = true; setBusy(true); try { await fn() } catch (e) { if (mounted.current) toast.error(errorText(e)) } finally { busyRef.current = false; if (mounted.current) setBusy(false) } }
  const applyRoute = (requested: Route, addHistory = true, navigated?: () => void) => {
    const target = snapshotRef.current.conversations.find(room => room.id === requested.conversationId)
    if (requested.page === 'conversations' && target?.groupWork) {
      const id = target.groupWork.groupId
      applyRoute({ page: 'conversations', conversationId: id }, addHistory, navigated)
      dispatchDetails({ type: 'open', target: { type: 'group-sessions', id, initialId: target.id, focusMessage: requested.focusMessage, focusApproval: requested.focusApproval } }, 'conversations')
      return
    }
    if (requested.page === 'conversations' && target?.purpose === 'channel-internal' && target.channelDiscussion) {
      const agentId = target.agentIds[0]!
      openPanel({ type: 'channels', id: agentId, conversationId: target.channelDiscussion.conversationId, requestId: crypto.randomUUID() }, 'conversations', undefined, () => {
        dispatchDetails({ type: 'open', withinKey: `conversations/channels:${agentId}`, target: { type: 'channel-discussion', id: target.id, agentId, requestId: crypto.randomUUID(), focusMessage: requested.focusMessage } }, 'conversations')
        if (routeRef.current.page !== 'conversations') applyRoute({ ...routeRef.current, page: 'conversations' }, addHistory)
        navigated?.()
      })
      return
    }
    if (requested.page === 'conversations' && target && isChannelConversation(target)) {
      const agentId = target.channel?.agentId ?? target.agentIds[0]
      if (agentId) openPanel({ type: 'channels', id: agentId, conversationId: target.id, requestId: crypto.randomUUID(), focusMessage: requested.focusMessage, focusApproval: requested.focusApproval }, 'conversations', undefined, () => {
        if (routeRef.current.page !== 'conversations') applyRoute({ ...routeRef.current, page: 'conversations' }, addHistory)
        navigated?.()
      })
      return
    }
    const next = requested
    if (addHistory && (next.page !== route.page || next.conversationId !== route.conversationId || next.coreDraft !== route.coreDraft || employeeChatDraftKey(next.employeeChatDraft) !== employeeChatDraftKey(route.employeeChatDraft))) { history.current = history.current.slice(0, historyIndex.current + 1); history.current.push(next); historyIndex.current++ }
    if (next.conversationId !== selectedRef.current || next.page !== routeRef.current.page || next.focusMessage?.requestId !== routeRef.current.focusMessage?.requestId || next.focusApproval?.requestId !== routeRef.current.focusApproval?.requestId) detailRequest.current++
    if (next.conversationId !== selectedRef.current) { selectedRef.current = next.conversationId; setDetail(null); setDetailLoading(Boolean(next.conversationId && next.page === 'conversations')) }
    routeRef.current = next
    if (next.page !== 'skills') { setFocusedSkill(undefined); setFocusedSource(undefined) }
    if (next.page !== 'settings') setLocalAgentTarget(undefined)
    if (panelRef.current?.type === 'employee-tasks' && next.page === 'conversations' && !isEmployeeTaskHost(target, panelRef.current.id)) dispatchDetails({ type: 'visibility', shown: false }, 'conversations')
    setRoute(next); setCreation(null); userMenuActions.current?.close(); navigated?.()
  }
  const goPage = (page: Page) => navigate(() => applyRoute({ ...route, page }))
  const openSettings = (tab: SettingsTab) => navigate(() => { setLocalAgentTarget(undefined); setSettingsSection(tab); applyRoute({ ...routeRef.current, page: 'settings' }) })
  const openUserProfile = () => openSettings('profile')
  const selectConversation = (id: string, _clearSearch = false, messageId?: string, current?: () => boolean, navigated?: () => void) => {
    let pending: Promise<void> | undefined
    navigate(() => {
      const open = () => { if (current && !current()) return; applyRoute({ page: 'conversations', conversationId: id, focusMessage: messageId ? { id: messageId, requestId: crypto.randomUUID() } : undefined }, true, navigated) }
      if (!snapshot.conversations.find(item => item.id === id)?.list?.hidden) { open(); return }
      if (api) pending = action(async () => { await api.request('updateConversationList', { id, action: 'show' }); await refreshSnapshot(); open() })
    })
    return pending
  }
  const openStorageConversation = (id: string) => {
    const origin = routeRef.current
    // A hidden conversation can finish restoring after the user leaves storage.
    const current = () => mounted.current && routeRef.current === origin
    void selectConversation(id, true, undefined, current, () => {
      setListShown(true)
      const room = snapshotRef.current.conversations.find(item => item.id === id)
      if (!room || isChannelConversation(room) || room.purpose === 'channel-internal') return
      const workspace = detailWorkspaces.conversations
      const tab = workspace?.tabs.find(item => item.key === workspace.activeKey)
      const type = (tab?.detail ?? tab?.target)?.type
      if (workspace?.shown && (type === 'agent' || type === 'group')) dispatchDetails({ type: 'visibility', shown: false }, 'conversations')
    })
  }
  const updateReading = (reading: ConversationReadingState) => setDetail(previous => previous?.conversation.id === reading.conversationId ? { ...previous, reading: mergeReadingState(previous.reading, reading) } : previous)
  const loadMessagePage = async (direction: 'before' | 'after') => {
    if (!api || pagingFlight.current || paging || routeRef.current.page !== 'conversations') return
    const previous = detailRef.current, id = selectedRef.current
    if (!previous || previous.conversation.id !== id || clearingConversations.current.has(id) || cleanupRequests.current.has(id)) return
    const cursor = direction === 'before' ? previous.messagePage.beforeCursor : previous.messagePage.afterCursor
    if (!cursor) return
    const token = ++detailRequest.current, capture = liveMessages.current.begin(id); pagingFlight.current = token; setPaging(true)
    let refreshedWindow = previous.messagePage
    try {
      const next = await api.request('getConversationView', { conversationId: previous.conversation.id, limit: READING_LIMITS.page, [direction]: cursor })
      if (!mounted.current || token !== detailRequest.current || selectedRef.current !== id || routeRef.current.page !== 'conversations' || clearingConversations.current.has(id) || cleanupRequests.current.has(id)) return
      if (!next.messagePage.items.length) { setPageEdges(value => ({ ...value, [direction]: false })); return }
      let messagePage = mergeMessagePages(previous.messagePage, next.messagePage, direction)
      for (const message of capture.messages.values()) messagePage = updateLiveMessage(messagePage, message, false)
      const anchorId = viewLocations.current.get(id)?.messageId
      if (anchorId && !messagePage.items.some(item => item.messageId === anchorId)) return
      const latestReading = detailRef.current?.conversation.id === id ? detailRef.current.reading : previous.reading
      refreshedWindow = messagePage
      setDetail(withMessagePage(next, messagePage, mergeReadingState(latestReading, next.reading))); setPageEdges({ before: true, after: true })
    } catch (failure) { if (mounted.current && token === detailRequest.current && selectedRef.current === id && routeRef.current.page === 'conversations' && !clearingConversations.current.has(id) && !cleanupRequests.current.has(id)) toast.error(errorText(failure)) }
    finally {
      liveMessages.current.finish(capture)
      if (token === pagingFlight.current) {
        pagingFlight.current = 0; setPaging(false)
        if (refreshAfterPaging.current) { refreshAfterPaging.current = false; void refreshDetail(id, refreshedWindow) }
      }
    }
  }
  const saveConversationTitle = async (id: string, title: string) => {
    if (!api) throw new Error('桌面连接暂不可用')
    await api.request('updateConversationList', { id, action: 'rename', title })
    await refreshSnapshot()
  }
  const changeConversationList = (change: ConversationListChange) => {
    const update = () => { if (!api) return; return action(async () => {
      if (change.action === 'hide') sourceNavigationEpochs.current.set(change.id, (sourceNavigationEpochs.current.get(change.id) ?? 0) + 1)
      await api.request('updateConversationList', change)
      if (change.action === 'hide') {
        history.current = history.current.map(entry => entry.conversationId === change.id ? { ...entry, conversationId: null, focusMessage: undefined, focusApproval: undefined } : entry)
        if (selectedRef.current === change.id) {
          applyRoute({ ...route, conversationId: null, focusMessage: undefined, focusApproval: undefined }, false)
        }
      }
      await refreshSnapshot()
    }) }
    if (change.action === 'hide') navigate(() => { void update() }); else return update()
  }
  const clearConversationHistory = async (id: string, hide: boolean) => {
    if (!api) throw new Error('桌面服务尚未就绪')
    if (cleanupRequests.current.has(id)) throw new Error('此会话正在清理，请等待当前操作完成')
    cleanupRequests.current.add(id)
    if (selectedRef.current === id) detailRequest.current++
    try { await api.request('clearConversationHistory', { id, hide }) }
    finally { cleanupRequests.current.delete(id) }
    clearingConversations.current.delete(id)
    clearConversationLocation(id, hide)
    materialDrafts.invalidate(id)
    liveMessages.current.clear(id)
    clearRoomDrafts(id)
    setPreviews(previous => ({ ...previous, [id]: '' }))
    setMessageTimes(previous => ({ ...previous, [id]: '' }))
    if (hide) {
      history.current = history.current.map(entry => entry.conversationId === id ? { ...entry, conversationId: null, focusMessage: undefined, focusApproval: undefined } : entry)
      if (selectedRef.current === id) {
        applyRoute({ ...route, conversationId: null, focusMessage: undefined, focusApproval: undefined }, false)
      }
    } else if (selectedRef.current === id) await refreshDetail(id)
    await refreshSnapshot().catch(failure => toast.error(`会话清理已完成，列表刷新未完成：${errorText(failure)}`))
  }
  const openEmployeeTask = (target: EmployeeTaskTarget, sourceCurrent: () => boolean = () => true, navigated?: () => void) => {
    if (!EMPLOYEE_TASK_BOARD_ENABLED) {
      if (!api || !sourceCurrent() || !target.taskId && !target.occurrenceId) return
      return api.request('getEmployeeTask', { employeeId: target.id, ...(target.taskId ? { id: target.taskId } : { occurrenceId: target.occurrenceId }) }).then(record => {
        if (!sourceCurrent()) return
        const id = record.task.sessionConversationId
        if (!id) throw new Error('原工作尚未建立会话')
        return selectConversation(id, true, target.focusMessage?.id, sourceCurrent, navigated)
      }).catch(error => { if (sourceCurrent()) toast.error(errorText(error)) })
    }
    let pending: Promise<void> | undefined
    navigate(() => {
      if (!api || !sourceCurrent()) return
      const origin = routeRef.current, token = ++taskNavigationRequest.current
      const current = () => mounted.current && sourceCurrent() && taskNavigationRequest.current === token && routeRef.current === origin
      pending = (async () => {
        const destination = await resolveEmployeeTaskDestination({ api, snapshot: snapshotRef.current, target, current, conversationId: origin.conversationId })
        if (!destination || !current()) return
        await refreshSnapshot()
        if (!current()) return
        applyRoute(destination.route, true, () => {
          dispatchDetails({ type: 'open', target: destination.target }, destination.scope)
          navigated?.()
        })
      })().catch(error => { if (current()) toast.error(errorText(error)) })
    })
    return pending
  }
  const openPanel = (next: Panel, scope: string = route.page, current?: () => boolean, navigated?: () => void, withinKey?: string) => {
    if (next.type === 'employee-tasks') return openEmployeeTask(next, current, navigated)
    if (!WORKSPACE_UI_ENABLED && (next.type === 'employee-workspace' || next.type === 'user-workspace')) return
    const trigger = document.activeElement as HTMLElement | null
    const replacingKey = withinKey ?? (next.type === 'channels' ? `${scope}/${detailTargetKey(next)}` : undefined)
    const commit = () => {
      if (current && !current()) return
      if (!panel) detailTrigger.current = { scope, element: trigger }
      dispatchDetails({ type: 'open', target: next, withinKey }, scope); userMenuActions.current?.close(); navigated?.()
    }
    navigate(() => {
      if (current && !current()) return
      const handle = replacingKey ? tabHandles.current.get(replacingKey) : undefined
      if (handle) handle.navigate(commit)
      else if (!withinKey) commit()
    })
  }
  const navigateExecutionMessage: import('@/components/detail-panel/execution-message-button').ExecutionMessageNavigation = (id, messageId, current, execution) => {
    if (execution.employeeTask) return openEmployeeTask({ type: 'employee-tasks', id: execution.employeeTask.employeeId, taskId: execution.employeeTask.taskId, requestId: crypto.randomUUID(), focusMessage: { id: messageId, requestId: crypto.randomUUID() } }, current)
    if (execution.occurrenceId) return selectConversation(id, true, messageId, current)
    return selectConversation(id, true, messageId, current, () => {
      openPanel({ type: 'trace', id: execution.conversationId, runId: execution.runId, agentId: execution.agentId, requestId: crypto.randomUUID() }, 'conversations', current)
    })
  }
  const openLocalSkill = (id: string) => navigate(() => {
    setSkillsSection('all'); setFocusedSkill({ id, requestId: crypto.randomUUID() }); applyRoute({ ...route, page: 'skills' })
  })
  const openCreation = (next: Creation) => navigate(() => { setCreation(next); userMenuActions.current?.close() })
  const createdConversation = async (result: Conversation) => { await refreshSnapshot(); saved(() => { applyRoute({ page: 'conversations', conversationId: result.id }) }) }
  const coreConversationStarted = (result: Conversation) => {
    setSnapshot(previous => ({ ...previous, conversations: previous.conversations.some(item => item.id === result.id) ? previous.conversations : [...previous.conversations, result] }))
    navigate(() => { applyRoute({ page: 'conversations', conversationId: result.id }) })
    void refreshSnapshot().catch(failure => toast.error(errorText(failure)))
  }
  const openEmployeeChatDraft = (employeeId: string, role: EmployeeChatDraft['role']) => navigate(() => {
    applyRoute({ page: 'conversations', conversationId: null, employeeChatDraft: { employeeId, role } })
    requestAnimationFrame(() => document.querySelector<HTMLElement>('.core-chat-start [aria-label="消息内容"]')?.focus())
  })
  const openGroupTopic = (room: Conversation) => {
    const group = snapshot.conversations.find(item => item.id === (room.groupTopicOf ?? room.id))
    if (!api || !group || busyRef.current) return
    const origin = routeRef.current
    void action(async () => {
      const count = snapshot.conversations.filter(item => item.groupTopicOf === group.id).length
      const topic = await api.request('createConversation', { kind: 'group', groupTopicOf: group.id,
        title: '新话题 ' + (count + 1), agentIds: group.agentIds })
      await refreshSnapshot()
      if (routeRef.current === origin) selectConversation(topic.id)
    })
  }
  const openEmployeeTopic = (agent: DigitalAgent) => openEmployeeChatDraft(agent.id, 'topic')
  const openCatalogResult = (kind: 'skill' | 'source' | 'resource', id: string, name?: string) => navigate(() => {
    if (kind === 'source') { const requestId = crypto.randomUUID(); setFocusedSource({ id, requestId }); setFocusedSkill(undefined); dispatchDetails({ type: 'open', target: { type: 'source', id, name: name ?? '数据源', requestId } }, 'skills') }
    else if (kind === 'resource') { setFocusedSource(undefined); setFocusedSkill(undefined); dispatchDetails({ type: 'open', target: { type: 'resource', id } }, 'skills') }
    else { setFocusedSource(undefined); setSkillsSection('all'); setFocusedSkill({ id, requestId: crypto.randomUUID() }) }
    skillUpdated(); applyRoute({ ...routeRef.current, page: 'skills' })
  })
  const openCatalogManagement = (kind: ManagementSkillId, item?: { id: string; name: string }) => navigate(() => {
    const core = snapshot.agents.find(isCoreAgent)
    if (!core) return
    if (coreConversationRequest.current) { toast.error('上一条消息的发送结果尚未确认，请先在会话中核对'); return }
    coreDraft.current = appendDraftReference(coreDraft.current, managementSkillReference(kind, core.id))
    if (item && !draftContent(coreDraft.current).includes(item.id)) {
      coreDraft.current = { ...coreDraft.current, text: [coreDraft.current.text, item.id].filter(Boolean).join('\n') }
    }
    setDraftVersion(value => value + 1)
    applyRoute({ page: 'conversations', conversationId: null, coreDraft: true })
    requestAnimationFrame(() => document.querySelector<HTMLElement>('.core-chat-start [aria-label="消息内容"]')?.focus())
  })
  const closeTab = (key: string, scope: string = route.page) => {
    const tab = allDetailTabs.find(item => item.key === key && item.scope === scope)
    if (tab?.target.type === 'canvas') {
      if (closingCanvases.current.has(key)) return
      const handle = canvasHandles.current.get(key)
      closingCanvases.current.add(key)
      void Promise.resolve(handle?.flush()).then(() => {
        if (!mounted.current) return
        setCanvasLocation(current => current?.key === key ? null : current)
        dispatchDetails({ type: 'close', key }, scope)
      }).catch(error => { if (mounted.current) toast.error(errorText(error)) }).finally(() => closingCanvases.current.delete(key))
      return
    }
    if (tab?.target.type === 'user-terminal') {
      if (!api || closingTerminals.current.has(tab.target.id)) return
      const terminal = tab.target
      closingTerminals.current.add(terminal.id)
      void closeWorkspaceTerminal(terminal.id, input => api.request('workspaceTerminal', input)).then(() => {
        if (mounted.current) dispatchDetails({ type: 'close', key, keepWorkspace: WORKSPACE_UI_ENABLED }, scope)
      }).catch(error => { if (mounted.current) toast.error(errorText(error)) }).finally(() => closingTerminals.current.delete(terminal.id))
      return
    }
    dispatchDetails({ type: 'close', key, keepWorkspace: WORKSPACE_UI_ENABLED }, scope)
  }
  const showWorkspaceTerminal = (terminal: TerminalInfo, scope: string = route.page) => openPanel({ type: 'user-terminal', id: terminal.id, employeeId: terminal.employeeId, conversationId: terminal.conversationId, name: terminal.title }, scope)
  const requestCloseTab = (key: string) => {
    if (allDetailTabs.some(tab => tab.key === key && tab.target.type === 'canvas')) { closeTab(key); return }
    if (tabDirty[key]) dispatchDetails({ type: 'select', key })
    tabHandles.current.get(key)?.close()
  }
  const openContact = (selection: ContactSelection) => navigate(() => {
    setContactSelection(selection)
    applyRoute({ ...route, page: 'contacts' })
  })
  const openModelSettings = (agent?: DigitalAgent, sourceCurrent: () => boolean = () => true) => {
    if (!api) return
    const origin = routeRef.current, backend = agent?.executionBackend
    const profileId = backend && backend.kind !== 'mastra-model' ? backend.profileId : undefined
    const current = () => mounted.current && routeRef.current === origin && sourceCurrent()
    navigate(() => {
      if (!current()) return
      if (!agent || !profileId) { setLocalAgentTarget(undefined); setSettingsSection('connections'); applyRoute({ ...origin, page: 'settings' }); return }
      void action(async () => {
        try {
          const profiles = await api.request('listLaunchProfiles', undefined)
          if (!current()) return
          const latest = snapshotRef.current.agents.find(item => item.id === agent.id)?.executionBackend
          if (!latest || latest.kind === 'mastra-model' || latest.kind !== backend?.kind || latest.profileId !== profileId) { toast.error('员工运行配置已变化，请重新打开。'); return }
          setLocalAgentTarget({ profileId, profiles, requestId: crypto.randomUUID() })
          setSettingsSection('connections'); applyRoute({ ...origin, page: 'settings' })
        } catch (failure) { if (current()) throw failure }
      })
    })
  }
  const openDirect = (agent: DigitalAgent) => {
    const core = isCoreAgent(agent)
    const existing = snapshotRef.current.conversations.find(room => (!core || !room.list?.hidden) && isEmployeeMainChat(room, agent.id))
    if (existing) { selectConversation(existing.id); return }
    if (core) { openEmployeeChatDraft(agent.id, 'main'); return }
    navigate(() => {
      if (!api) return
      const origin = routeRef.current
      void action(async () => {
        const room = await api.request('createConversation', { kind: 'direct', title: agent.name, agentIds: [agent.id], mode: 'natural' })
        if (room.list?.hidden) await api.request('updateConversationList', { id: room.id, action: 'show' })
        await refreshSnapshot()
        if (routeRef.current === origin) applyRoute({ page: 'conversations', conversationId: room.id })
      })
    })
  }
  const openChannels = (agent: DigitalAgent, id?: string) => {
    const rooms = channelConversations(snapshot.conversations, agent.id, messageTimes)
    const previous = detailTabs.tabs.find(tab => tab.target.type === 'channels' && tab.target.id === agent.id)?.target
    const target = rooms.find(room => room.id === id) ?? rooms.find(room => (room.channelUnreadCount ?? 0) > 0) ?? rooms.find(room => previous?.type === 'channels' && room.id === previous.conversationId) ?? rooms[0]
    openPanel({ type: 'channels', id: agent.id, conversationId: target?.id, requestId: crypto.randomUUID() })
  }
  const messageContact = (selection: ContactSelection) => {
    if (selection.kind === 'agent') { const agent = snapshot.agents.find(item => item.id === selection.id); if (agent) openDirect(agent) }
    else { selectConversation(selection.id, true) }
  }
  const employeeDraftKey = employeeChatDraftKey(route.employeeChatDraft)
  const draft = route.coreDraft ? coreDraft.current : employeeDraftKey ? employeeChatDrafts.current.get(employeeDraftKey) ?? EMPTY_DRAFT : selectedId ? drafts.current.get(selectedId) ?? EMPTY_DRAFT : EMPTY_DRAFT
  const setDraft = (value: ChatDraft) => {
    if (route.coreDraft) coreDraft.current = value
    else if (employeeDraftKey) employeeChatDrafts.current.set(employeeDraftKey, value)
    else if (selectedId) drafts.current.set(selectedId, value)
    else return
    setDraftVersion(version => version + 1)
  }
  const knowledgeComposerFor = (agentId: string) => {
    if (route.page !== 'conversations' || route.coreDraft || conversationSearchOpen || !currentDetail || !conversation || conversation.kind !== 'direct' || conversation.channel || conversation.purpose === 'channel-internal' || conversation.agentIds.length !== 1 || conversation.agentIds[0] !== agentId || busy || questionReplies.busy || draft.submission || draft.questionReply || draft.artifactRevision || draft.materialEdit) return undefined
    const agent = snapshot.agents.find(value => value.id === agentId)
    if (!agent?.active || agent.executionBackend?.kind === 'acp-local') return undefined
    const id = conversation.id
    return { id, add: (reference: import('@boai/shared/domain/composer-references').ComposerReference) => {
      if (routeRef.current.page !== 'conversations' || routeRef.current.coreDraft || selectedRef.current !== id || reference.agentId !== agentId) return
      const latest = drafts.current.get(id) ?? EMPTY_DRAFT
      if (latest.questionReply || latest.artifactRevision || latest.materialEdit) return
      drafts.current.set(id, appendDraftReference(latest, reference)); bumpDrafts()
      requestAnimationFrame(() => { if (routeRef.current.page === 'conversations' && selectedRef.current === id) document.querySelector<HTMLElement>('.conversation-stage [aria-label="消息内容"]')?.focus() })
    } }
  }
  const acceptMessage = async (id: string, submission: NonNullable<ChatDraft['submission']>) => {
    const current = drafts.current.get(id)
    if (current?.submission?.requestId === submission.requestId) {
      if (draftFingerprint(current) === submission.fingerprint) drafts.current.delete(id)
      else {
        const sentMaterials = new Set(submission.input.materialSelections?.map(material => material.id))
        drafts.current.set(id, { ...current, submission: undefined, materials: current.materials?.filter(item => !item.material || !sentMaterials.has(item.material.id)) })
      }
      persistMessageRequests()
      bumpDrafts()
    }
    const roomId = id.split('/worker/')[0]
    if (selectedRef.current === roomId) await refreshDetail(roomId)
    await refreshSnapshot()
  }
  const updateSubmission = (id: string, requestId: string, status: NonNullable<ChatDraft['submission']>['status']) => {
    const current = drafts.current.get(id)
    if (current?.submission?.requestId !== requestId) return
    drafts.current.set(id, { ...current, submission: { ...current.submission, status } }); persistMessageRequests(); bumpDrafts()
  }
  const send = (conversationId = selectedId, onDispatch?: () => void, steer?: import('@boai/shared/domain/execution').NativeSteeringTarget, selection?: SelectionMessage, worker?: DigitalAgent) => {
    const sendingDraft = conversationId ? drafts.current.get(workerDraftKey(conversationId, worker)) ?? EMPTY_DRAFT : draft
    const conversation = snapshot.conversations.find(room => room.id === conversationId) ?? Object.values(taskSessions).find(room => room?.id === conversationId)
    const text = draftContent(sendingDraft)
    if (!api || busyRef.current) return
    if (route.employeeChatDraft && employeeDraftKey && !conversationId) {
      const { employeeId, role } = route.employeeChatDraft
      if (!text && !sendingDraft.firstMessageFiles?.length) return
      void action(async () => {
        const request = { ...firstMessageRequest(employeeChatRequests.current.get(employeeDraftKey), sendingDraft, text), employeeId }
        employeeChatRequests.current.set(employeeDraftKey, request)
        const coreTopic = role === 'topic' && employeeId === CORE_AGENT_ID
        let id: string | null | undefined
        try {
          const { employeeId, files, ...input } = request
          id = await withFirstMessageUploads(api, files, async materialUploads => {
            if (coreTopic) return (await api.request('startCoreConversation', { ...input, materialUploads })).id
            if (role === 'topic') return (await api.request('startEmployeeTopic', { ...input, employeeId })).conversationId
            return (await api.request('sendEmployeeMessage', { ...input, employeeId, materialUploads })).conversationId
          })
        } catch (failure) {
          try {
            const receipt = { requestId: request.requestId }
            id = coreTopic ? (await api.request('getCoreConversationStart', receipt))?.id ?? null :
              (await api.request('getMessageReceipt', receipt))?.conversationId ?? null
          } catch { /* Keep the original request while its receipt is unknown. */ }
          if (!id) {
            if (id === null) employeeChatRequests.current.delete(employeeDraftKey)
            throw failure
          }
        }
        const conversationId = id
        const currentDraft = employeeChatDrafts.current.get(employeeDraftKey)
        if (currentDraft && draftContent(currentDraft) !== request.content) drafts.current.set(conversationId, { ...currentDraft, firstMessageFiles: undefined })
        employeeChatDrafts.current.delete(employeeDraftKey)
        employeeChatRequests.current.delete(employeeDraftKey)
        const admittedRoute = (entry: Route) => employeeChatDraftKey(entry.employeeChatDraft) === employeeDraftKey ? { ...entry, employeeChatDraft: undefined, conversationId } : entry
        history.current = history.current.map(admittedRoute)
        const next = admittedRoute(routeRef.current)
        if (next !== routeRef.current) applyRoute(next, false)
        setDraftVersion(value => value + 1)
        await refreshSnapshot()
      })
      return
    }
    if (route.coreDraft && !conversationId) {
      if (!text && !sendingDraft.firstMessageFiles?.length) return
      void action(async () => {
        const request = firstMessageRequest(coreConversationRequest.current, sendingDraft, text)
        coreConversationRequest.current = request
        let result: Conversation
        try {
          const { files, ...input } = request
          result = await withFirstMessageUploads(api, files, materialUploads => api.request('startCoreConversation', { ...input, materialUploads }))
        }
        catch (failure) {
          let accepted: Conversation | null | undefined
          try { accepted = await api.request('getCoreConversationStart', { requestId: request.requestId }) } catch { /* Preserve the request when its receipt cannot be checked. */ }
          if (!accepted) { if (accepted === null) coreConversationRequest.current = undefined; throw failure }
          result = accepted
        }
        if (draftContent(coreDraft.current) !== request.content) drafts.current.set(result.id, { ...coreDraft.current, firstMessageFiles: undefined })
        coreDraft.current = EMPTY_DRAFT; coreConversationRequest.current = undefined
        setSnapshot(previous => ({ ...previous, conversations: previous.conversations.some(item => item.id === result.id) ? previous.conversations : [...previous.conversations, result] }))
        history.current = history.current.map(entry => entry.coreDraft ? { ...entry, coreDraft: undefined, conversationId: result.id } : entry)
        setRoute(previous => previous.coreDraft ? { ...previous, coreDraft: undefined, conversationId: result.id } : previous)
        setDraftVersion(value => value + 1); await refreshSnapshot()
      })
      return
    }
    if (!conversationId) return
    const id = conversationId
    const matching = matchingMessageSubmission(sendingDraft, steer)
    const sent: ChatDraft = selection ? { text: selection.content, replyId: selection.messageId, replyExcerpt: selection.excerpt, mentionIds: [] } : { ...sendingDraft, submission: matching }
    const draftId = workerDraftKey(id, worker)
    const sentText = draftContent(sent)
    if (!sent.submission && sent.replyExcerpt && sentText.length + sent.replyExcerpt.length > 100_000) {
      toast.error('消息超过 10 万字，请缩短选文或正文。')
      return
    }
    const pendingQuestions = Object.values(questionReplies.values).filter(request => request.conversationId === id)
    if (sent.artifactRevision) {
      const target = sent.artifactRevision
      if (sent.submission || sent.questionReply || sent.materials?.length || sent.mentionIds.length || draftResourceReferences(sent).length) { toast.error('修改文件时请只发送修改要求，先移除材料和成员点名。'); return }
      if (!sentText) return
      if (pendingQuestions.length || Object.values(artifactPendingRef.current).some(value => value.conversationId === id && value.logicalArtifactId === target.logicalArtifactId && (value.revision || value.adoption || value.acceptance))) { toast.error('请先核对原请求结果，再提交这条修改要求。'); return }
      const member = snapshot.agents.find(agent => agent.id === target.targetAgentId && conversation?.agentIds.includes(agent.id))
      if (!artifactRevisionTarget(member, snapshot.connections)) { toast.error('请选择当前聊天中可执行的员工。'); return }
      if (artifactStorageError) { toast.error(artifactStorageError); return }
      onDispatch?.()
      void artifactActions.execute({ scope: 'conversations', conversationId: id, logicalArtifactId: target.logicalArtifactId }, 'revision', { conversationId: id, artifactId: target.artifactId, contentHash: target.contentHash, targetAgentId: target.targetAgentId, content: fileEditContent(sentText, target.annotation), requestId: crypto.randomUUID() })
      return
    }

    if (sent.questionReply) {
      if (sent.submission || sent.materials?.length || sent.mentionIds.length || draftResourceReferences(sent).length) { toast.error('回复原问题时请只发送补充正文；可取消问题关联后发送材料、提及或新的要求。'); return }
      if (!sentText) return
      if (questionReplies.storageError) { toast.error(questionReplies.storageError); return }
      if (pendingQuestions.some(request => request.itemId !== sent.questionReply!.itemId)) { toast.error('请先核对本聊天的原补充请求，再回复其他问题。'); return }
      void action(async () => { onDispatch?.(); await questionReplies.submit(sent.questionReply!, sentText) })
      return
    }
    if (sent.submission?.kind === 'external') {
      const request = sent.submission
      if (request.status === 'pending') return
      void action(async () => {
        updateSubmission(draftId, request.requestId, 'pending')
        onDispatch?.()
        try { await api.request('sendExternalTask', { conversationId: id, content: request.input.content, replyToMessageId: request.input.replyToMessageId, replyExcerpt: request.input.replyExcerpt, requestId: request.requestId }) }
        catch (failure) {
          updateSubmission(draftId, request.requestId, 'unknown')
          let receipt: Message | import('@boai/shared/domain').AutomationOccurrence | null | undefined
          try { receipt = await api.request('getExternalTaskReceipt', { conversationId: id, requestId: request.requestId }) } catch { /* Preserve the original identity while acceptance is unknown. */ }
          if (receipt) { await acceptMessage(draftId, request); return }
          if (receipt === null) updateSubmission(draftId, request.requestId, 'not_accepted')
          throw failure
        }
        await acceptMessage(draftId, request)
      })
      return
    }
    let submission = sent.submission
    if (submission?.status === 'pending') return
    if (!submission) {
      if (sent.materialEdit && (sent.questionReply || sent.artifactRevision || sent.materials?.length || sent.mentionIds.length || draftResourceReferences(sent).length || sent.browserReference || !artifactRevisionTarget(snapshot.agents.find(agent => agent.id === sent.materialEdit!.targetAgentId && conversation?.agentIds.includes(agent.id)), snapshot.connections))) { toast.error('请选择可执行的员工，并移除其他引用、材料和成员点名。'); return }
      const items = sent.materials ?? []
      if (!sentText && !items.length) return
      if (items.some(item => item.status !== 'ready' || item.material?.status !== 'ready' || item.busy)) { toast.error('请等待材料就绪；失败材料需要重试或移除后才能发送。'); return }
      if (items.reduce((total, item) => total + (item.material?.format === 'txt' || item.material?.format === 'markdown' ? item.material.characterCount ?? MATERIAL_LIMITS.messageCharacters + 1 : 0), 0) > MATERIAL_LIMITS.messageCharacters) { toast.error(`每条消息的材料正文最多 ${MATERIAL_LIMITS.messageCharacters} 字，请分批发送。`); return }
      if (items.length && sentText.length > MATERIAL_LIMITS.messageTextCharacters) { toast.error(`带材料消息的正文最多 ${MATERIAL_LIMITS.messageTextCharacters} 字，请拆分发送。`); return }
      submission = { ...(conversation?.employeeTaskId && !steer ? { kind: 'employee-task' as const } : {}), requestId: crypto.randomUUID(), status: 'pending', fingerprint: selection ? undefined : draftFingerprint(sent), input: { ...(steer ? { steer } : {}), ...(draftResourceReferences(sent).length ? { composerReferences: draftResourceReferences(sent) } : {}), ...(sent.channelReference ? { channelReference: sent.channelReference } : {}), ...(sent.browserReference ? {browserReference:{instanceId:sent.browserReference.instanceId,pageVersion:sent.browserReference.pageVersion}}:{}), ...(sent.materialEdit ? { materialReference: sent.materialEdit.reference } : {}), content: sent.materialEdit ? fileEditContent(sentText, sent.materialEdit.annotation) : sentText, mentionIds: sent.materialEdit ? [sent.materialEdit.targetAgentId] : worker && !sent.mentionIds.length ? [worker.id] : [...sent.mentionIds], replyToMessageId: sent.replyId, replyExcerpt: sent.replyExcerpt, materialSelections: items.length ? items.map(item => ({ id: item.material!.id, revision: item.material!.revision })) : undefined } }
      drafts.current.set(draftId, { ...sendingDraft, submission }); bumpDrafts()
      persistMessageRequests()
    }
    const request = submission
    void action(async () => {
      updateSubmission(draftId, request.requestId, 'pending')
      onDispatch?.()
      const assignment = !worker && groupAssignment(conversation, request, snapshot.agents)
      const accepted = async (initialId?: string) => {
        await acceptMessage(draftId, request)
        if (assignment && selectedRef.current === id && routeRef.current.page === 'conversations') {
          dispatchDetails({ type: 'open', target: { type: 'group-sessions', id, initialId } }, 'conversations')
        }
      }
      let initialId: string | undefined
      try {
        const receipt = assignment
          ? await api.request('startGroupWork', assignment)
          : await api.request(request.kind === 'employee-task' ? 'sendEmployeeTaskMessage' : 'sendMessage', { conversationId: id, requestId: request.requestId, ...request.input })
        if ('groupWorkSessionIds' in receipt) initialId = receipt.groupWorkSessionIds?.[0]
        if ('nativeSteering' in receipt && receipt.nativeSteering) {
          if (receipt.nativeSteering.delivery === 'submitted') toast.success('已补充到当前执行')
          else toast.error('补充接收结果未确认，请查看原消息；没有自动重发')
        }
      }
      catch (failure) {
        updateSubmission(draftId, request.requestId, 'unknown')
        let receipt: Message | import('@boai/shared/domain').AutomationOccurrence | null | undefined
        try { receipt = await api.request(request.kind === 'employee-task' ? 'getEmployeeTaskMessageReceipt' : 'getMessageReceipt', { requestId: request.requestId }) } catch { /* Preserve the frozen request while its receipt is unknown. */ }
        if (receipt) return accepted('groupWorkSessionIds' in receipt ? receipt.groupWorkSessionIds?.[0] : undefined)
        if (receipt === null) updateSubmission(draftId, request.requestId, 'not_accepted')
        throw failure
      }
      await accepted(initialId)
    })
  }
  const changeComposerAgent = async (agent: DigitalAgent, patch: ComposerAgentPatch): Promise<ComposerAgentSaveResult> => {
    if (!api || busyRef.current || dirtyRef.current || Object.values(tabDirty).some(Boolean)) return { status: 'not-submitted' }
    await api.request('setAgentChatModel', { id: agent.id, expectedConfigVersion: agent.configVersion, selection: patch })
    try { await refreshSnapshot() } catch (failure) { if (mounted.current) toast.error(`模型选择已保存，刷新失败：${errorText(failure)}`) }
    return { status: 'saved' }
  }
  const onOpenPath = (path: string) => { if (!api) return; void action(async () => { await api.request('openPath', { path }) }) }
  const previewMaterial = (material: ConversationMaterial, line?: number, scope = 'conversations', current?: () => boolean, navigated?: () => void, withinKey?: string) => openPanel({ type: 'material', id: material.id, conversationId: material.conversationId, name: material.name, revision: material.revision, line, requestId: crypto.randomUUID() }, scope, current, navigated, withinKey)
  const previewArtifact = (artifact: Artifact, conversationId: string, scope: string = route.page, current?: () => boolean, navigated?: () => void, withinKey?: string) => {
    if (!artifact.id) { toast.error('本版成果尚无可核对身份，请刷新后重试。'); return }
    openPanel({ type: 'artifact', id: artifact.id, logicalArtifactId: artifact.logicalArtifactId ?? artifact.id, conversationId, name: artifact.name, contentHash: artifact.contentHash ?? '', contentVersion: artifact.contentVersion, requestId: crypto.randomUUID() }, scope, current, navigated, withinKey)
  }
  const searchSourceUnavailable = (target: ConversationSearchTarget) => {
    const key = readingSourceKey(target); setSourceChecks(values => ({ ...values, [key]: (values[key] ?? 0) + 1 }))
    if (target.kind === 'message' && selectedRef.current === target.conversationId) void refreshDetail(target.conversationId)
  }
  const openSearchTarget = async (target: ConversationSearchTarget, current: () => boolean, navigated: () => void, withinKey?: string) => {
    if (!api || !current()) return
    const originPage = routeRef.current.page
    const visible = () => mounted.current && current() && routeRef.current.page === originPage && snapshotRef.current.conversations.some(item => item.id === target.conversationId && !item.list?.hidden)
    let pending: Promise<void> | undefined
    navigate(() => {
      pending = (async () => {
        if (!visible()) return
        const checked = await api.request('resolveConversationSearchTarget', target)
        if (!visible()) return
        if (!sameSearchTarget(target, checked.target) || checked.status !== 'available') throw new Error(checked.reason ?? '原检索对象已不可用，请重新搜索。')
        const metadata = await api.request('getConversationMetadata', { id: target.conversationId })
        if (!visible()) return
        if (metadata.conversation.id !== target.conversationId || metadata.conversation.list?.hidden) throw new Error('原会话已从列表移除，请重新搜索。')
        if (target.kind === 'conversation' || target.kind === 'message') {
          applyRoute({ page: 'conversations', conversationId: target.conversationId, focusMessage: target.kind === 'message' ? { id: target.messageId, requestId: crypto.randomUUID() } : undefined }, true, navigated); return
        }
        if (target.kind === 'material') {
          const preview = await api.request('getMaterialPreview', { id: target.materialId, expectedRevision: target.revision })
          if (!visible()) return
          if (preview.material.conversationId !== target.conversationId || target.contentHash && preview.material.contentHash !== target.contentHash) throw new Error('原材料版本已变化，请重新搜索。')
          previewMaterial(preview.material, undefined, originPage, visible, navigated, withinKey); return
        }
        const preview = await api.request('getArtifactPreview', { id: target.artifactId, expectedHash: target.contentHash })
        if (!visible()) return
        if (preview.artifact.conversationId !== target.conversationId || target.logicalArtifactId && preview.artifact.logicalArtifactId !== target.logicalArtifactId || target.contentVersion !== undefined && preview.artifact.contentVersion !== target.contentVersion) throw new Error('原成果版本已变化，请重新搜索。')
        previewArtifact(preview.artifact, target.conversationId, originPage, visible, navigated, withinKey)
      })()
      void pending.catch(failure => { if (visible()) { searchSourceUnavailable(target); toast.error(errorText(failure)) } })
    })
    await pending
  }
  const openSearchResult = (result: ConversationSearchResult, current: () => boolean, navigated: () => void) => openSearchTarget(result.target, current, navigated)
  const openFileSource = (target: ConversationFileTarget, sourceCurrent: () => boolean = () => true, withinKey?: string) => {
    const token = ++sourceNavigationRequest.current, origin = routeRef.current
    const sourceEpoch = sourceNavigationEpochs.current.get(target.conversationId) ?? 0
    const current = () => mounted.current && sourceCurrent() && (sourceNavigationEpochs.current.get(target.conversationId) ?? 0) === sourceEpoch && snapshotRef.current.conversations.some(item => item.id === target.conversationId && !item.list?.hidden) && sourceNavigationRequest.current === token && routeRef.current.page === origin.page && routeRef.current.conversationId === origin.conversationId
    const source: ConversationSearchTarget = { kind: 'message', conversationId: target.conversationId, messageId: target.messageId }
    void openSearchTarget(source, current, () => {}, withinKey).catch(() => { /* Source errors are shown by the guarded navigation. */ })
  }
  const previewConversationFile = (row: ConversationFileItem, sourceCurrent: () => boolean = () => true, withinKey?: string) => {
    const token = ++sourceNavigationRequest.current, origin = routeRef.current
    const sourceEpoch = sourceNavigationEpochs.current.get(row.conversationId) ?? 0, originPanel = panelRef.current
    const current = () => mounted.current && sourceCurrent() && (sourceNavigationEpochs.current.get(row.conversationId) ?? 0) === sourceEpoch && sourceNavigationRequest.current === token && routeRef.current.page === origin.page && routeRef.current.conversationId === origin.conversationId && panelRef.current === originPanel
    const target: ConversationSearchTarget = row.kind === 'material'
      ? { kind: 'material', conversationId: row.conversationId, materialId: row.id, revision: row.revision ?? 0, contentHash: row.contentHash }
      : { kind: 'artifact', conversationId: row.conversationId, artifactId: row.id, logicalArtifactId: row.logicalArtifactId, contentHash: row.contentHash ?? '', contentVersion: row.contentVersion }
    void openSearchTarget(target, current, () => {}, withinKey).catch(() => { /* Preview failures invalidate the original source. */ })
  }
  const roomTitle = (room: Conversation | undefined) => room && conversationDisplayTitle(room, snapshot.agents)
  const roomTitleById = (id?: string) => roomTitle(snapshot.conversations.find(room => room.id === id))
  const title = route.page === 'conversations' ? roomTitle(conversation) ?? '会话' : labels[route.page]
  const describePanel = (item: Panel) => {
    if (item.type === 'group-sessions') return { title: '员工会话', label: '员工会话', description: '员工会话', icon: <MessageCircle /> }
    const title = item.type === 'canvas' ? '画板' : item.type === 'employee-tasks' ? '任务' : item.type === 'employee-workspace' ? '工作区' : item.type === 'user-workspace' ? (item.view === 'start' ? '开始' : '授权目录') : item.type === 'user-terminal' ? '终端' : item.type === 'workspace' ? '网页预览' : item.type === 'knowledge' ? '知识资料' : item.type === 'files' ? '会话文件' : item.type === 'channel-discussion' ? '历史会话' : item.type === 'channel-publish' ? '发送到渠道' : item.type === 'channel-files' ? '会话文件' : item.type === 'channels' ? '渠道会话' : item.type === 'artifact' ? '成果预览' : item.type === 'material' ? '材料原文' : item.type === 'automation-editor' ? (item.id ? '编辑定时任务' : '新建定时任务') : item.type === 'agent' ? '数字员工' : item.type === 'group' ? (snapshot.conversations.some(room => room.id === item.id && isChannelConversation(room)) ? '渠道信息' : '群聊详情') : item.type === 'trace' || item.type === 'activity' || item.type === 'automation-occurrence' ? '执行过程' : item.type === 'prompt' ? '提示词详情' : item.type === 'source' ? '数据源详情' : item.type === 'local-skill' ? '技能详情' : item.type === 'resource' ? '资源详情' : item.type === 'marketplace' ? '商店详情' : '任务详情'
    const name = item.type === 'canvas' ? item.name : item.type === 'knowledge' ? `${snapshot.agents.find(agent => agent.id === item.id)?.name ?? '员工'} · 知识资料` : item.type === 'employee-tasks' ? `${snapshot.agents.find(agent => agent.id === item.id)?.name ?? '员工'} · 任务` : item.type === 'employee-workspace' ? `${snapshot.agents.find(agent => agent.id === item.id)?.name ?? '员工'} · 工作区` : item.type === 'user-terminal' ? item.name ?? '终端' : item.type === 'user-workspace' && item.view === 'files' ? `${snapshot.agents.find(agent => agent.id === item.employeeId)?.name ?? '员工'} · 授权目录` : item.type === 'files' ? `${item.owner === 'employee' ? snapshot.agents.find(agent => agent.id === item.id)?.name ?? '员工' : roomTitleById(item.id) ?? '会话'} · ${title}` : item.type === 'channels' ? `${snapshot.agents.find(a => a.id === item.id)?.name ?? '员工'}的渠道` : item.type === 'artifact' || item.type === 'material' ? item.name : item.type === 'automation-editor' ? item.name : item.type === 'marketplace' || item.type === 'local-skill' || item.type === 'source' || item.type === 'prompt' ? item.name : item.type === 'trace' ? '执行' : item.type === 'agent' ? snapshot.agents.find(a => a.id === item.id)?.name : item.type === 'group' ? roomTitleById(item.id) : item.type === 'resource' ? snapshot.resources.find(r => r.id === item.id)?.name : undefined
    const context = item.type === 'agent' || item.type === 'artifact' || item.type === 'material' ? roomTitleById(item.conversationId) : (item.type === 'activity' || item.type === 'trace') ? roomTitleById(item.id) : undefined
    const sameType = detailTabs.tabs.filter(tab => tab.target.type === item.type && (item.type !== 'agent' || (tab.target.type === 'agent' && tab.target.id === item.id))).length > 1
    const label = `${name ?? title}${sameType && context ? ` · ${context}` : ''}`
    const Icon = item.type === 'channels' ? MessageCircle : item.type === 'agent' ? Contact : item.type === 'group' ? Users : item.type === 'artifact' || item.type === 'material' || item.type === 'resource' || item.type === 'marketplace' || item.type === 'local-skill' || item.type === 'source' || item.type === 'prompt' || item.type === 'files' || item.type === 'knowledge' ? FileText : item.type === 'trace' || item.type === 'activity' || item.type === 'automation-occurrence' ? Workflow : Clock
    return { title, label, description: [title, name, context].filter(Boolean).join(' · '), icon: item.type === 'canvas' ? <span className="i-solar-palette-round-linear size-4" /> : item.type === 'employee-workspace' ? <span className="i-solar-folder-linear size-4" /> : item.type === 'user-terminal' ? <span className="i-carbon-terminal size-4" /> : item.type === 'user-workspace' ? <span className={item.view === 'start' ? 'i-solar-home-2-linear size-4' : 'i-solar-folder-linear size-4'} /> : <Icon /> }
  }
  const panelTitle = panel ? describePanel(panel).title : '详情'
  const showListToggle = route.page === 'conversations' || route.page === 'contacts' || route.page === 'schedules' || route.page === 'skills'
  const effectiveList = listShown
  const startListResize = (event: PointerEvent<HTMLDivElement>) => {
    event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId)
    setListResizing(true)
    const startX = event.clientX, initial = listWidth, target = event.currentTarget
    const move = (e: globalThis.PointerEvent) => setListWidth(Math.max(232, Math.min(360, initial + e.clientX - startX)))
    const end = () => { setListResizing(false); target.removeEventListener('pointermove', move); target.removeEventListener('pointerup', end); target.removeEventListener('pointercancel', end); target.removeEventListener('lostpointercapture', end) }
    target.addEventListener('pointermove', move); target.addEventListener('pointerup', end); target.addEventListener('pointercancel', end); target.addEventListener('lostpointercapture', end)
  }
  const resizeListKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home'].includes(event.key)) return
    event.preventDefault()
    if (event.key === 'Home') setListWidth(DEFAULT_LIST_WIDTH)
    else setListWidth(width => Math.max(232, Math.min(360, width + (event.key === 'ArrowRight' ? 1 : -1) * (event.shiftKey ? 40 : 10))))
  }
  const toggleDetails = () => {
    if (detailTabs.tabs.length) dispatchDetails({ type: 'visibility', shown: !detailTabs.shown })
    else if (conversation && route.page === 'conversations') openPanel({ type: 'user-workspace', id: conversation.id, view: 'start' })
    else if (route.page === 'schedules') openPanel({ type: 'schedule' })
  }
  const openSearch = () => { setSearchRequest({ requestId: crypto.randomUUID() }); setConversationSearchOpen(true) }
  const goBack = () => navigate(() => { if (historyIndex.current <= 0) return; historyIndex.current--; applyRoute(history.current[historyIndex.current]!, false) })
  const goForward = () => navigate(() => { if (historyIndex.current >= history.current.length - 1) return; historyIndex.current++; applyRoute(history.current[historyIndex.current]!, false) })
  const toggleList = () => setListShown(shown => !shown)
  useEffect(() => {
    const onShortcut = (event: globalThis.KeyboardEvent) => {
      if (!api || event.defaultPrevented || event.isComposing || event.repeat || shortcuts.store.getState().capturing || userMenuOpen.current || leaving || creation) return
      const shortcutSnapshot = shortcuts.store.getState().snapshot
      if (!shortcutSnapshot) return
      const shortcut = matchShortcut(event, shortcutSnapshot)
      if (!shortcut) return
      if (event.composedPath().some(node => node instanceof HTMLElement && (node.matches('[data-canvas-board], input, textarea, select, [role="textbox"], [role="combobox"], [aria-haspopup="listbox"], [data-slot="select-trigger"], [data-slot="combobox-trigger"]') || node.isContentEditable))) return
      const overlay = '[role="dialog"], [role="alertdialog"], [role="menu"], [data-slot="popover-content"], [data-slot="dropdown-menu-content"], [data-slot="select-content"], [data-slot="context-menu-content"]'
      if ([...document.querySelectorAll(overlay)].some(node => node.getClientRects().length > 0)) return
      if (shortcut === 'search') { event.preventDefault(); openSearch() }
      else if (shortcut === 'sidebar' && showListToggle) { event.preventDefault(); toggleList() }
      else if (shortcut === 'back' && historyIndex.current > 0) { event.preventDefault(); goBack() }
      else if (shortcut === 'forward' && historyIndex.current < history.current.length - 1) { event.preventDefault(); goForward() }
    }
    document.addEventListener('keydown', onShortcut)
    return () => document.removeEventListener('keydown', onShortcut)
  })
  const listResizer = <div className="resize-handle list-resizer" role="separator" tabIndex={0} aria-label={`调整${labels[route.page]}${route.page === 'settings' ? '分类' : '列表'}宽度`} aria-orientation="vertical" aria-valuemin={232} aria-valuemax={360} aria-valuenow={listWidth} onPointerDown={startListResize} onDoubleClick={() => setListWidth(DEFAULT_LIST_WIDTH)} onKeyDown={resizeListKey} />
  const renderChat = (window: Omit<ChannelChatWindow, 'detail'> & Pick<ChatViewProps, 'detail' | 'conversation' | 'loading' | 'onRetry'> & { sideChat?: { worker?: DigitalAgent } }, scope = 'conversations', withinKey?: string, headerActions?: ReactNode, taskTrace?: (message?: Message) => void, historyHeader?: ReactNode) => {
    const side = window.sideChat
    const source = window.conversation ?? window.detail?.conversation
    if (!source) return null
    const savedRoom = snapshot.conversations.find(room => room.id === source.id) ?? Object.values(taskSessions).find(room => room?.id === source.id)
    const room = savedRoom && (savedRoom.projectSelection?.revision ?? 0) >= (source.projectSelection?.revision ?? 0) ? savedRoom : source
    const showPanel = (target: Panel) => openPanel(target, scope, undefined, undefined, withinKey)
    const id = room.id, channel = isChannelConversation(room), internal = room.purpose === 'channel-internal'
    const owner = room.kind === 'group' || !room.agentIds[0] ? 'conversation' as const : 'employee' as const
    const ownerId = owner === 'employee' ? room.agentIds[0]! : id
    const employeeChat = !withinKey && !taskTrace && !channel && !internal && !room.employeeTaskId && room.kind === 'direct'
    const mainChat = employeeChat && isEmployeeMainChat(room, ownerId)
    const employee = employeeChat && (mainChat || room.employeeChat === 'topic')
      ? snapshot.agents.find(agent => agent.id === ownerId && agent.active && agent.executionBackend?.kind !== 'acp-local')
      : undefined
    const localGroup = !side && !withinKey && !taskTrace && !channel && !internal && room.kind === 'group' && !room.groupWork && room.purpose !== 'automation'
    const topicList = (localGroup || employeeChat && (mainChat || conversationSection(room) === 'topic')) &&
      <ConversationTopics key={id} conversation={room} conversations={snapshot.conversations} messageTimes={messageTimes} onSelect={selectConversation} />
    const topicAction = (localGroup || employee) && <Tooltip><TooltipTrigger render={<Button variant="ghost" size="icon-sm" aria-label="新话题" onClick={() => employee ? openEmployeeTopic(employee) : openGroupTopic(room)} />}><Plus /></TooltipTrigger><TooltipContent>新话题</TooltipContent></Tooltip>
    const worker = side?.worker
    const draftId = workerDraftKey(id, worker)
    const sideAction = localGroup && hasSideChat && <Tooltip><TooltipTrigger render={<Button variant="ghost" size="icon-sm" aria-label="员工会话"
      onClick={() => showPanel({ type: 'group-sessions', id })} />}><MessageCircle /></TooltipTrigger><TooltipContent>员工会话</TooltipContent></Tooltip>
    return <FloatingLayerScope active={window.pageActive}><ChatView key={worker?.id} {...window} groupWorker={worker}
      terminalMode={employeeChat && !side && !room.groupWork && room.agentIds.length === 1 ? terminalFor(ownerId) : undefined}
      detail={worker && window.detail ? groupEmployeeHistory(window.detail, worker.id) : window.detail} conversation={room} hideHeader={!!taskTrace || !!side} historyHeader={historyHeader} headerActions={headerActions ?? <>{sideAction}{topicList}{topicAction}</>} api={api!} snapshot={snapshot}
      onSendSelection={side || withinKey || scope !== 'conversations' ? undefined : (message, onDispatch) => send(id, onDispatch, undefined, message)}
      onPublish={channel ? message => {
        if (!message) return
        void action(async () => {
          const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify([message.id, message.conversationId, message.content, message.status])))
          const contentHash = Array.from(new Uint8Array(bytes), value => value.toString(16).padStart(2, '0')).join('')
          await api!.request('publishChannelReply', { conversationId: id, messageId: message.id, contentHash, requestId: `channel-reply:${message.id}:${contentHash}` })
          await refreshSnapshot()
        })
      } : undefined} onFiles={() => showPanel(channel || internal ? { type: 'channel-files', id } : { type: 'files', owner, id: ownerId })}
      onKnowledge={owner === 'employee' && !channel && !internal ? () => showPanel({ type: 'knowledge', id: ownerId }) : undefined}
      onEmployeeTask={EMPLOYEE_TASK_BOARD_ENABLED && isEmployeeTaskHost(room, room.agentIds[0]) ? taskId => showPanel({ type: 'employee-tasks', id: room.agentIds[0], taskId, requestId: crypto.randomUUID() }) : undefined}
      onCreateTask={EMPLOYEE_TASK_BOARD_ENABLED && isEmployeeTaskHost(room, room.agentIds[0]) ? message => {
        const origin = routeRef.current
        void action(async () => {
          const task = await api!.request('createEmployeeTask', { employeeId: room.agentIds[0], requestId: `message-task-${message.id}`, source: { conversationId: room.id, messageId: message.id } })
          if (routeRef.current === origin) showPanel({ type: 'employee-tasks', id: room.agentIds[0], taskId: task.id, requestId: crypto.randomUUID() })
        })
      } : undefined}
      onTasks={EMPLOYEE_TASK_BOARD_ENABLED && room.kind === 'direct' && room.purpose !== 'automation' && !channel && !internal && room.agentIds[0] ? occurrenceId => showPanel({ type: 'employee-tasks', id: room.agentIds[0], occurrenceId, requestId: crypto.randomUUID() }) : undefined}
      onChannels={room.kind === 'direct' && room.purpose !== 'automation' && !channel && !internal ? () => { const agent = snapshot.agents.find(agent => agent.id === room.agentIds[0]); if (agent) openChannels(agent) } : undefined}
      questionReplies={questionReplies} artifactActions={artifactActions}
      onOpenCatalog={openCatalogResult} onTeamGroup={(id, messageId) => selectConversation(id, true, messageId)} draft={drafts.current.get(draftId) ?? EMPTY_DRAFT} setDraft={value => { drafts.current.set(draftId, value); bumpDrafts() }} busy={busy} onSend={(onDispatch, steer) => send(id, onDispatch, steer, undefined, worker)}
      onDetails={() => {
        if (room.groupWork) { openContact({ kind: 'agent', id: room.agentIds[0] }); return }
        if (channel) { showPanel({ type: 'group', id }); return }
        openContact(room.kind === 'group' ? { kind: 'group', id: room.groupTopicOf ?? id } : { kind: 'agent', id: room.agentIds[0]! })
      }}
      onManageModels={agent => openContact(room.kind === 'group' && !room.groupWork && !channel ? { kind: 'group', id: room.groupTopicOf ?? id } : { kind: 'agent', id: agent.id })}
      onConfigureAgent={agent => openContact({ kind: 'agent', id: agent.id })} onProfile={openUserProfile}
      onEditTitle={setEditingTitle} onClear={clearConversationHistory}
      onTrace={taskTrace ?? (message => showPanel(room.purpose === 'automation' && room.occurrenceId ? { type: 'automation-occurrence', id: room.occurrenceId } : message?.automationPublication ? { type: 'automation-occurrence', id: message.automationPublication.occurrenceId } : { type: 'trace', requestId: crypto.randomUUID(), id, runId: message?.nativeSteering?.runId, messageId: message?.id, turnId: message?.turnId, agentId: message?.senderType === 'agent' ? message.senderId : undefined }))}
      onSettings={agent => { const originPanel = panelRef.current; openModelSettings(agent, () => !isChannelConversation(room) || panelRef.current === originPanel) }} onChangeAgent={changeComposerAgent} configurationLocked={anyDirty}
      onApprove={(approvalId, approved, always, allowSameKind) => { void action(async () => {
        try { await api!.request('approve', { id: approvalId, approved, always, allowSameKind }) }
        catch (error) {
          if (!snapshot.approvals.some(approval => approval.id === approvalId && (approval.kind === 'directory' || approval.commandDirectories?.length))) throw error
          const receipt = await api!.request('getDirectoryApprovalReceipt', { id: approvalId }).catch(() => null)
          if (receipt?.choice !== (!approved ? 'deny' : always ? 'employee' : 'run') || Boolean(receipt?.allowSameKind) !== Boolean(allowSameKind)) throw error
        }
        await refreshSnapshot(); if (selectedRef.current) await refreshDetail(selectedRef.current)
      }) }}
      onOpenPath={onOpenPath} onPreviewArtifact={artifact => previewArtifact(artifact, artifact.conversationId ?? id, scope, undefined, undefined, withinKey)} onAddMaterial={() => { void materialDrafts.choose(id) }} onDropMaterials={files => { void materialDrafts.drop(id, files) }} onPasteMaterials={files => { void materialDrafts.paste(id, files) }}
      onRemoveMaterial={item => { void materialDrafts.remove(id, item) }} onRetryMaterial={item => { void materialDrafts.retry(id, item) }} onPreviewMaterial={(material, line) => previewMaterial(material, line, scope, undefined, undefined, withinKey)} onKnowledgePreview={(citation, reference, agentId) => dispatchDetails({ type: 'open', withinKey, target: { type: 'resource', id: reference.resourceId, agentId, citation: { ...citation, requestId: crypto.randomUUID() } } }, scope)} /></FloatingLayerScope>
  }
  if (!api) return <div className="unavailable-page"><MessageCircle size={34}/><h1>请在桌面应用打开</h1><p>当前浏览器没有本地运行接口，无法访问员工、文件或模型。</p></div>
  const openAutomationResult = async (target: { occurrenceId: string; conversationId?: string; messageId?: string }) => {
    if (!mounted.current) return
    const origin = routeRef.current, current = () => mounted.current && routeRef.current === origin
    const occurrence = await api.request('getAutomationOccurrence', { id: target.occurrenceId })
    if (!current()) return
    const conversationId = target.conversationId ?? occurrence.conversationId
    const messageId = target.messageId ?? occurrence.messageId
    if (occurrence.taskId && occurrence.runIds[0]) {
      const location = await api.request('resolveExecutionMessage', { conversationId: occurrence.conversationId, runId: occurrence.runIds[0] })
      if (!current()) return
      if (location.employeeTask) {
        await openEmployeeTask({ type: 'employee-tasks', id: location.employeeTask.employeeId, taskId: location.employeeTask.taskId, requestId: crypto.randomUUID(), focusMessage: { id: messageId ?? location.messageId, requestId: crypto.randomUUID() } }, current)
        return
      }
    }
    navigate(() => {
      if (!current()) return
      if (conversationId && messageId) applyRoute({ page: 'conversations', conversationId, focusMessage: { id: messageId, requestId: crypto.randomUUID() } })
      else { setScheduleLocation({ kind: 'occurrence', id: target.occurrenceId, requestId: crypto.randomUUID() }); applyRoute({ ...routeRef.current, page: 'schedules' }) }
    })
  }
  const openNotification = (target: NotificationTarget) => {
    if (target.kind === 'app-update') openSettings('desktop')
    else if (target.kind === 'agent-update') openSettings('connections')
    else if (target.kind === 'employee-task') void Promise.resolve(openEmployeeTask({
      type: 'employee-tasks', id: target.employeeId, taskId: target.taskId, requestId: crypto.randomUUID(),
    })).catch(error => toast.error(errorText(error)))
    else void openAutomationResult(target).catch(error => toast.error(errorText(error)))
  }
  const headerActions = <>
    {(route.page === 'usage' || route.page === 'settings') && <MachineMeter api={api} openStorage={() => openSettings('storage')} />}
    {route.page === 'usage' && <div className="usage-toolbar" ref={setUsageToolbar} />}{canvasEnabled && route.page === 'conversations' && conversation?.agentIds.length === 1 && <CanvasMenu key={`${conversation.agentIds[0]}:${conversation.id}`} api={api} scope={{ employeeId: conversation.agentIds[0]!, conversationId: conversation.id }} onOpen={target => openPanel(target, 'conversations')} />}{route.page === 'conversations' && <HeaderBrowser api={api} />}<Dialog open={conversationSearchOpen} onOpenChange={setConversationSearchOpen}>
    {route.page !== 'usage' && <Tooltip><TooltipTrigger delay={500} render={<DialogTrigger render={<Button className="titlebar-no-drag" variant="ghost" size="icon-sm" aria-label="搜索会话内容" />} onClick={openSearch} />}><Search /></TooltipTrigger><TooltipContent side="bottom">搜索会话内容</TooltipContent></Tooltip>}
    {searchRequest && <ConversationSearch api={api} active={conversationSearchOpen} snapshot={snapshot} selectedId={selectedId} request={searchRequest} onOpen={(result, current) => openSearchResult(result, current, () => setConversationSearchOpen(false))} onUnavailable={searchSourceUnavailable} />}
  </Dialog></>
  return <DesktopNotificationProvider api={api} onOpen={openNotification}><GuardContext.Provider value={guard}><ScheduleNavigationContext.Provider value={id => { setScheduleLocation({ kind: 'definition', id }); applyRoute({ ...routeRef.current, page: 'schedules' }) }}><EmployeeResourceNavigation.Provider value={target => target.kind === 'web-search-settings' ? (() => { setSettingsSection('web-search'); applyRoute({ ...routeRef.current, page: 'settings' }) })() : target.kind === 'knowledge-files' ? openPanel({ type: 'knowledge', id: target.id }) : openCatalogResult(target.kind, target.id, target.name)}><EmployeeTasksNavigation.Provider value={id => openPanel({ type: 'employee-tasks', id, requestId: crypto.randomUUID() })}><EmployeeExecutionNavigation.Provider value={target => openPanel({ type: 'trace', id: target.conversationId, agentId: target.agentId, runId: target.runId, title: target.title })}><Tabs value={detailTabs.activeKey} onValueChange={value => { if (typeof value === 'string') { const task = detailTabs.tabs.find(tab => tab.key === value)?.target; if (task?.type === 'employee-tasks') void openEmployeeTask(task); else dispatchDetails({ type: 'select', key: value }) } }} className={`app-shell gap-0${effectiveList ? ' list-open' : ''}${skillsNavigation ? ' skills-navigation' : ''}`} data-page={route.page} data-detail-motion={animateDetail ? undefined : 'none'} data-panel-resizing={listResizing || detailLayout.resizing} style={{'--list-width':`${listWidth}px`,'--detail-width':`${detailLayout.width}px`} as CSSProperties}>
    <DesktopToolbar title={title} showTitle={route.page === 'usage'}
      /* 暂停顶栏的头像与名称玻璃标签。
      conversationIdentity={route.page === 'conversations' &&
        <ConversationIdentityTab
          key={route.employeeChatDraft?.employeeId ?? (route.coreDraft ? CORE_AGENT_ID : conversation?.id)}
          active={!conversationSearchOpen && !canvasCentered} conversation={conversation}
          draftEmployeeId={route.employeeChatDraft?.employeeId ?? (route.coreDraft ? CORE_AGENT_ID : undefined)}
          detail={currentDetail} agents={snapshot.agents} resources={snapshot.resources}
          onConfigureAgent={agent => openContact({ kind: 'agent', id: agent.id })} />}
      */
      browserAction={headerActions} detailHeader={panel && <DetailPanelHeader focusOnMount={animateDetail && !route.focusMessage && !route.focusApproval} tabs={detailTabs.tabs.map(tab => ({ key: tab.key, ...describePanel(tab.target), dirty: Boolean(tabDirty[tab.key]) }))} activeKey={detailTabs.activeKey} onClose={requestCloseTab} onOpenStart={WORKSPACE_UI_ENABLED && route.page === 'conversations' && conversation ? () => openPanel({ type: 'user-workspace', id: conversation.id, view: 'start' }, 'conversations') : undefined} onMove={(key, targetKey, placement) => dispatchDetails({ type: 'move', key, targetKey, placement })} />} showListToggle={showListToggle} listLabel={`显示或隐藏${labels[route.page]}列表`} listShown={listShown} detailOpen={detailOpen} canBack={historyIndex.current > 0} canForward={historyIndex.current < history.current.length - 1} detailDisabled={!detailTabs.tabs.length && !(conversation && route.page === 'conversations') && route.page !== 'schedules'} onBack={goBack} onForward={goForward} onToggleList={toggleList} onToggleDetails={toggleDetails} />
    <div className="app-body"><nav className="navigation-rail" aria-label="主导航"><div className="rail-top">{([
      {page:'conversations',icon:Home,label:'会话'},
      {page:'contacts',icon:Contact,label:'通讯录'},
      {page:'schedules',icon:Clock,label:'定时任务'},
    ] as const).map(item=><Button variant="ghost" size="content" className={`rail-item${route.page===item.page?' selected':''}`} key={item.page} aria-label={item.label} title={item.label} aria-current={route.page===item.page?'page':undefined} onClick={()=>goPage(item.page)}><item.icon size={16}/>{item.page==='conversations'&&snapshot.approvals.length>0&&<i className="attention-dot"/>}</Button>)}<SkillsNavigation page={route.page} onSkills={()=>goPage('skills')} /></div><div className="rail-bottom"><UsageRail api={api} active={route.page === 'usage'} openUsage={() => goPage('usage')} /><DropdownMenu actionsRef={userMenuActions} onOpenChange={open => { userMenuOpen.current = open }}>
      <DropdownMenuTrigger render={<Button variant={route.page === 'settings' ? 'secondary' : 'ghost'} size="icon-lg" className="rail-item" aria-current={route.page === 'settings' ? 'page' : undefined} aria-label="我的菜单" title="我" />}><UserAvatar profile={snapshot.userProfile} /></DropdownMenuTrigger>
      <DropdownMenuContent side="right" align="end" sideOffset={10} className="w-[224px] data-open:duration-250 data-closed:duration-150 motion-reduce:animate-none">
        <DropdownMenuItem className="user-menu-profile" aria-label="个人资料" onClick={openUserProfile}><UserAvatar profile={snapshot.userProfile} /><span><strong>{snapshot.userProfile?.displayName ?? '我'}</strong>{snapshot.userProfile?.username && <small>@{snapshot.userProfile.username}</small>}</span></DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          {personalSettingsShortcuts.map(item => <DropdownMenuItem key={item.id} onClick={() => openSettings(item.id)}><item.icon />{item.label}</DropdownMenuItem>)}
          <DropdownMenuSeparator />
          <DropdownMenuSub><DropdownMenuSubTrigger><Sliders />其他配置</DropdownMenuSubTrigger><DropdownMenuSubContent>{configurationSettingsShortcuts.map(item => <DropdownMenuItem key={item.id} onClick={() => openSettings(item.id)}><item.icon />{item.label}</DropdownMenuItem>)}</DropdownMenuSubContent></DropdownMenuSub>
        </DropdownMenuGroup>
        {import.meta.env.DEV && import.meta.env.VITE_BOAI_DESIGN_URL && <><DropdownMenuSeparator />
        <DropdownMenuItem render={<a href={import.meta.env.VITE_BOAI_DESIGN_URL} target="_blank" rel="noreferrer" />} title="在浏览器中打开"><BookOpen />设计系统</DropdownMenuItem>
        </>}
      </DropdownMenuContent>
    </DropdownMenu></div></nav>
    <div className={`content-frame${panel?' detail-open':''}${effectiveList?' list-open':''}`}>
      <div className="content-main">{artifactStorageError&&<Banner onClose={()=>setArtifactStorageError('')}>{artifactStorageError}</Banner>}
      {<FloatingLayerScope active={route.page === 'conversations'}><div className="conversation-layout" style={{ display: route.page === 'conversations' ? undefined : 'none' }}><PanelResize open={effectiveList} side="left" divider={listResizer}><aside className="conversation-list-container"><ConversationList mainDraftEmployeeId={route.employeeChatDraft?.role === "main" ? route.employeeChatDraft.employeeId : undefined} onOpenMain={openDirect} onCreateTopic={openEmployeeTopic} onConfigureAgent={agent => openContact({ kind: 'agent', id: agent.id })} onOpenChannels={openChannels} snapshot={snapshot}
        selectedId={selectedId} previews={previews} messageTimes={messageTimes} onSelect={selectConversation} onChange={changeConversationList} onEditTitle={setEditingTitle} onClear={clearConversationHistory} busy={busy} onCreate={type=>openCreation({type})}/></aside></PanelResize>
        <div className="conversation-stage"><div ref={setCanvasCenterHost} className="min-h-0 flex-1 flex-col" style={{ display: canvasCentered ? 'flex' : 'none' }} /><div className="min-h-0 flex-1 flex-col" style={{ display: canvasCentered ? 'none' : 'flex' }} inert={canvasCentered || undefined}>{route.coreDraft || route.employeeChatDraft ? <CoreChatStart terminalMode={terminalFor(route.employeeChatDraft?.employeeId ?? CORE_AGENT_ID)} employeeId={route.employeeChatDraft?.employeeId} topic={route.employeeChatDraft?.role === "topic"} pageActive={route.page === 'conversations' && !conversationSearchOpen && !canvasCentered} api={api} snapshot={snapshot} draft={draft} setDraft={setDraft} busy={busy} materialsLocked={busy} onSend={send} onSettings={openModelSettings} onConfigureAgent={agent => openContact({ kind: 'agent', id: agent.id })} onChangeAgent={changeComposerAgent} configurationLocked={anyDirty}/>:conversation?renderChat({ detail: currentDetail, conversation, loading: !currentDetail && (loading || detailLoading), onRetry: () => { setDetailLoading(true); void refreshDetail(conversation.id) }, pageActive: route.page === 'conversations' && !conversationSearchOpen && !canvasCentered,
          onReading: updateReading, onLocation: (messageId, following, offset) => { const id = conversation.id; viewLocations.current.set(id, { initialized: true, messageId: following ? undefined : messageId, offset, focusRequestId: viewLocations.current.get(id)?.focusRequestId }) },
          onPage: direction => void loadMessagePage(direction), onLatest: isCurrent => showLatestMessages(conversation.id, isCurrent), paging, pageEdges, restoreAnchor: viewLocations.current.get(conversation.id)?.messageId ? { messageId: viewLocations.current.get(conversation.id)!.messageId!, offset: viewLocations.current.get(conversation.id)?.offset } : undefined,
          focusMessage: route.focusMessage, focusApproval: route.focusApproval, scrollPosition: scrollPositions.current.get(conversation.id), onScrollPosition: position => scrollPositions.current.set(conversation.id, position),
         }):loading||detailLoading?<Loading>正在载入工作空间…</Loading>:<IllustratedEmpty kind="conversations" />}</div></div>
      </div></FloatingLayerScope>}
      {route.page==='contacts'&&<ContactsPage onConversation={(id, messageId) => selectConversation(id, true, messageId)} active={route.page === 'contacts'} onCreateTeam={() => openCreation({ type: 'team' })} api={api} snapshot={snapshot} selected={contactSelection} onSelect={setContactSelection} onMessage={messageContact} onCreate={type=>openCreation({type})} refresh={refreshSnapshot} onAgentSaved={updateAgentSnapshot} onGroupSaved={updateGroupSnapshot} sidebarShown={effectiveList} divider={listResizer} generation={panelGeneration} busy={busy}/>}
      {route.page==='skills'&&<CustomizationWorkspace sidebarShown={effectiveList} snapshot={snapshot} onEmployeeCreated={createdConversation} selectedPrompt={panel?.type === 'prompt' ? panel.id : undefined} onOpenPrompt={prompt => openPanel({ type: 'prompt', id: prompt.id, name: prompt.name, requestId: crypto.randomUUID() })} onCreatePrompt={() => openPanel({ type: 'prompt', id: crypto.randomUUID(), name: '新建提示词', requestId: crypto.randomUUID(), create: true })} onRemovePrompt={id => { for (const tab of allDetailTabs) if (tab.target.type === 'prompt' && tab.target.id === id) dispatchDetails({ type: 'close', key: tab.key }, tab.scope) }} onRemoveSource={id => { for (const tab of detailTabs.tabs) if (tab.target.type === 'source' && tab.target.id === id) dispatchDetails({ type: 'close', key: tab.key }) }} focusSource={focusedSource} selectedSource={panel?.type === 'source' ? panel.id : undefined} onOpenSource={source => openPanel({ type: 'source', id: source.id, name: source.name, requestId: crypto.randomUUID() })} onManage={openCatalogManagement} onOpenSkill={skill => openPanel({ type: 'local-skill', id: skill.id, name: skill.name, requestId: crypto.randomUUID() })} onOpenMarketplace={item => openPanel({ type: 'marketplace', provider: item.provider, id: item.id, name: item.name })} api={api} section={skillsSection} onSection={setSkillsSection} provider={skillProvider} onProvider={setSkillProvider} divider={listResizer} updates={skillUpdates} focusSkill={focusedSkill} revision={skillsRevision} />}
      {visited.current.has('schedules') && <SchedulePage api={api} snapshot={snapshot} active={route.page==='schedules'} sidebarShown={effectiveList} divider={listResizer} location={scheduleLocation} onLocation={setScheduleLocation} onCreateConversation={() => openCatalogManagement('automations')} onConversation={(id, messageId, navigated) => {
        const origin = routeRef.current
        void selectConversation(id, true, messageId, () => mounted.current && routeRef.current === origin, navigated)
      }}/>}
      {visited.current.has('settings') && <div style={{ display: route.page === 'settings' ? 'contents' : 'none' }}><SettingsPage onOpenEmployee={id => openContact({ kind: 'agent', id })} onOpenConversation={openStorageConversation} key={panelGeneration} divider={listResizer} tab={settingsSection} setTab={tab => { setLocalAgentTarget(undefined); setSettingsSection(tab) }} localAgentTarget={localAgentTarget} active={route.page === 'settings'} onOpenSkills={() => navigate(() => { setFocusedSource(undefined); setFocusedSkill(undefined); setSkillsSection('all'); applyRoute({ ...routeRef.current, page: 'skills' }) })} api={api} snapshot={snapshot} refresh={refreshSnapshot}/></div>}
      {route.page === 'usage' && <UsagePage api={api} agents={snapshot.agents} toolbar={usageToolbar} />}
      {route.page==='help'&&<HelpPage/>}
      </div>
      <DetailPanel title={panelTitle} hidden={!panel} layout={detailLayout}>
        {/* Keep content DOM order stable when only the header tabs move. */}
        {[...allDetailTabs].sort((a, b) => a.key.localeCompare(b.key)).map(tab => {
          const root = tab.target, target = tab.detail ?? root, active = tab.scope === route.page && detailTabs.shown && tab.key === detailTabs.activeKey
          const withinKey = root.type === 'channels' ? tab.key : undefined
          const showPanel = (next: Panel) => openPanel(next, tab.scope, undefined, undefined, withinKey)
          const closeView = () => withinKey ? dispatchDetails({ type: 'back', key: tab.key }, tab.scope) : closeTab(tab.key, tab.scope)
          const fileRoom = target.type === 'artifact' ? snapshot.conversations.find(room => room.id === target.conversationId) : undefined
          const fileChannelId = fileRoom?.channel ? fileRoom.id : fileRoom?.channelDiscussion?.conversationId
          const targetRoom = target.type === 'group' ? snapshot.conversations.find(room => room.id === target.id) : undefined
          const canvasPlacement = canvasLocation?.key === tab.key ? canvasLocation.placement : 'right'
          const content = <>
            {target.type === 'canvas' && <Suspense fallback={null}><CanvasWorkspace api={api} target={target} enabled={canvasEnabled} placement={canvasPlacement} centerHost={canvasCenterHost}
              active={canvasPlacement === 'right' ? active : route.page === tab.scope && target.conversationId === selectedId}
              ref={handle => { if (handle) canvasHandles.current.set(tab.key, handle); else canvasHandles.current.delete(tab.key) }}
              onPlacement={async placement => {
                if (canvasLocation && canvasLocation.key !== tab.key) await canvasHandles.current.get(canvasLocation.key)?.flush()
                if (placement === 'right') { setCanvasLocation(null); dispatchDetails({ type: 'select', key: tab.key }, tab.scope) }
                else { setCanvasLocation({ key: tab.key, placement }); dispatchDetails({ type: 'visibility', shown: false }, tab.scope) }
              }} /></Suspense>}
            {WORKSPACE_UI_ENABLED && target.type === 'employee-workspace' && snapshot.agents.find(agent => agent.id === target.id) && <WorkspaceFiles api={api} active={active} agent={snapshot.agents.find(agent => agent.id === target.id)!} location="workspace" />}
            {WORKSPACE_UI_ENABLED && target.type === 'user-workspace' && (target.view === 'start' || !target.employeeId ? <WorkspaceHome api={api} snapshot={snapshot} active={active} conversationId={target.id} employeeId={target.employeeId} onTasks={employeeId => openPanel({ type: 'employee-tasks', id: employeeId, requestId: crypto.randomUUID() }, tab.scope)} onKnowledge={employeeId => openPanel({ type: 'knowledge', id: employeeId }, tab.scope)} onTerminal={terminal => showWorkspaceTerminal(terminal, tab.scope)} /> : snapshot.agents.find(agent => agent.id === target.employeeId) && <WorkspaceFiles api={api} active={active} agent={snapshot.agents.find(agent => agent.id === target.employeeId)!} location="authorized" conversationId={target.id} onHome={() => openPanel({ type: 'user-workspace', id: target.id, employeeId: target.employeeId, view: 'start' }, tab.scope)} />)}
            {target.type === 'user-terminal' && <WorkspaceTerminal api={api} active={active} terminalId={target.id} />}
            {target.type === 'workspace' && target.view === 'preview' && <WorkspacePanel api={api} active={active} scope={{ employeeId: target.employeeId, conversationId: target.id }} />}
            {target.type === 'channel-publish' && <ChannelPublishPanel key={target.requestId} api={api} snapshot={snapshot} target={target} active={active} onBack={() => closeView()} />}
            {target.type === 'files' && <div className="conversation-panel-content">
              <ConversationFiles api={api} snapshot={snapshot} active={active} {...(target.owner === 'employee' ? { ownerAgentId: target.id } : { conversationId: target.id })} onPreview={(row, current) => previewConversationFile(row, current, withinKey)} onNavigate={(source, current) => openFileSource(source, current, withinKey)} />
            </div>}
            {target.type === 'knowledge' && <EmployeeKnowledge key={target.id} api={api} snapshot={snapshot} agentId={target.id} active={active} composer={active ? knowledgeComposerFor(target.id) : undefined} />}
            {target.type === 'channel-files' && <ConversationFiles api={api} snapshot={snapshot} active={active} conversationId={target.id} onPreview={(row, current) => previewConversationFile(row, current, withinKey)} onNavigate={(source, current) => openFileSource(source, current, withinKey)} />}
            {target.type === 'group-sessions' && conversation && conversation.id === target.id && <GroupSessions
              key={target.initialId ?? groupSessions[0]?.id ?? target.id} api={api} active={active} group={conversation} sessions={groupSessions}
              employees={snapshot.agents} workers={groupOwners}
              initialId={target.initialId} focusMessage={target.focusMessage} focusApproval={target.focusApproval}
              onMaterials={materialDrafts.reconcile} renderChat={(window, worker) => renderChat({ ...window, sideChat: { worker } }, tab.scope)} />}
            {target.type === 'channel-discussion' && snapshot.agents.find(agent => agent.id === target.agentId) && <ChannelsTab internal api={api} agent={snapshot.agents.find(agent => agent.id === target.agentId)!} target={{ type: 'channels', id: target.agentId, conversationId: target.id, requestId: target.requestId, focusMessage: target.focusMessage }} active={active} chatActive={!conversationSearchOpen} onMaterials={materialDrafts.reconcile}
              listProps={{ snapshot, selectedId: target.id, previews, messageTimes, busy, onSelect: () => {}, onChange: changeConversationList, onClear: clearConversationHistory, onEditTitle: setEditingTitle, onCreate: type => openCreation({ type }) }}
              renderChat={window => renderChat(window, tab.scope, withinKey)} />}
            {target.type === 'agent' && (snapshot.agents.find(a => a.id === target.id) ? <EmployeeDetail onConversation={(id, messageId) => selectConversation(id, true, messageId)} api={api} snapshot={snapshot} agent={snapshot.agents.find(a => a.id === target.id)!} conversationId={target.conversationId} configurationRequest={target.configurationRequest} active={active} scope={tab.scope} refresh={refreshSnapshot} onClose={() => closeView()} /> : <p className="empty-note">该员工已不存在。</p>)}
            {target.type === 'group' && (targetRoom ? isChannelConversation(targetRoom) ? <ChannelConversationInfo conversation={targetRoom} snapshot={snapshot} onOpenAgent={id => showPanel({ type: 'agent', id, conversationId: target.id })} /> : <GroupEditor api={api} snapshot={snapshot} conversation={targetRoom} onClose={() => closeView()} onSaved={async result => { await refreshSnapshot(); if (selectedRef.current === result.id) await refreshDetail(result.id) }} onDeleted={refreshSnapshot} /> : <p className="empty-note">该群聊已解散。</p>)}
            {target.type === 'artifact' && <ArtifactTab onPublish={fileChannelId ? artifact => showPanel({ type: 'channel-publish', id: fileChannelId, artifact: { id: artifact.id, conversationId: artifact.conversationId, contentHash: artifact.contentHash, name: artifact.name }, requestId: crypto.randomUUID() }) : undefined} sourceRevision={sourceChecks[readingSourceKey({ kind: 'artifact', conversationId: target.conversationId, artifactId: target.id })] ?? 0} api={api} conversationId={target.conversationId} id={target.id} logicalArtifactId={target.logicalArtifactId} contentHash={target.contentHash} expectedContentVersion={target.contentVersion} requestId={target.requestId} active={active} snapshot={snapshot} onVersion={artifact => previewArtifact(artifact, artifact.conversationId ?? target.conversationId, tab.scope, undefined, undefined, withinKey)} onPreviewMaterial={(material, line) => previewMaterial(material, line, tab.scope, undefined, undefined, withinKey)} onMessage={messageId => selectConversation(target.conversationId, true, messageId)} onExecution={artifact => showPanel({ type: 'trace', id: artifact.conversationId, messageId: artifact.sourceMessageId, agentId: artifact.ownerAgentId, requestId: crypto.randomUUID() })} onOpenPath={onOpenPath} />}
            {target.type === 'material' && <MaterialTab snapshot={snapshot} onResult={artifact => previewArtifact(artifact, artifact.conversationId ?? target.conversationId, tab.scope, undefined, undefined, withinKey)} sourceRevision={sourceChecks[readingSourceKey({ kind: 'material', conversationId: target.conversationId, materialId: target.id, revision: target.revision })] ?? 0} api={api} conversationId={target.conversationId} id={target.id} revision={target.revision} active={active} line={target.line} requestId={target.requestId} />}
            {(target.type === 'trace' || target.type === 'activity') && <TraceTab key={target.type === 'trace' && target.runId ? target.runId : target.id} runId={target.type === 'trace' ? target.runId : undefined} title={target.type === 'trace' ? target.title : undefined} onNavigateMessage={navigateExecutionMessage} api={api} conversationId={target.id} messageId={target.type === 'trace' ? target.messageId : undefined} agentId={target.type === 'trace' ? target.agentId : undefined} active={active} snapshot={snapshot} busy={busy} onStop={runId => { void action(async () => { await api.request('cancelRun', { conversationId: target.id, runId }); if (selectedRef.current === target.id) await refreshDetail(target.id) }) }} onRetry={id => { void action(async () => { await api.request('retryRun', { id, requestId: crypto.randomUUID() }); if (selectedRef.current === target.id) await refreshDetail(target.id) }) }} />}
            {target.type === 'resource' && (target.citation ? <KnowledgeCitationPane api={api} active={active} target={target.citation} /> : target.agentId && !snapshot.agents.find(agent => agent.id === target.agentId)?.knowledgeIds.includes(target.id) ? <p className="empty-note">该员工已移除此资料。</p> : snapshot.resources.find(r => r.id === target.id) ? snapshot.resources.find(r => r.id === target.id)?.knowledge || target.agentId ? <KnowledgePreviewPane api={api} resource={snapshot.resources.find(r => r.id === target.id)!} active={active} agentId={target.agentId} /> : <ResourceDetail api={api} resource={snapshot.resources.find(r => r.id === target.id)!} snapshot={snapshot} refresh={refreshSnapshot} onRemoved={() => closeView()} onAgent={agent => showPanel({ type: 'agent', id: agent.id })} /> : <p className="empty-note">该资源已被移除。</p>)}
            {target.type === 'prompt' && <PromptDetailPanel api={api} id={target.id} name={target.name} requestId={target.requestId} create={target.create} active={active} onManage={item => openCatalogManagement('prompts', item)} onSaved={value => dispatchDetails({ type: 'update', target: { type: 'prompt', id: value.id, name: value.name, requestId: crypto.randomUUID() } }, tab.scope)} onClose={closeView} />}
            {target.type === 'source' && <SourceDetailPanel api={api} id={target.id} name={target.name} requestId={target.requestId} active={active} onManage={item => openCatalogManagement('sources', item)} onRemoved={closeView} />}
            {target.type === 'local-skill' && <LocalSkillPanel api={api} id={target.id} requestId={target.requestId} revision={skillsRevision} active={active} updates={skillUpdates} />}
            {target.type === 'marketplace' && <SkillMarketplaceDetail active={active} api={api} provider={target.provider} id={target.id} refresh={async () => { await refreshSnapshot(); skillUpdated() }} onResource={openLocalSkill} />}
            {EMPLOYEE_TASK_BOARD_ENABLED && tab.scope === 'conversations' && target.type === 'employee-tasks' && <EmployeeTasksPanel key={target.id} api={api} snapshot={snapshot} employeeId={target.id} target={target} active={active}
              onMaterials={materialDrafts.reconcile}
              onContext={conversation => setTaskSessions(previous => previous[target.id]?.id === conversation?.id && (previous[target.id]?.projectSelection?.revision ?? 0) >= (conversation?.projectSelection?.revision ?? 0) ? previous : { ...previous, [target.id]: conversation })}
              renderChat={(window, onTrace, historyHeader) => renderChat(window, tab.scope, tab.key, undefined, onTrace, historyHeader)}
              onSource={(source, process) => {
                if (process) showPanel({ type: 'trace', id: source.conversationId, messageId: source.messageId, agentId: target.id, requestId: crypto.randomUUID() })
                else selectConversation(source.conversationId, true, source.messageId)
              }} />}
            {target.type === 'automation-occurrence' && <AutomationOccurrenceView onNavigateMessage={navigateExecutionMessage} api={api} snapshot={snapshot} id={target.id} active={active} />}
            {target.type === 'schedule' && <ScheduleDetail />}
            {target.type === 'automation-editor' && <AutomationEditorTab api={api} snapshot={snapshot} id={target.id} mode={target.mode} onClose={() => closeView()} onSaved={(value, created) => { setScheduleLocation({ kind: 'definition', id: value.id }); if (created) closeView(); else showPanel({ type: 'automation-editor', id: value.id, name: value.name }) }} />}
          </>
          return <DetailTabSession key={tab.key} tabKey={tab.key} active={active} ref={handle => { if (handle) tabHandles.current.set(tab.key, handle); else tabHandles.current.delete(tab.key) }} onClose={() => closeTab(tab.key, tab.scope)} onDirty={onTabDirty}>
            {root.type === 'channels' && (snapshot.agents.find(agent => agent.id === root.id) ? <ChannelsTab api={api} agent={snapshot.agents.find(agent => agent.id === root.id)!} target={root} active={active && !tab.detail} chatActive={!conversationSearchOpen} onMaterials={materialDrafts.reconcile}
              listProps={{ snapshot, selectedId: root.conversationId ?? null, previews, messageTimes, busy,
                onSelect: id => { openPanel({ ...root, conversationId: id, requestId: crypto.randomUUID(), focusMessage: undefined, focusApproval: undefined }, tab.scope) },
                onChange: changeConversationList, onClear: clearConversationHistory, onEditTitle: setEditingTitle, onCreate: type => openCreation({ type }),
              }} renderChat={(window, headerActions) => renderChat(window, tab.scope, tab.key, headerActions)} /> : <p className="empty-note">该员工已不存在。</p>)}
            {tab.detail ? <div className="channel-detail-view" key={detailTargetKey(target)}>
              <header className="channel-detail-header"><Button variant="ghost" size="icon-sm" aria-label="返回渠道聊天" onClick={() => tabHandles.current.get(tab.key)?.navigate(closeView)}><ArrowLeft /></Button><h2>{describePanel(target).title}</h2></header>
              <div className="channel-detail-body">{content}</div>
            </div> : content}
          </DetailTabSession>
        })}
      </DetailPanel>
      <GatewayImportDialog api={api} />
      {editingTitle && <ConversationTitleDialog conversation={editingTitle} busy={busy} onSave={saveConversationTitle} onClose={() => setEditingTitle(null)} />}
      {creation?.type==='agent'&&<CreateAgentDialog key={`agent-${panelGeneration}`} api={api} snapshot={snapshot} template={creation.template} onClose={()=>setCreation(null)} onCreated={createdConversation}/>}
      {creation?.type==='group'&&<CreateGroupDialog key={`group-${panelGeneration}`} api={api} snapshot={snapshot} onClose={()=>setCreation(null)} onCreated={createdConversation}/>}
      <TeamCreator open={creation?.type==='team'} api={api} snapshot={snapshot} onOpenChange={open=>{if(!open)setCreation(null)}} onStarted={coreConversationStarted} onConfigure={()=>{setSettingsSection('connections');goPage('settings')}}/>
      {confirmation}
    </div></div>
  </Tabs></EmployeeExecutionNavigation.Provider></EmployeeTasksNavigation.Provider></EmployeeResourceNavigation.Provider></ScheduleNavigationContext.Provider></GuardContext.Provider></DesktopNotificationProvider>
}
