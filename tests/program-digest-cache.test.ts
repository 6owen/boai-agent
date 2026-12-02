/*
 * [INPUT]: 临时可执行文件与真实文件系统，记录内容读取次数。
 * [OUTPUT]: Claude 热核对复用未变文件的摘要，每次核对权限、大小与文件版本。
 * [POS]: 受管本机程序执行前的身份核对回归。
 */
import { chmodSync, mkdtempSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { inspectProgram } from '../packages/runtime/src/modules/backends/program'

const { recordRead } = vi.hoisted(() => ({ recordRead: vi.fn() }))
vi.mock('node:fs', async original => {
  const fs = await original<typeof import('node:fs')>()
  return {
    ...fs,
    readFileSync: (...args: Parameters<typeof fs.readFileSync>) => {
      const data = fs.readFileSync(...args)
      recordRead()
      return data
    },
  }
})

let root: string, file: string
const inspectCached = () => inspectProgram(file, 1024, 'unchanged')
beforeEach(() => {
  recordRead.mockReset()
  root = mkdtempSync(join(tmpdir(), 'boai-program-digest-'))
  file = join(root, 'claude')
  writeFileSync(file, '#!/usr/bin/env node\nold', { mode: 0o755 })
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

it('reuses only the digest of the checked file and keeps the limit and explicit re-inspection', () => {
  const initial = inspectCached()
  expect(initial.runtime).toBe('node')
  const reused = inspectCached()
  expect(reused).toEqual(initial)
  expect(recordRead).toHaveBeenCalledTimes(1)
  reused.hash = 'caller-owned'
  expect(inspectCached().hash).toBe(initial.hash)
  expect(() => inspectProgram(file, 1, 'unchanged')).toThrow('大小限制')
  expect(inspectProgram(file)).toEqual(initial)
  expect(recordRead).toHaveBeenCalledTimes(2)
})

it('detects same-sized edits and same-sized replacements with restored mtime', () => {
  const old = inspectCached()
  const { atime, mtime } = statSync(file)
  writeFileSync(file, '#!/usr/bin/env node\nnew')
  utimesSync(file, atime, mtime)
  const edited = inspectCached()
  expect(edited.hash).not.toBe(old.hash)
  const other = join(root, 'replaced')
  writeFileSync(other, '#!/usr/bin/env node\nold', { mode: 0o755 })
  utimesSync(other, atime, mtime)
  renameSync(other, file)
  expect(inspectCached()).toEqual(old)
  expect(recordRead).toHaveBeenCalledTimes(3)
})

it.skipIf(process.platform === 'win32')('rejects a previously checked program when execute permission is revoked', () => {
  inspectCached()
  chmodSync(file, 0o600)
  expect(inspectCached).toThrow()
})

it('rejects replacement while reading and checks the new file afresh on retry', () => {
  const replacement = join(root, 'replacement')
  writeFileSync(replacement, '#!/usr/bin/env node\nnew', { mode: 0o755 })
  recordRead.mockImplementationOnce(() => renameSync(replacement, file))
  expect(inspectCached).toThrow('核对期间程序已变化')
  const current = inspectCached()
  expect(recordRead).toHaveBeenCalledTimes(2)
  expect(current.hash).toBe(inspectProgram(file).hash)
})
