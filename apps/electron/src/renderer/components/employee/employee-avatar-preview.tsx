/*
 * [INPUT]: 员工当前头像、预览与缩略图素材、Dialog 标题、共享按钮和滚动容器。
 * [OUTPUT]: 上传后缓存并预览，确认后应用；本机图片可重新选用和删除；预设使用全局 Tabs 预览六态动画。
 * [POS]: 员工头像 Dialog 的两栏内容，浏览状态在关闭后释放。
 * [PROTOCOL]: 修改时同步所属目录 .folder.md。
 */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { avatarPresets, type AgentAvatar } from '@boai/shared/domain/avatars'
import { avatarMotionStates, type AvatarMotionState } from '@/assets/avatars'
import { Avatar, Banner, errorText } from '@/components/common'
import { useAvatarMotion } from '@/components/common/use-avatar-motion'
import { Check, Contact, Play, Square, Trash2, X } from '@/components/icons'
import { Button } from '@/components/ui/button'
import { DialogClose, DialogTitle } from '@/components/ui/dialog'
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '@/components/ui/resizable'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { listLocalAvatars, removeLocalAvatar, saveLocalAvatar, type LocalAvatar } from './local-avatar-library'
import './employee-avatar-preview.css'

const stateLabels: Record<AvatarMotionState, string> = {
  idle: '空闲', thinking: '思考', working: '工作', waiting: '等待', blocked: '受阻', done: '完成',
}
const presets = avatarPresets.map(({ id, name }) => ({ id, name, avatar: { kind: 'preset' as const, id } }))

export type AvatarUploadHandler = (dataUrl: string, fileName: string) => void | Promise<void>

interface Props {
  titleId: string
  current: AgentAvatar
  disabled: boolean
  error: string
  uploadInfo: ReactNode
  renderUpload(onUpload: AvatarUploadHandler): ReactNode
  onConfirm(change?: AgentAvatar): void
}

export function EmployeeAvatarPreview({ titleId, current, disabled, error, uploadInfo, renderUpload, onConfirm }: Props) {
  const [uploads, setUploads] = useState<LocalAvatar[]>()
  const [libraryError, setLibraryError] = useState('')
  const [removing, setRemoving] = useState(false)
  const currentImage = current.kind === 'image' ? current.dataUrl : undefined
  useEffect(() => {
    let live = true
    listLocalAvatars(currentImage).then(items => {
      if (live) setUploads(items)
    }).catch(cause => { if (live) setLibraryError('无法读取本地头像列表：' + errorText(cause)) })
    return () => { live = false }
  }, [currentImage])
  const localChoices = uploads?.map(({ id, name, dataUrl }) => ({ id, name, avatar: { kind: 'image' as const, dataUrl } }))
    ?? (current.kind === 'image' ? [{ id: 'current-image', name: '本地图片', avatar: current }] : [])
  const choices = [...localChoices, ...presets]
  const currentId = current.kind === 'preset' ? current.id : localChoices.find(item => item.avatar.dataUrl === currentImage)?.id
  const [previewId, setPreviewId] = useState<string>()
  const [motion, setMotion] = useState<AvatarMotionState>('idle')
  const [playback, setPlayback] = useState<'auto' | 'play' | 'stop'>('auto')
  const canPlay = useAvatarMotion(playback === 'play')
  const playing = canPlay && playback !== 'stop'
  const applied = choices.find(item => item.id === currentId)
  const choice = choices.find(item => item.id === previewId) ?? applied ?? presets[0]!
  const animated = choice.avatar.kind === 'preset'
  const list = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    list.current?.querySelector('[aria-current="true"]')?.scrollIntoView?.({ block: 'nearest' })
  }, [currentId])

  const previewUpload = async (dataUrl: string, fileName: string) => {
    const id = await saveLocalAvatar(dataUrl, fileName)
    const images = await listLocalAvatars(currentImage)
    setUploads(images)
    setLibraryError('')
    setPreviewId(id)
    list.current?.scrollTo?.({ top: 0 })
  }

  const remove = async () => {
    const id = choice.id
    setRemoving(true)
    setLibraryError('')
    try {
      await removeLocalAvatar(id)
      setUploads(items => items?.filter(item => item.id !== id))
      setPreviewId(undefined)
    } catch (cause) { setLibraryError('无法删除本地头像：' + errorText(cause)) }
    finally { setRemoving(false) }
  }

  const preview = <div className="employee-avatar-stage" role="img" aria-label={animated ? `${choice.name} · ${stateLabels[motion]}` : choice.name}>
    <Avatar name={choice.name} avatar={choice.avatar} resolution="preview" motion={animated && playing ? motion : undefined} />
  </div>

  return <ResizablePanelGroup orientation="horizontal" className="min-h-0 min-w-0 flex-1">
    <ResizablePanel defaultSize="190px" minSize="180px" maxSize="45%">
      <aside className="contact-manager-sidebar flex h-full min-w-0 flex-col overflow-hidden p-0" style={{ width: '100%' }} aria-labelledby={titleId}>
        <div className="shrink-0 px-[12px] pt-[22px]">
          <div className="contact-manager-sidebar-heading">
            <Contact />
            <DialogTitle id={titleId} className="text-[length:inherit] leading-[inherit]">选择员工头像</DialogTitle>
            {uploadInfo}
          </div>
        </div>
        <div className="flex shrink-0 items-center px-[12px]">{renderUpload(previewUpload)}</div>
        <ScrollArea className="min-h-0 flex-1 py-5" viewportProps={{ ref: list, className: 'overscroll-contain scroll-fade-y scroll-fade-6' }}>
          <div className="px-[12px]">
            <ToggleGroup orientation="vertical" value={[choice.id]} aria-label="员工头像列表" aria-busy={uploads === undefined && !libraryError} disabled={disabled || removing}
              onValueChange={([id]) => { if (id) setPreviewId(id) }} className="w-full">
              {choices.map(item => <ToggleGroupItem key={item.avatar.kind === 'image' && item.avatar.dataUrl === currentImage ? 'current-image' : item.id} value={item.id} aria-label={item.name}
                aria-current={item.id === currentId || undefined} className="employee-avatar-option h-10 rounded-md">
                <Avatar name={item.name} avatar={item.avatar} />
                <span className="truncate">{item.name}</span>
                {item.id === currentId && <Check aria-hidden="true" className="employee-avatar-check" />}
              </ToggleGroupItem>)}
            </ToggleGroup>
          </div>
        </ScrollArea>
      </aside>
    </ResizablePanel>
    <ResizableHandle className="resize-handle bg-transparent hover:bg-ring data-[separator=hover]:bg-ring data-[separator=active]:bg-ring" aria-label="调整员工头像列表宽度" />
    <ResizablePanel minSize="55%">
      <section className="contact-manager-main h-full min-w-0" aria-label="头像预览">
        <div className="contact-manager-header justify-end">
          <DialogClose aria-label="关闭头像选择" render={<Button type="button" variant="ghost" size="icon-sm" />}><X /></DialogClose>
        </div>
        <div className="flex min-h-0 flex-1 flex-col justify-center px-4">
          {animated ? <Tabs value={motion} className="min-h-0 flex-1 items-center justify-center gap-6" onValueChange={value => {
            const next = avatarMotionStates.find(state => state === value)
            if (next) setMotion(next)
          }}>
            <TabsContent value={motion} className="flex min-h-0 max-h-[192px] w-full">{preview}</TabsContent>
            <div className="flex max-w-full shrink-0 items-center gap-1">
              <div className="min-w-0 overflow-x-auto">
                <div className="w-max">
                  <TabsList activateOnFocus aria-label="动画状态" size="sm">
                    {avatarMotionStates.map(state => <TabsTrigger key={state} value={state}>{stateLabels[state]}</TabsTrigger>)}
                  </TabsList>
                </div>
              </div>
              <Button type="button" variant="ghost" size="icon-sm" aria-label={playing ? '停止动画' : '播放动画'} title={playing ? '停止动画' : '播放动画'}
                onClick={() => setPlayback(playing ? 'stop' : 'play')}>{playing ? <Square /> : <Play />}</Button>
            </div>
          </Tabs> : preview}
        </div>
        {(error || libraryError) && <Banner>{error || libraryError}</Banner>}
        <div className="flex shrink-0 justify-end px-6 py-4">
          {uploads && !animated && <Button type="button" variant="ghost" size="sm" className="mr-auto text-destructive"
            disabled={disabled || removing} onClick={() => void remove()}><Trash2 />从本地列表删除</Button>}
          <Button type="button" size="sm" disabled={disabled || removing} onClick={() => onConfirm(choice.id === currentId ? undefined : choice.avatar)}>使用此头像</Button>
        </div>
      </section>
    </ResizablePanel>
  </ResizablePanelGroup>
}
