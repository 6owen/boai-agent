/*
 * [INPUT]: 系统内存、CPU 计数和服务商额度样本。
 * [OUTPUT]: 计算边界、重置时间和去重断言。
 * [POS]: 用量读数单元测试。
 * [PROTOCOL]: 变化同步 Header 并检查所属目录 .folder.md。
 */
import { expect, it } from 'vitest'
import type { LaunchProfile } from '@boai/shared/domain/backends'
import { codexWindows, claudeWindows, quotaProfiles } from '../packages/runtime/src/modules/backends/plan-usage'
import { cpuPercent, macMemoryUsed } from '../apps/electron/src/main/machine-usage'

it('computes CPU utilization between compatible samples, including idle and fully busy', () => {
  const first = { cores: 8, total: 4000, idle: 2000 }
  expect(cpuPercent(first, { ...first, total: 4100, idle: 2027 })).toBe(73)
  expect(cpuPercent(first, { ...first, total: 4100, idle: 2100 })).toBe(0)
  expect(cpuPercent(first, { ...first, total: 4100 })).toBe(100)
  expect(cpuPercent(first, first)).toBeNull()
  expect(cpuPercent(first, { ...first, cores: 4, total: 4100 })).toBeNull()
})

it('uses the reported macOS page size and excludes purgeable memory', () => {
  const report = 'Mach Virtual Memory Statistics: (page size of 16384 bytes)\nAnonymous pages: 400.\nPages purgeable: 100.\nPages wired down: 80.\nPages occupied by compressor: 20.'
  expect(macMemoryUsed(report)).toBe(400 * 16384)
  expect(macMemoryUsed('')).toBeNaN()
})

it('preserves zero remaining, missing windows, units and renewal times', () => {
  const primary = { usedPercent: 24, windowDurationMins: 300, resetsAt: 2_000_000_000 }
  const secondary = { usedPercent: 100, windowDurationMins: 10080, resetsAt: null }
  const expected = [{ label: '5 小时', remaining: 76, resetsAt: 2_000_000_000_000 }, { label: '7 天', remaining: 0, resetsAt: null }]
  expect(codexWindows({ rateLimits: { primary, secondary } })).toEqual(expected)
  expect(codexWindows({ rateLimitsByLimitId: { codex: { primary, secondary } } })).toEqual(expected)
  expect(codexWindows({ rateLimits: { primary: { usedPercent: null } } })).toEqual([])
  expect(claudeWindows({ rate_limits: { five_hour: { utilization: 24, resets_at: new Date(2_000_000_000_000).toISOString() }, seven_day: { utilization: 100 } } })).toEqual(expected)
  expect(claudeWindows({ rate_limits_available: false, rate_limits: null })).toEqual([])
})

it('polls one active local subscription per login directory', () => {
  const profile: LaunchProfile = { name: 'Codex', id: 'p', protocol: 'codex-app-server', codexHome: '/accounts/one',
    useExistingLogin: true, args: [], executable: '/test/codex', executableHash: '', hostAccessAcknowledged: true, revision: 1 }
  const other = { ...profile, id: 'other', codexHome: '/accounts/two' }
  expect(quotaProfiles([profile, { ...profile, id: 'duplicate' }, other, { ...profile, disabled: true, codexHome: '/disabled' },
    { ...profile, protocol: 'claude-cli', useExistingLogin: false }, { ...profile, protocol: 'acp' }])).toEqual([profile, other])
})
