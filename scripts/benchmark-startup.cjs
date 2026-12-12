/*
 * [INPUT]: 当前目录的桌面构建、重启样本数与可选的合成会话、渠道和消息数量。
 * [OUTPUT]: 首次启动和重启的输入可用时间、输入校验、首屏资源字节。仅写入新建的临时目录。
 * [POS]: 手动性能测量。Node 监督隐藏的 Electron 子进程，不打开个人应用或发送消息。
 * [PROTOCOL]: 改动时同步 Header 和 scripts/.folder.md。
 */
const { spawnSync } = require('node:child_process')
const { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, resolve } = require('node:path')
const { parseArgs } = require('node:util')
const electron = require('electron')
const output = resolve('dist')
const prefix = join(tmpdir(), 'boai-startup-')

function seed(profile, rooms, perRoom, channels) {
  const { DatabaseSync } = require('node:sqlite')
  const { createHash } = require('node:crypto')
  const root = join(profile, 'v2')
  const db = new DatabaseSync(join(root, 'boai.sqlite'))
  try {
    const put = db.prepare('INSERT INTO records(collection,id,value) VALUES (?,?,?)')
    const date = seq => new Date(Date.UTC(2026, 1, 1, 0, 0, seq)).toISOString()
    db.exec('BEGIN IMMEDIATE')
    for (let i = 1; i <= rooms; i++) {
      const id = 'room-' + i, workspacePath = join(root, 'workspaces', id)
      const channel = i > rooms - channels
      mkdirSync(workspacePath, { recursive: true })
      put.run('conversations', id, JSON.stringify({
        id, kind: 'direct', title: '历史话题 ' + i, agentIds: ['writer'], mode: 'natural', workspacePath, sharedKnowledgeIds: [],
        createdAt: date(i * perRoom), updatedAt: date((i + 1) * perRoom), list: { hidden: false },
        ...(channel ? { channel: { platform: 'feishu', tenantId: 'offline', chatId: id, agentId: 'writer', kind: 'direct' } }
          : { employeeChat: i === 1 ? 'main' : 'topic' }),
      }))
      if (channel) put.run('conversationCompletionClocks', id, JSON.stringify({
        id, conversationId: id, epoch: 1, ordinal: Math.floor(perRoom / 2), legacyCompletedUnknown: false,
      }))
      for (let sequence = 1; sequence <= perRoom; sequence++) {
        const key = id + 'm' + sequence, user = sequence % 2 === 1
        const body = { id: key, conversationId: id, senderId: user ? 'user' : 'writer', content: '独立数据目录内的启动性能测试消息。'.repeat(6) + i + '-' + sequence }
        put.run('messages', key, JSON.stringify({
          ...body, senderType: user ? 'user' : 'agent', senderName: user ? '我' : '写手', status: 'completed', sequence, createdAt: date(i * perRoom + sequence),
        }))
        if (channel && !user) put.run('conversationCompletions', key, JSON.stringify({
          id: key, messageId: key, conversationId: id, epoch: 1, ordinal: sequence / 2, completedAt: date(i * perRoom + sequence),
          contentHash: createHash('sha256').update(JSON.stringify({ ...body, materialIds: [], materialSources: [] })).digest('hex'),
        }))
      }
    }
    db.exec('COMMIT')
  } finally { db.close() }
}

function measure(profile) {
  const { PATH, SHELL, USER, TMPDIR, SystemRoot, TEMP, TMP } = process.env
  const child = spawnSync(electron, [__filename], {
    env: { PATH, SHELL, USER, TMPDIR, SystemRoot, TEMP, TMP, HOME: profile, USERPROFILE: profile,
      LANG: 'zh_CN.UTF-8', BOAI_DATA_DIR: profile, BENCH_START: String(Date.now()) },
    timeout: 45_000, encoding: 'utf8',
  })
  const result = child.stdout?.split('\n').find(line => line.startsWith('BOAI_STARTUP '))
  if (child.error || child.status !== 0 || !result) throw child.error ?? new Error(child.stderr?.slice(-1000) || '未得到启动回执')
  return JSON.parse(result.slice('BOAI_STARTUP '.length))
}

function benchmark() {
  const { values } = parseArgs({ options: {
    runs: { type: 'string', default: '5' }, rooms: { type: 'string', default: '0' }, perRoom: { type: 'string', default: '50' }, channels: { type: 'string', default: '0' },
  } })
  const runs = Number(values.runs), rooms = Number(values.rooms), perRoom = Number(values.perRoom), channels = Number(values.channels)
  if (![runs, rooms, perRoom, channels].every(Number.isSafeInteger) || runs < 1 || runs > 100 || channels < 0 || channels > rooms || rooms > 5000 || perRoom < 1 || rooms * perRoom > 500000) {
    throw new Error('仅接受整数，重启 1–100 次，合成 0–5000 个会话，渠道数须在 0 到会话数之间，每会话至少 1 条，合计不超过 50 万条消息。')
  }
  const entryBytes = { js: 0, css: 0 }
  const html = readFileSync(join(output, 'renderer/index.html'), 'utf8')
  for (const [, file, type] of html.matchAll(/(?:src|href)="\.\/(assets\/[^"]+\.(js|css))"/g)) entryBytes[type] += statSync(join(output, 'renderer', file)).size
  const profile = mkdtempSync(prefix)
  try {
    const first = measure(profile)
    if (rooms) seed(profile, rooms, perRoom, channels)
    const restarts = Array.from({ length: runs }, () => measure(profile))
    const median = key => {
      const times = restarts.map(run => run[key]).sort((a, b) => a - b)
      return (times[Math.floor((runs - 1) / 2)] + times[Math.floor(runs / 2)]) / 2
    }
    const medianMs = Object.fromEntries(Object.keys(first).map(key => [key, median(key)]))
    console.log(JSON.stringify({ entryBytes, rooms, channels, messages: rooms * perRoom, first, restarts, medianMs }, null, 2))
  } finally { rmSync(profile, { recursive: true, force: true, maxRetries: 3 }) }
}

function observe() {
  const { app, BrowserWindow, Notification, dialog } = electron
  const profile = process.env.BOAI_DATA_DIR, start = Number(process.env.BENCH_START)
  if (app.isPackaged || !profile?.startsWith(prefix) || profile !== process.env.HOME || !start) throw new Error('只能通过 Node 启动隔离测速')
  if (process.platform === 'darwin') { app.setActivationPolicy('prohibited'); app.dock.hide() }
  app.setPath('userData', profile)
  app.setPath('sessionData', profile)
  for (const key of ['show', 'showInactive', 'moveTop', 'focus']) BrowserWindow.prototype[key] = () => {}
  Notification.prototype.show = () => {}
  const fail = error => { console.error(error); app.exit(1) }
  dialog.showErrorBox = (title, message) => fail([title, message])
  dialog.showMessageBox = async () => ({ response: 0 })
  app.on('browser-window-focus', () => fail('窗口意外获得焦点'))
  app.on('browser-window-created', (_, window) => {
    window.setFocusable(false)
    window.webContents.setBackgroundThrottling(false)
    window.once('show', () => fail('窗口意外显示'))
    window.webContents.once('dom-ready', async () => {
      try {
        const times = await window.webContents.executeJavaScript(`(${typeDraft})(${start})`)
        if (!times) throw new Error('输入或草稿校验失败')
        console.log('BOAI_STARTUP ' + JSON.stringify(times))
        app.quit()
      } catch (error) { fail(error) }
    })
  })
  setTimeout(() => fail('启动或退出超时'), 35_000).unref()
  require(join(output, 'main/main.cjs'))
}

async function typeDraft(start) {
  const times = {}
  const frame = () => new Promise(requestAnimationFrame)
  for (;;) {
    await new Promise(resolve => setTimeout(resolve, 5))
    if (times.shell === undefined && document.querySelector('.app-shell')) times.shell = Date.now() - start
    const bobo = document.querySelector('[aria-label="bobo 的主聊天"]')
    if (times.list === undefined && bobo?.getBoundingClientRect().width) { times.list = Date.now() - start; bobo.click() }
    const editor = document.querySelector('.conversation-stage [contenteditable="true"]')
    if (!times.list || !editor?.getBoundingClientRect().width || editor.closest('[inert], [aria-disabled="true"]')) continue
    times.input = Date.now() - start
    await frame(); await frame()
    times.frame = Date.now() - start
    editor.focus()
    const text = '启动测速' + start
    if (!document.execCommand('insertText', false, text)) return
    await frame()
    if (!editor.isConnected || !editor.textContent.includes(text)) return
    times.typed = Date.now() - start
    return times
  }
}

if (process.versions.electron) observe()
else benchmark()
