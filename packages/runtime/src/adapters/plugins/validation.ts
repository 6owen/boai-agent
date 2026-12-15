/*
 * [OUTPUT]: 只接收布尔型的私密与选项限制标记。
 * [INPUT]: Verified program, model binding and ACP updates.
 * [OUTPUT]: Parent tool IDs have the same bounds as the child.
 * [OUTPUT]: Bounds at the product boundary, independent of transport.
 * [POS]: Validation for declaration-based ACP programs.
 * [PROTOCOL]: Update Header and .folder.md with schema changes.
 */
import { MODEL_ID_MAX_LENGTH, validModelId } from '@boai/shared/domain/model-id'
import { z } from 'zod'
const id = z.string().min(1).max(512)
const text = z.string().max(32 * 1024 * 1024)
export const eventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('reasoning.started') }).strict(),
  z.object({ type: z.literal('input.accepted'), requestId: id }).strict(),
  z.object({ type: z.literal('action.resumed'), actionId: id }).strict(),
  z.object({ type: z.enum(['message.delta', 'reasoning.delta']), id, delta: text }).strict(),
  z.object({ type: z.enum(['tool.started', 'tool.updated', 'tool.completed']), id, parentId: id.optional(), name: id, input: z.unknown().optional(), output: z.unknown().optional(), failed: z.boolean().optional() }).strict(),
])
export const actionSchema = z.object({ id, kind: z.enum(['approval', 'input']), title: z.string().max(4000), detail: z.unknown(), options: z.array(z.object({ id, label: z.string().max(4000) }).strict()).max(512), questions: z.array(z.object({ id, question: z.string().max(16000), isSecret: z.boolean().optional(), optionsOnly: z.boolean().optional(), options: z.array(z.object({ label: z.string().max(4000), description: z.string().max(16000).optional() }).strict()).max(512).optional() }).strict()).max(32).optional() }).strict()
export const launchSchema = z.object({ executable: z.string().min(1).max(8192), runtime: z.literal('node').optional(), args: z.array(z.string().max(4000)).max(32), cwd: z.string().min(1).max(8192), privateHome: z.string().min(1).max(8192), executionPermission: z.enum(['read-only', 'ask', 'full-access']).optional(), modelId: z.string().max(MODEL_ID_MAX_LENGTH).refine(value => validModelId(value, true)).optional(), effort: z.string().max(40).optional(), config: z.record(z.string(), z.union([z.string().max(4000), z.number().finite(), z.boolean()])) }).strict()
export const runtimeModelSourceSchema = z.object({ protocol: z.enum(['chat', 'responses', 'messages']), baseUrl: z.string().url().max(2000), modelId: z.string().max(MODEL_ID_MAX_LENGTH).refine(value => validModelId(value)), apiKey: z.string().min(1).max(16000), model: z.object({ name: z.string().max(1000).optional(), reasoning: z.boolean().optional(), reasoningLevels: z.array(z.string()).optional(), contextWindow: z.number().int().positive().optional(), maxOutputTokens: z.number().int().positive().optional(), input: z.array(z.string().max(100)).max(10).optional() }).strict().optional() }).strict()
