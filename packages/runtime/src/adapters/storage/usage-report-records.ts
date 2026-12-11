/*
 * [INPUT]: 已保留的运行、冻结的连接配置、消息与旧回执。
 * [OUTPUT]: 一个 SQLite 读快照内的统计字段，不载入提示词、密钥或消息正文。
 * [POS]: 用量页的本地数据投影。
 */
import type { Client } from '@libsql/client'
import type { ReportRecords } from '../../modules/profile/usage-report'

export async function usageReportRecords(client: Client, start: string, end: string, agentId?: string): Promise<ReportRecords> {
  const scope = `SELECT id, value FROM records WHERE collection='runs'
    AND json_extract(value,'$.createdAt') >= ? AND json_extract(value,'$.createdAt') < ?
    ${agentId ? "AND json_extract(value,'$.agentId') = ?" : ''}`
  const args = agentId ? [start, end, agentId] : [start, end]
  const [runs, messages, receipts] = await client.batch([
    { sql: `WITH scope AS (${scope}) SELECT r.id, json_extract(r.value,'$.createdAt') AS date,
      json_extract(r.value,'$.finishedAt') AS finishedAt, json_extract(r.value,'$.backend.sessionId') AS sessionId,
      CASE WHEN json_extract(r.value,'$.backend.pluginId')='boai.runtime.pi' AND json_extract(r.value,'$.backend.providerId')='pi' THEN 'pi'
           WHEN json_extract(r.value,'$.backend.kind')='claude-local' THEN 'claude'
           WHEN json_extract(r.value,'$.backend.kind')='codex-local' THEN 'codex' END AS nativeKind,
      json_extract(s.value,'$.runtimeProfile.codexHome') AS codexHome, json_extract(s.value,'$.runtimeProfile.useExistingLogin') AS existingLogin,
      json_extract(r.value,'$.agentId') AS agentId, json_extract(r.value,'$.agentName') AS agentName,
      coalesce(json_extract(r.value,'$.backend.reportedModelId'), json_extract(r.value,'$.backend.selectedModelId'), nullif(json_extract(s.value,'$.agent.modelId'),''), json_extract(s.value,'$.connection.defaultModel')) AS model,
      json_extract(r.value,'$.conversationId') AS conversationId, json_extract(r.value,'$.usage') AS usage,
      CASE json_extract(r.value,'$.backend.kind')
        WHEN 'codex-local' THEN 'ChatGPT' WHEN 'claude-local' THEN 'Claude'
        WHEN 'runtime-plugin' THEN coalesce(
          CASE WHEN json_extract(r.value,'$.backend.modelSource.mode')='boai-connection'
            THEN coalesce(json_extract(s.value,'$.connection.providerPreset'), json_extract(s.value,'$.connection.name')) END,
          json_extract(s.value,'$.runtimeProfile.name'),json_extract(r.value,'$.backend.providerId'))
        WHEN 'acp-local' THEN coalesce(json_extract(s.value,'$.runtimeProfile.name'),'ACP')
        ELSE coalesce(json_extract(s.value,'$.connection.providerPreset'),
          CASE rtrim(json_extract(s.value,'$.connection.baseUrl'),'/') WHEN 'https://api.deepseek.com' THEN 'deepseek' WHEN 'https://api.deepseek.com/v1' THEN 'deepseek' END,
          json_extract(s.value,'$.connection.name')) END AS provider
      FROM scope r LEFT JOIN records s ON s.collection='snapshots' AND s.id=r.id`, args },
    { sql: `WITH scope AS (${scope}), linked(id) AS (
        SELECT json_extract(value,'$.triggerMessageId') FROM scope UNION SELECT json_extract(value,'$.messageId') FROM scope
      ) SELECT json_extract(m.value,'$.conversationId') AS conversationId, json_extract(m.value,'$.senderType') AS sender, COUNT(*) AS count
      FROM records m WHERE m.collection='messages' AND json_extract(m.value,'$.createdAt') >= ? AND json_extract(m.value,'$.createdAt') < ?
      AND ((json_extract(m.value,'$.senderType')='user' AND json_extract(m.value,'$.senderId')='user')
        OR (json_extract(m.value,'$.senderType')='agent' AND json_extract(m.value,'$.status')='completed'))
      ${agentId ? `AND (m.id IN (SELECT id FROM linked) OR (json_extract(m.value,'$.senderType')='agent' AND json_extract(m.value,'$.senderId')=?)
        OR (json_extract(m.value,'$.senderType')='user' AND EXISTS(SELECT 1 FROM records c WHERE c.collection='conversations'
          AND c.id=json_extract(m.value,'$.conversationId') AND json_extract(c.value,'$.kind')='direct'
          AND json_extract(c.value,'$.agentIds[0]')=?)))` : ''}
      GROUP BY conversationId, sender`, args: [...args, start, end, ...(agentId ? [agentId, agentId] : [])] },
    { sql: `WITH scope AS (${scope}), calls AS (
        SELECT p.id, json_extract(p.value,'$.runId') AS runId, coalesce(b.value,p.value) AS value,
        b.id IS NOT NULL AS budget FROM records p LEFT JOIN records b ON b.collection='budgetModelCalls' AND b.id=p.id
        WHERE p.collection='profileModelCalls'
        UNION ALL SELECT b.id, json_extract(b.value,'$.runId'), b.value, 1 FROM records b WHERE b.collection='budgetModelCalls'
        AND NOT EXISTS(SELECT 1 FROM records p WHERE p.collection='profileModelCalls' AND p.id=b.id)
      ) SELECT calls.runId, CASE WHEN (budget=0 OR json_extract(calls.value,'$.settledAt') IS NOT NULL)
        AND (json_extract(calls.value,'$.callUnit') IS NOT 'external-turn' OR json_extract(calls.value,'$.usageComplete')=1)
        THEN json_extract(calls.value,'$.usage') END AS usage FROM calls JOIN scope ON scope.id=calls.runId`, args },
  ], 'read')
  const usage = (value: unknown) => typeof value === 'string' ? JSON.parse(value) : null
  return {
    runs: runs!.rows.map(row => ({ id: String(row.id), date: String(row.date), conversationId: String(row.conversationId),
      agentId: String(row.agentId), agentName: typeof row.agentName === 'string' ? row.agentName : String(row.agentId),
      ...(typeof row.sessionId === 'string' && (row.nativeKind === 'pi' || row.nativeKind === 'claude' || row.nativeKind === 'codex')
        ? { native: { kind: row.nativeKind, sessionId: row.sessionId, finishedAt: typeof row.finishedAt === 'string' ? row.finishedAt : null,
          codexHome: typeof row.codexHome === 'string' ? row.codexHome : null, existingLogin: row.existingLogin !== 0 } } : {}),
      model: typeof row.model === 'string' ? row.model : null, provider: typeof row.provider === 'string' ? row.provider : null, usage: usage(row.usage) })),
    messages: messages!.rows.map(row => ({ conversationId: String(row.conversationId), sender: row.sender === 'user' ? 'user' : 'agent', count: Number(row.count) })),
    receipts: receipts!.rows.map(row => ({ runId: String(row.runId), usage: usage(row.usage) })),
  }
}
