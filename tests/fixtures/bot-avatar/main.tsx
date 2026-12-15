/*
 * [INPUT]: Production Avatar/AvatarPicker and the shared four-character catalog.
 * [OUTPUT]: Switchable live list sizes, native 270px preview and the six approved motion states.
 * [POS]: Browser fixture; does not initialize the BOAI runtime or personal data.
 * [PROTOCOL]: Update this header and the owning .folder.md when changed.
 */
import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { avatarMotionStates, botAvatarPresets, type AvatarMotionState } from '@boai/bot-avatar'
import type { AgentAvatar } from '@boai/shared/domain/avatars'
import { Avatar } from '@/components/common'
import { AvatarPicker } from '@/components/employee/avatar-picker'
import { Button } from '@/components/ui/button'
import { TooltipProvider } from '@/components/ui/tooltip'
import '@/styles/global.css'

const labels = { idle: '空闲', thinking: '思考', working: '工作', waiting: '等待', blocked: '受阻', done: '完成' }
const descriptions = { idle: '眨眼', thinking: '三点', working: '开心眼 · 点头 · 轻跳 · 光带', waiting: '侧倾 · 眯眼等待', blocked: '感叹号', done: '开心 · 交叉光带' }
function Preview() {
  const [avatar, setAvatar] = useState<AgentAvatar>({ kind: 'bot', id: 'rin' })
  const [size, setSize] = useState(32)
  const [state, setState] = useState<AvatarMotionState>('idle')
  const [dark, setDark] = useState(false)
  const [cycling, setCycling] = useState(false)
  useEffect(() => {
    if (!cycling) return
    const timer = setInterval(() => setState(current => avatarMotionStates[(avatarMotionStates.indexOf(current) + 1) % avatarMotionStates.length]), 3200)
    return () => clearInterval(timer)
  }, [cycling])
  return <TooltipProvider><main style={{ padding: 40, maxWidth: 1060, margin: '0 auto', minHeight: '100vh' }}>
    <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 32 }}>
      <h1 style={{ fontSize: 24 }}>BOAI 头像试用</h1>
      <Button variant="secondary" onClick={() => { document.documentElement.classList.toggle('dark', !dark); setDark(!dark) }}>切换主题</Button>
    </header>
    <section style={{ marginBottom: 24 }}>
      <div role="group" aria-label="列表头像尺寸" style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 4 }}>
        <h2 style={{ fontSize: 16, marginRight: 12 }}>列表头像</h2>
        {[24, 30, 32, 42, 64, 88].map(value => <Button key={value} size="sm" aria-pressed={size === value}
          variant={size === value ? 'secondary' : 'ghost'} onClick={() => setSize(value)}>{value} px</Button>)}
      </div>
      <div data-bot-list="" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 10, marginTop: 12 }}>
        {botAvatarPresets.map(({ id, name }) => {
          const selected = avatar.kind === 'bot' && avatar.id === id
          return <Button key={id} data-bot-zone="" aria-pressed={selected} variant={selected ? 'secondary' : 'outline'}
            style={{ height: 100 }} onClick={() => setAvatar({ kind: 'bot', id })}>
            <span className="trial-portrait" style={{ width: size, height: size, flexShrink: 0 }}>
              <Avatar name={name} avatar={{ kind: 'bot', id }} mode="list" />
            </span>
            {name}
          </Button>
        })}
      </div>
    </section>
    <section style={{ display: 'flex', gap: 32, alignItems: 'center', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: 32 }}>
      <div className="trial-portrait" style={{ width: 'min(270px, 58vw)', height: 'min(270px, 58vw)', flexShrink: 0 }}><Avatar name="示例员工" avatar={avatar} motion={state} /></div>
      <div style={{ display: 'grid', gap: 20 }}>
        <h2 style={{ fontSize: 18 }}>{state.toUpperCase()} · {descriptions[state]}</h2>
        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>{avatarMotionStates.map(value => <Button key={value} aria-pressed={value === state} variant={value === state ? 'secondary' : 'ghost'} onClick={() => { setCycling(false); setState(value) }}>{labels[value]}</Button>)}</div>
        <Button variant="secondary" onClick={() => { setState('idle'); setCycling(!cycling) }}>{cycling ? '停止轮播' : '按六态播放'}</Button>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}><AvatarPicker name="示例员工" value={avatar} onChange={setAvatar} onBusyChange={() => {}} /><span>打开现有头像选择器</span></div>
      </div>
    </section>
    <section style={{ marginTop: 28 }}>
      <h2 style={{ fontSize: 16, marginBottom: 16 }}>六态对照</h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 10 }}>{avatarMotionStates.map(value => <div key={value} style={{ textAlign: 'center', padding: '12px 0', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)' }}>
        <div className="trial-portrait" style={{ width: 112, height: 112, margin: 'auto' }}><Avatar name={labels[value]} avatar={avatar} motion={value} /></div>
        <div style={{ marginTop: 10 }}>{value[0].toUpperCase() + value.slice(1)}</div><div style={{ fontSize: 12, marginTop: 4, color: 'var(--muted-foreground)' }}>{descriptions[value]}</div>
      </div>)}</div>
    </section>
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24, marginTop: 32 }}>{botAvatarPresets.map(({ id, name }) =>
      <section key={id} style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: 24 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}><div className="trial-portrait" style={{ width: 32, height: 32 }}><Avatar name={name} avatar={{ kind: 'bot', id }} motion={state} /></div><h2>{name}</h2></div>
        <div className="trial-portrait" style={{ width: 'min(270px, 58vw)', height: 'min(270px, 58vw)', flexShrink: 0, margin: 'auto' }}><Avatar name={id} avatar={{ kind: 'bot', id }} motion={state} /></div>
      </section>)}</div>
    <footer style={{ marginTop: 24, color: 'var(--muted-foreground)' }}>头像引擎：Jaciezyt/bot-avatar · 动画：open-bot-avatar · 拉姆 / 蕾姆：Re:ゼロから始める異世界生活 同人生成 · 非商业试用</footer>
  </main></TooltipProvider>
}

createRoot(document.getElementById('root')!).render(<Preview />)
