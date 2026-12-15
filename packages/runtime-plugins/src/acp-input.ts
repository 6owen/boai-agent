/*
 * [INPUT]: Session-scoped ACP forms from the pinned Codex and Claude adapters.
 * [OUTPUT]: Employee questions and the original form's selected or custom answers.
 * [POS]: Native input only. Tool permissions stay on requestPermission.
 * [PROTOCOL]: Update Header and .folder.md with connector changes.
 */
import type { CreateACPToolOptions } from '@mastra/acp'
import type { RuntimeAction, RuntimeServices } from '@boai/runtime-plugin-sdk'

type Client = Parameters<NonNullable<CreateACPToolOptions['createClient']>>[0]
type Form = Extract<Parameters<NonNullable<Client['unstable_createElicitation']>>[0], { mode: 'form'; sessionId: string }>
type Question = { id: string; other?: string; isSecret?: boolean }

export async function requestAcpInput(services: RuntimeServices, request: Form, codex: boolean) {
  const cancel = { action: 'cancel' as const }
  const { toolCallId, requestedSchema: { properties = {} } } = request
  if (!toolCallId || services.signal.aborted) return cancel
  const meta = request._meta?.codex as { questions?: Question[] } | undefined
  const fields: Question[] = codex ? meta?.questions ?? [] : Object.keys(properties)
    .filter(id => /^question_\d+$/.test(id)).map(id => ({ id, other: id + '_custom' }))
  if (!Array.isArray(fields) || !fields.length || fields.length > 32) return cancel
  const seen = new Set<string>()
  const questions: NonNullable<RuntimeAction['questions']> = []
  for (const item of fields) {
    if (!item || typeof item.id !== 'string' || !item.id || seen.has(item.id) || !Object.hasOwn(properties, item.id)) return cancel
    const { id, other, isSecret } = item
    if (isSecret != null && typeof isSecret !== 'boolean') return cancel
    if (other != null && (typeof other !== 'string' || !Object.hasOwn(properties, other) || properties[other].type !== 'string')) return cancel
    seen.add(id)
    const field = properties[id]
    if (field.type !== 'string' && field.type !== 'array') return cancel
    const choices = 'oneOf' in field ? field.oneOf : 'items' in field && 'anyOf' in field.items ? field.items.anyOf : []
    const options = (choices ?? []).map(choice => ({ label: choice.const, ...('description' in choice && typeof choice.description === 'string' ? { description: choice.description } : {}) }))
    if (!codex && !options.length) return cancel
    questions.push({ id, question: field.description || request.message, options, isSecret, ...(options.length && !other ? { optionsOnly: true } : {}) })
  }
  const { answers } = await services.action({
    id: toolCallId, kind: 'input', title: request.message, detail: { mode: request.mode }, options: [], questions,
  })
  if (!answers || services.signal.aborted) return cancel
  const content: Record<string, string | string[]> = Object.create(null)
  for (const [index, { id, other }] of fields.entries()) {
    const values = Object.hasOwn(answers, id) ? answers[id] : []
    if (!values.length) continue
    const options = questions[index].options
    const matches = (value: string) => !options?.length || options.some(option => option.label === value)
    const picks = values.filter(matches), custom = values.filter(value => !matches(value))
    const multi = properties[id].type === 'array'
    if ((!multi && picks.length > 1) || (custom.length && !other)) return cancel
    if (picks.length) content[id] = multi ? picks : picks[0]
    if (custom.length && other) content[other] = custom.join('\n')
  }
  if (!Object.keys(content).length || request.requestedSchema.required?.some(id => !Object.hasOwn(content, id))) return cancel
  await services.emit({ type: 'action.resumed', actionId: toolCallId })
  return { action: 'accept' as const, content }
}
