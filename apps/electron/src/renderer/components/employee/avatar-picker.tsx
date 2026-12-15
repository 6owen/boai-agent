/*
 * [OUTPUT]: 员工设置头像跟随页面鼠标，快选项共用一组错开的表情并在悬停时跟随。
 * [OUTPUT]: 数字员工使用 Rin/Nadeshiko/Ram/Rem 四角色和六态实时动画；旧配置显示兼容，个人原画保持。
 * [OUTPUT]: 员工在 Popover 点选即用，标题的预览按钮打开分栏 Dialog。
 * [INPUT]: 个人/员工头像值、内置头像、本地图片选择及Dialog、Popover、Tooltip 与 Button。
 * [OUTPUT]: 员工上传后先暂存，点击使用才回填；个人上传在裁剪后保存。
 * [POS]: 个人资料和新建/编辑员工共用的头像控件，不直接修改持久数据。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import { UserAvatar } from '@/components/common/user-avatar'
import { defaultUserAvatar, type UserAvatar as UserAvatarValue } from '@boai/shared/domain/profile'
import { useEffect, useId, useRef, useState } from 'react'
import { AVATAR_IMAGE_MAX_LENGTH, defaultAvatar, type AgentAvatar } from '@boai/shared/domain/avatars'
import { Avatar, Banner, errorText } from '@/components/common'
import { Eye, InfoIcon, LoaderCircle, Pencil, Upload } from '@/components/icons'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/components/ui/popover'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { EmployeeAvatarPreview } from './employee-avatar-preview'
import { personalPresetOptions, useEmployeeAvatarOptions } from './use-employee-avatar-options'

function AvatarUploadButton({ personal, expanded, disabled, uploading, onFile }: {
  personal: boolean; expanded: boolean; disabled: boolean; uploading: boolean; onFile(file: File): void
}) {
  const input = useRef<HTMLInputElement>(null)
  return <>
    <input ref={input} type="file" hidden aria-label={personal ? '上传个人头像' : '上传员工头像'} accept="image/png,image/jpeg,image/webp"
      onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; if (file) onFile(file) }} />
    <Button type="button" variant="secondary" size="sm" className={expanded ? 'min-w-0 flex-1' : undefined}
      disabled={disabled || uploading} aria-label="上传本地图片" aria-busy={uploading} onClick={() => input.current?.click()}>
      {uploading ? <LoaderCircle className="spinner" /> : <Upload />}
      {uploading ? '正在处理图片…' : '上传本地图片'}
    </Button>
  </>
}

export function AvatarPicker({ value, name, seed = name, disabled = false, onChange, onBusyChange, personal = false, onReset }: {
  personal?: boolean; onReset?: () => void; value?: UserAvatarValue; name: string; seed?: string; disabled?: boolean
  onChange: (avatar: AgentAvatar) => void; onBusyChange: (busy: boolean) => void
}) {
  const [surface, setSurface] = useState<'quick' | 'preview' | null>(null)
  const [previewId, setPreviewId] = useState<string>()
  const [uploading, setUploading] = useState(false), [error, setError] = useState('')
  const mounted = useRef(true), selection = useRef(0)
  const triggerRef = useRef<HTMLButtonElement>(null), quickPanel = useRef<HTMLDivElement>(null), employeeDialog = useRef<HTMLDivElement>(null)
  const employeeTitleId = useId()
  const current = value && value.kind !== 'text' ? value : { kind: 'preset' as const, id: personal ? defaultUserAvatar.id : defaultAvatar(seed) }
  const library = useEmployeeAvatarOptions(!personal && surface !== null, current)
  const choices = personal ? personalPresetOptions : library.choices
  const selected = personal && current.kind !== 'image' ? current.id : library.currentId
  const pending = library.choices.find(item => item.id === previewId)
  const message = error || library.error
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; selection.current++ } }, [])
  useEffect(() => {
    const panel = surface === 'preview' ? employeeDialog.current : quickPanel.current
    if (error && !uploading) panel?.querySelector<HTMLButtonElement>('[aria-label="上传本地图片"]')?.focus()
  }, [surface, error, uploading])
  const upload = async (file: File) => {
    if (disabled) return
    const ticket = ++selection.current
    setError(''); setUploading(true); onBusyChange(true)
    try {
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) throw new Error('请选择 PNG、JPG 或 WebP 图片。')
      if (file.size > 5 * 1024 * 1024) throw new Error('图片不能超过 5 MB，请选择较小的图片。')
      const bitmap = await createImageBitmap(file).catch(() => { throw new Error('无法读取这张图片，请换一张试试。') })
      try {
        const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 256
        const context = canvas.getContext('2d')
        if (!context) throw new Error('图片处理失败，请重试。')
        const edge = Math.min(bitmap.width, bitmap.height)
        context.drawImage(bitmap, (bitmap.width - edge) / 2, (bitmap.height - edge) / 2, edge, edge, 0, 0, 256, 256)
        const dataUrl = canvas.toDataURL('image/png')
        if (dataUrl.length > AVATAR_IMAGE_MAX_LENGTH) throw new Error('图片内容过大，请换一张试试。')
        if (!mounted.current || ticket !== selection.current) return
        if (personal) confirm({ kind: 'image', dataUrl })
        else {
          const id = await library.add(dataUrl, file.name)
          if (mounted.current && ticket === selection.current) setPreviewId(id)
        }
      } finally { bitmap.close() }
    } catch (error) { if (mounted.current && ticket === selection.current) { setError(errorText(error)); setSurface(current => current ?? 'quick') } }
    finally { if (mounted.current && ticket === selection.current) { setUploading(false); onBusyChange(false) } }
  }
  const confirm = (change?: AgentAvatar) => {
    setError('')
    if (change) onChange(change)
    setSurface(null)
  }
  const uploadAction = <AvatarUploadButton personal={personal} expanded={surface === 'preview'} disabled={disabled} uploading={uploading} onFile={upload} />
  const trigger = <Button ref={triggerRef} type="button" variant="ghost" size="content" className="avatar-picker-trigger" disabled={disabled || uploading}
    aria-label={personal ? '更换个人头像' : '更换员工头像'} title="更换头像">
    {personal ? <UserAvatar profile={{ displayName: name, avatar: value ?? defaultUserAvatar }} /> : <Avatar mode="focus" name={name} seed={seed} avatar={value?.kind === 'text' ? undefined : value} />}
    <span className="avatar-edit-badge"><Pencil /></span>
  </Button>
  const uploadInfo = <Tooltip>
    <TooltipTrigger render={<Button type="button" variant="ghost" size="icon-xs" aria-label="头像上传说明" />}><InfoIcon /></TooltipTrigger>
    <TooltipContent>PNG、JPG、WebP，最大 5 MB。</TooltipContent>
  </Tooltip>
  return <>
    <Popover open={surface === 'quick'} modal={false} onOpenChange={next => {
      if (next) { setError(''); setPreviewId(undefined); setSurface('quick') }
      else if (!uploading) setSurface(current => current === 'quick' ? null : current)
    }}>
      <PopoverTrigger render={trigger} />
      <PopoverContent ref={quickPanel} className="w-[284px] max-h-[var(--available-height)] max-w-[calc(100vw-32px)]" align="center" sideOffset={8}
        initialFocus={personal ? undefined : () => quickPanel.current?.querySelector<HTMLElement>('.avatar-preset[aria-pressed="true"]') ?? quickPanel.current}
        finalFocus={surface === 'preview' ? false : undefined}>
        <div className="flex shrink-0 items-center gap-1">
          <PopoverTitle>{personal ? '选择个人头像' : '选择员工头像'}</PopoverTitle>
          {uploadInfo}
          {!personal && <Tooltip>
            <TooltipTrigger render={<Button type="button" className="ml-auto" variant="ghost" size="icon-sm" aria-label="预览员工头像"
              aria-haspopup="dialog" disabled={disabled || uploading} onClick={() => { setError(''); setSurface('preview') }} />}><Eye /></TooltipTrigger>
            <TooltipContent>预览员工头像</TooltipContent>
          </Tooltip>}
        </div>
        <div data-bot-list={personal ? undefined : ''} className="avatar-presets min-h-0 overflow-y-auto" role="group" aria-label={personal ? '内置头像' : '快捷选择员工头像'}>
          {choices.map(item => <Button key={item.id} data-bot-zone={personal ? undefined : ''} type="button" variant="ghost" size="content" className="avatar-preset"
            disabled={disabled || uploading} aria-label={item.name} aria-pressed={selected === item.id}
            onClick={() => confirm(!personal && selected === item.id ? undefined : item.avatar)}>
            {personal ? <UserAvatar profile={{ displayName: item.name, avatar: item.avatar }} /> : <Avatar name={item.name} avatar={item.avatar} />}
          </Button>)}
        </div>
        {message && <Banner>{message}</Banner>}
        {!personal && pending?.avatar.kind === 'image' && <Button type="button" size="sm" disabled={disabled || uploading} onClick={() => confirm(pending.id === selected ? undefined : pending.avatar)}>
          <img className="size-5 rounded-sm object-cover" src={pending.avatar.dataUrl} alt="" />使用此头像
        </Button>}
        {uploadAction}
        {personal && <Button type="button" variant="ghost" size="sm" disabled={disabled || uploading} onClick={() => { onReset?.(); setSurface(null) }}>恢复默认头像</Button>}
      </PopoverContent>
    </Popover>
    {!personal && <Dialog open={surface === 'preview'} onOpenChange={next => { if (!next && !uploading) setSurface(null) }}>
      <DialogContent ref={employeeDialog} className="contact-manager employee-avatar-picker" aria-labelledby={employeeTitleId} showCloseButton={false}
        style={{ display: 'flex', gap: 0, width: 'var(--contact-manager-width)', maxWidth: 'none', height: 'var(--contact-manager-height)', padding: 0, overflow: 'hidden' }}
        initialFocus={() => employeeDialog.current?.querySelector<HTMLElement>('[aria-pressed="true"]') ?? true} finalFocus={triggerRef}>
        <EmployeeAvatarPreview titleId={employeeTitleId} library={library} previewId={previewId} onPreview={setPreviewId}
          disabled={disabled || uploading} error={message} onConfirm={confirm} uploadInfo={uploadInfo} uploadAction={uploadAction} />
      </DialogContent>
    </Dialog>}
  </>
}
