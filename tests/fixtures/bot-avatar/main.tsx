/*
 * [INPUT]: Production Avatar/AvatarPicker and Jaciezyt example packs.
 * [OUTPUT]: Interactive six-state and picker preview for this isolated trial.
 * [POS]: Browser fixture; does not initialize the BOAI runtime or personal data.
 * [PROTOCOL]: Update this header and the owning .folder.md when changed.
 */
import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { avatarMotionStates, type AvatarMotionState } from '@boai/bot-avatar'
import type { AgentAvatar } from '@boai/shared/domain/avatars'
import { Avatar } from '@/components/common'
import { AvatarPicker } from '@/components/employee/avatar-picker'
import { Button } from '@/components/ui/button'
import { TooltipProvider } from '@/components/ui/tooltip'
import '@/styles/global.css'

const labels = { idle: '空闲', thinking: '思考', working: '工作', waiting: '等待', blocked: '受阻', done: '完成' }
function Preview() {
  const [avatar, setAvatar] = useState<AgentAvatar>({ kind: 'bot', id: 'rin' })
  const [state, setState] = useState<AvatarMotionState>('idle')
  const [dark, setDark] = useState(false)
  return <TooltipProvider><main style={{ padding: 40, maxWidth: 1060, margin: '0 auto', minHeight: '100vh' }}>
    <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 32 }}>
      <div><h1 style={{ fontSize: 24 }}>BOAI 头像试用</h1><p style={{ color: 'var(--muted-foreground)', marginTop: 8 }}>Jaciezyt / bot-avatar · Rin & Nadeshiko</p></div>
      <Button variant="secondary" onClick={() => { document.documentElement.classList.toggle('dark', !dark); setDark(!dark) }}>切换主题</Button>
    </header>
    <section style={{ display: 'flex', gap: 32, alignItems: 'center', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: 32 }}>
      <div className="trial-portrait" style={{ width: 192, height: 192 }}><Avatar name="示例员工" avatar={avatar} motion={state} /></div>
      <div style={{ display: 'grid', gap: 20 }}>
        <h2 style={{ fontSize: 18 }}>移动鼠标，试试转头与视线跟随</h2>
        <div style={{ display: 'flex', gap: 4 }}>{avatarMotionStates.map(value => <Button key={value} aria-pressed={value === state} variant={value === state ? 'secondary' : 'ghost'} onClick={() => setState(value)}>{labels[value]}</Button>)}</div>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}><AvatarPicker name="示例员工" value={avatar} onChange={setAvatar} onBusyChange={() => {}} /><span>打开现有头像选择器</span></div>
      </div>
    </section>
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24, marginTop: 32 }}>{(['rin', 'nadeshiko'] as const).map(id =>
      <section key={id} style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: 24 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}><div className="trial-portrait" style={{ width: 40, height: 40 }}><Avatar name={id} avatar={{ kind: 'bot', id }} motion={state} /></div><h2>{id === 'rin' ? 'Rin' : 'Nadeshiko'}</h2></div>
        <div className="trial-portrait" style={{ width: 192, height: 192, margin: 'auto' }}><Avatar name={id} avatar={{ kind: 'bot', id }} motion={state} /></div>
      </section>)}</div>
    <footer style={{ marginTop: 24, color: 'var(--muted-foreground)' }}>素材来源：github.com/Jaciezyt/bot-avatar · 示例角色仅用于非商业演示</footer>
  </main></TooltipProvider>
}

createRoot(document.getElementById('root')!).render(<Preview />)
