/* Read native generation receipts for retained BOAI sessions. Only metering fields leave this module. */
import { createReadStream } from 'node:fs'
import { readdir } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { nativeRuntimeNamespace } from '@boai/shared/domain/backends'
import type { ModelMetricCall } from '@boai/shared/domain/profile'
import type { ReportRun } from './usage-report'

type NativeRun = ReportRun & { native: NonNullable<ReportRun['native']> }
type Reading = Pick<ModelMetricCall, 'usage' | 'model' | 'provider' | 'cacheReadTokens' | 'cacheWriteTokens'> & { usd?: number }
const piNamespace = nativeRuntimeNamespace({ kind: 'runtime-plugin', pluginId: 'boai.runtime.pi', providerId: 'pi', profileId: '' })
const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i
const segment = /^[a-z\d_-]{1,200}$/i
const object = (v: unknown): Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {}
const string = (v: unknown) => typeof v === 'string' ? v : undefined
const count = (v: unknown) => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : undefined

function tokens(input: unknown, output: unknown, cached: unknown, write: unknown, inclusive: boolean): Reading | undefined {
  const prompt = count(input), completion = count(output), cacheReadTokens = count(cached), cacheWriteTokens = count(write)
  if (prompt === undefined || completion === undefined) return
  const inputTokens = inclusive ? prompt : prompt + (cacheReadTokens ?? 0) + (cacheWriteTokens ?? 0)
  return { usage: { inputTokens, outputTokens: completion, totalTokens: inputTokens + completion }, cacheReadTokens, cacheWriteTokens }
}

/** The same native thread can span many BOAI runs. Read it once and attribute each request only within its run. */
async function readSession(file: string, runs: NativeRun[]) {
  const { kind, sessionId } = runs[0]!.native
  const calls = new Map<string, ModelMetricCall>()
  // Remember the first appearance even outside this report: a resumed session may replay a message.
  const owners = new Map<string, ReportRun | undefined>()
  const ordered = runs.map(run => ({ run, start: Date.parse(run.date), end: run.native.finishedAt ? Date.parse(run.native.finishedAt) : Date.now() }))
    .sort((a, b) => b.start - a.start)
  let verified = false, model: string | undefined, checkpoint: number | undefined, generation = 0
  const stream = createReadStream(file, { encoding: 'utf8' })
  try {
    for await (const line of createInterface({ input: stream, crlfDelay: Infinity })) {
      let row: Record<string, unknown>
      try { row = object(JSON.parse(line)) } catch { continue }
      const payload = object(row.payload), message = object(row.message), usage = object(message.usage)
      if (kind === 'pi' && row.type === 'session') { verified = row.id === sessionId; continue }
      if (kind === 'codex' && row.type === 'session_meta') { verified = payload.id === sessionId; continue }
      if (kind === 'claude' ? row.sessionId !== sessionId : !verified) continue
      let id: string | undefined, reading: Reading | undefined
      if (kind === 'codex') {
        if (row.type === 'turn_context') model = string(payload.model)
        if (row.type !== 'event_msg' || payload.type !== 'token_count') continue
        const info = object(payload.info), last = object(info.last_token_usage)
        // Codex may repeat the last usage on non-generation notifications, even in the next turn.
        const cumulative = count(object(info.total_token_usage).total_tokens)
        if (cumulative === undefined || cumulative === checkpoint) continue
        checkpoint = cumulative
        id = String(++generation)
        reading = tokens(last.input_tokens, last.output_tokens, last.cached_input_tokens, last.cache_write_input_tokens, true)
        if (reading) reading.model = model
      } else {
        if (message.role !== 'assistant' || message.model === '<synthetic>') continue
        if (kind === 'pi' && row.type === 'message') {
          id = string(row.id)
          reading = tokens(usage.input, usage.output, usage.cacheRead, usage.cacheWrite, false)
          if (reading) {
            const provider = string(message.provider)
            if (!provider?.startsWith('boai_gateway_')) reading.provider = provider
            const cost = object(usage.cost), total = cost.total
            // A zero calculated with Pi's default, unpriced model rates is not a reported free call.
            if (typeof total === 'number' && Number.isFinite(total) && (total > 0 || total === 0 && cost.totalFromProvider === true)) reading.usd = total
          }
        } else if (kind === 'claude' && row.type === 'assistant') {
          id = string(message.id)
          reading = tokens(usage.input_tokens, usage.output_tokens, usage.cache_read_input_tokens, usage.cache_creation_input_tokens, false)
        }
        if (reading) reading.model = string(message.model)
      }
      if (!id || !reading || typeof row.timestamp !== 'string') continue
      const timestamp = Date.parse(row.timestamp)
      if (!owners.has(id)) owners.set(id, ordered.find(interval => interval.start <= timestamp && timestamp <= interval.end)?.run)
      const run = owners.get(id)
      if (!run) continue
      const { usd, ...metric } = reading
      calls.set(id, { ...metric, id: sessionId + ':' + id, runId: run.id, conversationId: run.conversationId,
        startedAt: calls.get(id)?.startedAt ?? row.timestamp, phase: 'native', costs: usd === undefined ? [] : [{ currency: 'USD', amount: usd }], costComplete: usd !== undefined })
    }
  } catch (error) {
    if (!['ENOENT', 'ENOTDIR', 'EACCES', 'EPERM', 'EISDIR'].includes((error as NodeJS.ErrnoException).code ?? '')) throw error
    return undefined
  } finally { stream.destroy() }
  return [...calls.values()]
}

export async function nativeReportMetrics(dataRoot: string, runs: ReportRun[], home = homedir()) {
  const groups = new Map<string, NativeRun[]>()
  for (const run of runs) {
    if (!run.native || !uuid.test(run.native.sessionId) || !segment.test(run.agentId) || !segment.test(run.conversationId)) continue
    const key = JSON.stringify([run.agentId, run.conversationId, run.native.kind, run.native.sessionId])
    const batch = groups.get(key) ?? []
    batch.push({ ...run, native: run.native })
    groups.set(key, batch)
  }

  const directories = new Map<string, Awaited<ReturnType<typeof entries>>>()
  async function entries(dir: string) {
    try { return await readdir(dir, { withFileTypes: true }) } catch (error) {
      if (!['ENOENT', 'ENOTDIR', 'EACCES', 'EPERM'].includes((error as NodeJS.ErrnoException).code ?? '')) throw error
      return []
    }
  }
  async function list(dir: string) {
    const cached = directories.get(dir)
    if (cached) return cached
    const files = await entries(dir)
    directories.set(dir, files)
    return files
  }
  const result: ModelMetricCall[] = []
  for (const batch of groups.values()) {
    const { native, agentId, conversationId, date } = batch[0]!
    const { kind, sessionId } = native
    const base = join(dataRoot, 'agents', agentId, 'workspace', 'sessions', conversationId)
    if (kind === 'claude') {
      const projects = join(process.env.CLAUDE_CONFIG_DIR || join(home, '.claude'), 'projects')
      const expected = join(base, 'work').replace(/[^a-zA-Z0-9]/g, '-')
      // A selected employee project can change the transcript directory. Match the exact session filename.
      const dirs = [expected, ...(await list(projects)).filter(dir => dir.isDirectory() && dir.name !== expected).map(dir => dir.name)]
      for (const dir of dirs) {
        const file = join(projects, dir, sessionId + '.jsonl')
        const calls = await readSession(file, batch)
        if (calls) { result.push(...calls); break }
      }
    } else {
      let folders: string[]
      if (kind === 'pi') folders = [join(base, '.' + piNamespace + '-private', 'sessions')]
      else {
        const codexHome = native.existingLogin ? native.codexHome || process.env.CODEX_HOME || join(home, '.codex') : join(base, '.codex-private')
        // Codex's UUIDv7 creation date locates resumed threads even outside the report period.
        const created = sessionId[14] === '7' ? parseInt(sessionId.slice(0, 13).replace('-', ''), 16) : Date.parse(date)
        folders = [-1, 0, 1].map(offset => join(codexHome, 'sessions', ...new Date(created + offset * 86400000).toISOString().slice(0, 10).split('-')))
        folders.push(join(codexHome, 'archived_sessions'))
      }
      for (const dir of folders) {
        const suffix = (kind === 'pi' ? '_' : '-') + sessionId + '.jsonl'
        const file = (await list(dir)).find(entry => entry.isFile() && entry.name.endsWith(suffix))
        if (file) {
          const calls = await readSession(join(dir, file.name), batch)
          if (calls) result.push(...calls)
          break
        }
      }
    }
  }
  return result
}
