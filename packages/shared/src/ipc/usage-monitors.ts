/*
 * [INPUT]: 应用数据盘、系统资源及服务商订阅周期。
 * [OUTPUT]: 主窗口可读取的资源和额度数据类型。
 * [POS]: 共享 IPC 类型。
 * [PROTOCOL]: 变化同步 Header 并检查所属目录 .folder.md。
 */
export interface MachineUsage {
  cpu: { percent: number | null; cores: number }
  memory: { used: number; total: number } | null
  disk: { used: number; total: number; free: number } | null
}

export interface PlanWindow {
  label: string
  remaining: number
  resetsAt: number | null // Unix milliseconds
}

export interface PlanUsage {
  id: string
  name: string
  provider: 'codex' | 'claude'
  windows: PlanWindow[]
  unavailable?: true
}
