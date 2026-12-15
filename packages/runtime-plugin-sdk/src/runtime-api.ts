/*
 * [OUTPUT]: 声明原生问题的私密输入和限定选项。
 * [INPUT]: Stored manifest identities, launch metadata and local ACP callbacks.
 * [OUTPUT]: Tool events may carry the current turn’s parent tool call ID.
 * [OUTPUT]: Data types only. Version is retained for previously exported manifests.
 * [POS]: Runtime declaration compatibility, no executable module API.
 * [PROTOCOL]: Update Header and .folder.md on changes.
 */
export const RUNTIME_API_VERSION = 2
export type RuntimeModelProtocol = 'chat' | 'responses' | 'messages'
export interface RuntimeModelSourceSupport { protocols: RuntimeModelProtocol[] }
/** Private launch parameters. Never persist in a profile/config or project it to UI/events. */
export interface RuntimeModelSource {
  protocol: RuntimeModelProtocol; baseUrl: string; modelId: string; apiKey: string
  model?: { name?: string; reasoning?: boolean; reasoningLevels?: string[]; contextWindow?: number; maxOutputTokens?: number; input?: string[] }
}
export type RuntimeSupport = 'supported' | 'unsupported' | 'unknown'
export type RuntimeCapabilities = Record<'chat' | 'resume' | 'images' | 'tools' | 'actions' | 'steer' | 'followUp', RuntimeSupport>
export interface RuntimeBinding { pluginId: string; providerId: string }
export interface RuntimePluginRef extends RuntimeBinding { packageHash: string; config?: Record<string, string | number | boolean> }
export interface RuntimeTool { name: string; description: string; inputSchema: Record<string, unknown> }
export type RuntimeContent = { type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string }
export interface RuntimeProbe { name: string; version: string; protocolVersion: number; capabilities: RuntimeCapabilities; modelSource?: RuntimeModelSourceSupport }
export interface RuntimeLaunch { executable: string; runtime?: 'node'; args: string[]; cwd: string; privateHome: string; modelId?: string; effort?: string; executionPermission?: 'read-only' | 'ask' | 'full-access'; config: Record<string, string | number | boolean> }
export interface RuntimeSessionInput { resumeRef?: string; instructions: string; tools: RuntimeTool[] }
export interface RuntimeSubmission { requestId: string; text: string; images: string[] }
export type RuntimeEvent =
  | { type: 'reasoning.started' }
  | { type: 'input.accepted'; requestId: string }
  | { type: 'action.resumed'; actionId: string }
  | { type: 'message.delta' | 'reasoning.delta'; id: string; delta: string }
  | { type: 'tool.started' | 'tool.updated' | 'tool.completed'; id: string; parentId?: string; name: string; input?: unknown; output?: unknown; failed?: boolean }
export interface RuntimeAction { id: string; kind: 'approval' | 'input'; title: string; detail: unknown; options: { id: string; label: string }[]; questions?: { id: string; question: string; isSecret?: boolean; optionsOnly?: boolean; options?: { label: string; description?: string }[] }[] }
export interface RuntimeServices {
  launch: RuntimeLaunch
  signal: AbortSignal
  emit(event: RuntimeEvent): void | Promise<void>
  tool(name: string, input: unknown, callId: string): Promise<{ content: RuntimeContent[]; isError?: boolean }>
  action(action: RuntimeAction): Promise<{ option?: string; answers?: Record<string, string[]> }>
}
