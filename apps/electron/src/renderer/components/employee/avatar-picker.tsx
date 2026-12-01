/*
 * [OUTPUT]: 员工在执行记录同尺寸的分栏 Dialog 中预览并确认头像，个人资料通过 Popover 选择原画。
 * [INPUT]: 个人/员工头像值、内置头像、本地图片选择及Dialog、Popover、Tooltip 与 Button。
 * [OUTPUT]: 员工上传后在 Dialog 内预览，点击使用才回填；个人上传在裁剪后保存。
 * [POS]: 个人资料和新建/编辑员工共用的头像控件，不直接修改持久数据。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import { UserAvatar } from '@/components/common/user-avatar'
import { defaultUserAvatar, type UserAvatar as UserAvatarValue } from '@boai/shared/domain/profile'
import { useEffect, useId, useRef, useState } from 'react'
import { avatarPresets, AVATAR_IMAGE_MAX_LENGTH, defaultAvatar, type AgentAvatar } from '@boai/shared/domain/avatars'
import { Avatar, Banner, errorText } from '@/components/common'
import { InfoIcon, LoaderCircle, Pencil, Upload } from '@/components/icons'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog'
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/components/ui/popover'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { EmployeeAvatarPreview, type AvatarUploadHandler } from './employee-avatar-preview'

export function AvatarPicker({ value, name, seed = name, disabled = false, onChange, onBusyChange, personal = false, onReset }: {
  personal?: boolean; onReset?: () => void; value?: UserAvatarValue; name: string; seed?: string; disabled?: boolean
  onChange: (avatar: AgentAvatar) => void; onBusyChange: (busy: boolean) => void
}) {
  const [open, setOpen] = useState(false), [uploading, setUploading] = useState(false), [error, setError] = useState('')
  const input = useRef<HTMLInputElement>(null), uploadButton = useRef<HTMLButtonElement>(null), mounted = useRef(true), selection = useRef(0)
  const employeeTitleId = useId()
  const employeeDialog = useRef<HTMLDivElement>(null)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; selection.current++ } }, [])
  useEffect(() => {
    if (open && error && !uploading) uploadButton.current?.focus()
  }, [open, error, uploading])
  const personalPresetId = value?.kind === 'image' ? undefined : value?.kind === 'preset' ? value.id : defaultUserAvatar.id
  const upload = async (file: File, onUpload: AvatarUploadHandler) => {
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
        await onUpload(dataUrl, file.name)
      } finally { bitmap.close() }
    } catch (error) { if (mounted.current && ticket === selection.current) { setError(errorText(error)); setOpen(true) } }
    finally { if (mounted.current && ticket === selection.current) { setUploading(false); onBusyChange(false) } }
  }
  const confirm = (change?: AgentAvatar) => {
    setError('')
    if (change) onChange(change)
    setOpen(false)
  }
  const renderUpload = (onUpload: AvatarUploadHandler) => <>
    <input ref={input} type="file" hidden aria-label={personal ? '上传个人头像' : '上传员工头像'} accept="image/png,image/jpeg,image/webp"
      onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void upload(file, onUpload) }} />
    <Button ref={uploadButton} type="button" variant="secondary" size="sm" className={personal ? undefined : 'min-w-0 flex-1'}
      disabled={disabled || uploading} aria-label="上传本地图片" aria-busy={uploading} onClick={() => input.current?.click()}>
      {uploading ? <LoaderCircle className="spinner" /> : <Upload />}
      {uploading ? '正在处理图片…' : '上传本地图片'}
    </Button>
  </>
  const trigger = <Button type="button" variant="ghost" size="content" className="avatar-picker-trigger" disabled={disabled || uploading}
    aria-label={personal ? '更换个人头像' : '更换员工头像'} title="更换头像">
    {personal ? <UserAvatar profile={{ displayName: name, avatar: value ?? defaultUserAvatar }} /> : <Avatar name={name} seed={seed} avatar={value?.kind === 'text' ? undefined : value} />}
    <span className="avatar-edit-badge"><Pencil /></span>
  </Button>
  const uploadInfo = <Tooltip>
    <TooltipTrigger render={<Button type="button" variant="ghost" size="icon-xs" aria-label="头像上传说明" />}><InfoIcon /></TooltipTrigger>
    <TooltipContent>PNG、JPG、WebP，最大 5 MB。</TooltipContent>
  </Tooltip>
  const changeOpen = (next: boolean) => {
    if (!personal && !next && uploading) return
    setError('')
    setOpen(next)
  }
  if (!personal) return <Dialog open={open} onOpenChange={changeOpen}>
    <DialogTrigger render={trigger} />
    <DialogContent ref={employeeDialog} className="contact-manager employee-avatar-picker" aria-labelledby={employeeTitleId} showCloseButton={false}
      style={{ display: 'flex', gap: 0, width: 'var(--contact-manager-width)', maxWidth: 'none', height: 'var(--contact-manager-height)', padding: 0, overflow: 'hidden' }}
      initialFocus={() => employeeDialog.current?.querySelector<HTMLElement>('[aria-current="true"]') ?? true}>
      <EmployeeAvatarPreview titleId={employeeTitleId} current={value && value.kind !== 'text' ? value : { kind: 'preset', id: defaultAvatar(seed) }}
        disabled={disabled || uploading} error={error} onConfirm={confirm} uploadInfo={uploadInfo} renderUpload={renderUpload} />
    </DialogContent>
  </Dialog>
  return <Popover open={open} modal={false} onOpenChange={changeOpen}>
    <PopoverTrigger render={trigger} />
    <PopoverContent className="w-[284px] max-w-[calc(100vw-32px)]" align="center" sideOffset={8}>
      <div className="flex items-center gap-1">
        <PopoverTitle>选择个人头像</PopoverTitle>
        {uploadInfo}
      </div>
      <div className="avatar-presets" role="group" aria-label="内置头像">
        {avatarPresets.map(preset => <Button key={preset.id} type="button" variant="ghost" size="content" className="avatar-preset"
          disabled={disabled || uploading} aria-label={preset.name} aria-pressed={personalPresetId === preset.id}
          onClick={() => confirm({ kind: 'preset', id: preset.id })}>
          <UserAvatar profile={{ displayName: preset.name, avatar: { kind: 'preset', id: preset.id } }} />
        </Button>)}
      </div>
      {error && <Banner>{error}</Banner>}
      {renderUpload(dataUrl => confirm({ kind: 'image', dataUrl }))}
      <Button type="button" variant="ghost" size="sm" disabled={disabled || uploading} onClick={() => { onReset?.(); setOpen(false) }}>恢复默认头像</Button>
    </PopoverContent>
  </Popover>
}
