/*
 * [INPUT]: 员工当前头像、预览与缩略图素材、Dialog 标题、共享按钮和滚动容器。
 * [OUTPUT]: 在对话框左栏浏览或上传，右栏预览原始六态动画并确认选择。
 * [POS]: 员工头像 Dialog 的两栏内容，浏览状态在关闭后释放。
 * [PROTOCOL]: 修改时同步所属目录 .folder.md。
 */
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { avatarPresets, type AgentAvatar } from '@boai/shared/domain/avatars'
import { avatarMotionStates, type AvatarMotionState } from '@/assets/avatars'
import { Avatar, Banner } from '@/components/common'
import { useAvatarMotion } from '@/components/common/use-avatar-motion'
import { Check, Play, Square } from '@/components/icons'
import { Button } from '@/components/ui/button'
import { DialogTitle } from '@/components/ui/dialog'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import './employee-avatar-preview.css'

const stateLabels: Record<AvatarMotionState, string> = {
  idle: '空闲', thinking: '思考', working: '工作', waiting: '等待', blocked: '受阻', done: '完成',
}
const presets = avatarPresets.map(({ id, name }) => ({ id, name, avatar: { kind: 'preset' as const, id } }))

interface Props {
  current: AgentAvatar
  disabled: boolean
  error: string
  uploadInfo: ReactNode
  uploadAction: ReactNode
  onConfirm(change?: AgentAvatar): void
}

export function EmployeeAvatarPreview({ current, disabled, error, uploadInfo, uploadAction, onConfirm }: Props) {
  const currentId = current.kind === 'preset' ? current.id : 'uploaded'
  const choices = current.kind === 'image' ? [{ id: 'uploaded', name: '本地图片', avatar: current }, ...presets] : presets
  const [previewId, setPreviewId] = useState<string>()
  const [motion, setMotion] = useState<AvatarMotionState>('idle')
  const [playback, setPlayback] = useState<'auto' | 'play' | 'stop'>('auto')
  const canPlay = useAvatarMotion(playback === 'play')
  const playing = canPlay && playback !== 'stop'
  const applied = choices.find(item => item.id === currentId) ?? presets[0]!
  const choice = choices.find(item => item.id === previewId) ?? applied
  const animated = choice.avatar.kind === 'preset'
  const list = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    list.current?.querySelector('[aria-current="true"]')?.scrollIntoView?.({ block: 'nearest' })
  }, [currentId])

  const preview = <div className="employee-avatar-stage" role="img" aria-label={animated ? `${choice.name} · ${stateLabels[motion]}` : choice.name}>
    <Avatar name={choice.name} avatar={choice.avatar} resolution="preview" motion={animated && playing ? motion : undefined} />
  </div>

  return <div className="employee-avatar-browser">
    <div className="employee-avatar-list">
      <div className="employee-avatar-list-header">
        <DialogTitle>选择员工头像</DialogTitle>
        {uploadInfo}
      </div>
      <div className="employee-avatar-upload">{uploadAction}</div>
      <ScrollArea className="min-h-0 flex-1" viewportProps={{ ref: list, className: 'overscroll-contain' }}>
        <ToggleGroup orientation="vertical" value={[choice.id]} aria-label="员工头像列表" disabled={disabled}
          onValueChange={([id]) => { if (id) setPreviewId(id) }} className="employee-avatar-options">
          {choices.map(item => <ToggleGroupItem key={item.id} value={item.id} aria-label={item.name}
            aria-current={item.id === currentId || undefined} className="employee-avatar-option">
            <Avatar name={item.name} avatar={item.avatar} />
            <span className="truncate">{item.name}</span>
            {item.id === currentId && <Check aria-hidden="true" className="employee-avatar-check" />}
          </ToggleGroupItem>)}
        </ToggleGroup>
      </ScrollArea>
    </div>
    <section className="employee-avatar-detail" aria-label="头像预览">
      {animated ? <Tabs value={motion} className="employee-avatar-motion" onValueChange={value => {
        const next = avatarMotionStates.find(state => state === value)
        if (next) setMotion(next)
      }}>
        <TabsContent value={motion} className="flex min-h-0">{preview}</TabsContent>
        <div className="employee-avatar-controls">
          <TabsList activateOnFocus aria-label="动画状态" size="sm" className="employee-avatar-states">
            {avatarMotionStates.map(state => <TabsTrigger key={state} value={state}>{stateLabels[state]}</TabsTrigger>)}
          </TabsList>
          <Button type="button" variant="ghost" size="icon-sm" aria-label={playing ? '停止动画' : '播放动画'} title={playing ? '停止动画' : '播放动画'}
            onClick={() => setPlayback(playing ? 'stop' : 'play')}>{playing ? <Square /> : <Play />}</Button>
        </div>
      </Tabs> : preview}
      {error && <Banner>{error}</Banner>}
      <div className="employee-avatar-actions">
        <Button type="button" disabled={disabled} onClick={() => onConfirm(choice.id === currentId ? undefined : choice.avatar)}>使用此头像</Button>
      </div>
    </section>
  </div>
}
