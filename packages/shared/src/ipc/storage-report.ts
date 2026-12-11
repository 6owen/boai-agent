/** On-demand usage of the managed BOAI data directory. All sizes are bytes. */
export interface StorageReport {
  scannedAt: string
  totalBytes: number
  freeBytes: number | null
  partial: boolean
  categories: { workspaces: number; database: number; runtimes: number; materials: number; other: number }
  employees: { id: string; bytes: number; files: number; conversations: number }[]
  conversations: { id: string; bytes: number; messages: number; files: number }[]
}

export interface StorageProcess { id: string; title: string; employeeId: string; conversationId: string }
