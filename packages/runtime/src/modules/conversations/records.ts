/*
 * [INPUT]: 已提交的消息、运行或成果，按主键写入。
 * [OUTPUT]: 主键表与会话索引，复用初始字节，首次读取时解析完整消息，列表仍从当前对象选择摘要。
 * [POS]: AppService 内存投影，不承担持久化或授权。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import type { Message } from '@boai/shared/domain'

export class ConversationRecords<T extends { conversationId: string }, V = T> extends Map<string, T> {
  protected readonly groups = new Map<string, { entries: Map<string, T>; ordered?: T[]; decoded?: V[] }>()

  constructor(protected readonly order?: (a: T, b: T) => number) { super() }

  forConversation(id: string) {
    return Array.from(this.groups.get(id)?.entries.values() ?? [])
  }

  override set(id: string, value: T) {
    const previous = super.get(id)
    if (previous && previous.conversationId !== value.conversationId) this.delete(id)
    let group = this.groups.get(value.conversationId)
    if (!group) this.groups.set(value.conversationId, group = { entries: new Map() })
    group.entries.set(id, value)
    if (group.ordered && this.order && !previous && this.order(group.ordered.at(-1)!, value) <= 0) group.ordered.push(value)
    else group.ordered = group.decoded = undefined
    return super.set(id, value)
  }

  override delete(id: string) {
    const previous = super.get(id)
    if (!previous) return false
    const group = this.groups.get(previous.conversationId)!
    group.entries.delete(id)
    group.ordered = group.decoded = undefined
    if (!group.entries.size) this.groups.delete(previous.conversationId)
    return super.delete(id)
  }

  override clear() {
    this.groups.clear()
    super.clear()
  }
}

// The bytes belong to the original read. Opening a room cannot observe later
// writes or keep a separate SQLite transaction open.
export class StoredMessage {
  constructor(readonly id: string, readonly conversationId: string, readonly sequence: number, private value: Buffer | Message) {}
  read() {
    if (Buffer.isBuffer(this.value)) {
      const message = JSON.parse(this.value.toString()) as Message
      if (message.id !== this.id || message.conversationId !== this.conversationId) throw new Error('消息正文与所属会话不一致')
      this.value = message
    }
    return this.value
  }
}

type Entry = Message | StoredMessage
const read = (entry: Entry) => entry instanceof StoredMessage ? entry.read() : entry

export class MessageRecords extends ConversationRecords<Entry, Message> {
  constructor() { super((a, b) => a.sequence - b.sequence) }

  override get(id: string) {
    const entry = super.get(id)
    return entry && read(entry)
  }

  override *values(): MapIterator<Message> {
    for (const entry of super.values()) yield read(entry)
  }

  private ordered(id: string) {
    const group = this.groups.get(id)
    if (!group) return []
    return group.ordered ??= this.forConversation(id).sort(this.order)
  }

  history(id: string): readonly Message[] {
    const group = this.groups.get(id)
    if (!group) return []
    const entries = group.ordered ?? this.ordered(id)
    const messages = group.decoded ??= entries.map(read)
    while (messages.length < entries.length) messages.push(read(entries[messages.length]))
    return messages
  }

  lastSequence(id: string) { return Math.max(0, this.ordered(id).at(-1)?.sequence ?? 0) }

  lastCompleted(id: string, sender?: Message['senderType']) {
    const messages = this.ordered(id)
    for (let i = messages.length - 1; i >= 0; i--) {
      const message = read(messages[i])
      if (message.status === 'completed' && (!sender || message.senderType === sender)) return message
    }
  }

  *heads() {
    for (const id of this.groups.keys()) {
      const latest = read(this.ordered(id).at(-1)!)
      // A streamed message may finish in place. Preserve stable order on sequence ties.
      if (latest.status !== 'completed') {
        const completed = this.lastCompleted(id)
        if (completed) yield completed
      }
      yield latest
    }
  }
}
