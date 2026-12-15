/*
 * [INPUT]: 可见的员工模型表单、本机 Agent 目录与表单的操作锁。
 * [OUTPUT]: 创建和编辑共用本机候选；明确选择并验证后才更新草稿。
 * [POS]: 员工本机 Agent 选择器。
 */
import { useEffect, useState } from 'react'
import type { LaunchProfile } from '@boai/shared/domain'
import type { DetectedLocalAgent } from '@boai/shared/domain/local-configs'
import type { DesktopApi } from '@boai/shared/ipc'
import { availableAgentCandidates } from '@/pages/settings/local-agent-catalog'

export function useEmployeeLocalAgents({ api, active, local, run, onVerified }: {
  api: DesktopApi
  active: boolean
  local: boolean
  run(action: () => Promise<void>): Promise<void>
  onVerified(profile: LaunchProfile): void
}) {
  const [profiles, setProfiles] = useState<LaunchProfile[]>()
  const [detected, setDetected] = useState<DetectedLocalAgent[]>([])
  const [profileError, setProfileError] = useState('')
  const [scanError, setScanError] = useState('')
  const [pendingId, setPendingId] = useState<string>()
  useEffect(() => {
    if (!active) return
    let current = true
    setProfileError('')
    setProfiles(undefined)
    void api.request('listLaunchProfiles', undefined).then(result => {
      if (current) setProfiles(result)
    }, () => { if (current) setProfileError('本机连接读取失败，请重新打开员工配置。') })
    return () => { current = false }
  }, [active, api])
  useEffect(() => {
    if (!active || !local) return
    let current = true
    setScanError('')
    setDetected([])
    void api.request('scanLocalAgents', undefined).then(result => {
      if (current) setDetected(result.agents ?? [])
    }, () => { if (current) setScanError('未能扫描本机程序，可在设置 → 服务商中重新扫描。') })
    return () => { current = false }
  }, [active, api, local])

  const candidates = profiles ? availableAgentCandidates(profiles, detected).filter(item => !item.disabled && item.availability === 'available') : []
  function select(item: DetectedLocalAgent | LaunchProfile) {
    void run(async () => {
      setPendingId('candidateId' in item ? 'candidate:' + item.candidateId : item.id)
      try {
        let saved: LaunchProfile
        if ('candidateId' in item) {
          const found = await api.request('prepareDetectedLocalAgent', { candidateId: item.candidateId, global: true })
          const draft = { ...found, hostAccessAcknowledged: true } as const
          await api.request('testLaunchProfileDraft', draft)
          saved = await api.request('saveLaunchProfile', draft)
        } else {
          saved = await api.request('testLaunchProfile', { id: item.id })
        }
        setProfiles(previous => [...(previous ?? []).filter(profile => profile.id !== saved.id), saved])
        if (!saved.verified) throw new Error('该配置尚不可用，请重新核对。')
        onVerified(saved)
      } finally { setPendingId(undefined) }
    })
  }
  return { profiles: (profiles ?? []).filter(profile => !profile.disabled), profileError: profileError || scanError, discovery: { candidates, pendingId, select } }
}
