/*
 * [INPUT]: 产品讨论组中写手的消息和其中的六个字。
 * [OUTPUT]: 等待字体与悬停布局就绪后用真实鼠标拖选正文片段，展示聊天选文浮层。
 * [POS]: 会话行为场景与 PR 截图共用的操作。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header 与所属目录 .folder.md。
 */
import { expect, type Page } from '@playwright/test'

export async function selectChatExcerpt(page: Page) {
  await expect(page.locator('.conversation-stage .chat-messages-content')).toHaveAttribute('data-settled', 'true')
  const paragraph = page.locator('#message-history-continuation [data-selectable-message] p')
  await paragraph.evaluate(element => element.scrollIntoView({ block: 'nearest', behavior: 'instant' }))
  await expect(paragraph).toBeInViewport()
  await expect(paragraph).toBeVisible()
  await paragraph.hover()
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  const points = await paragraph.evaluate(element => {
    const text = element.firstChild!
    const excerpt = '实际使用截图'
    const start = text.textContent!.indexOf(excerpt)
    const range = document.createRange()
    range.setStart(text, start)
    range.setEnd(text, start + excerpt.length)
    const rects = Array.from(range.getClientRects())
    const first = rects[0], last = rects[rects.length - 1]
    return { from: [first.left + 1, first.top + first.height / 2], to: [last.right - 1, last.top + last.height / 2] }
  })
  await page.mouse.move(points.from[0], points.from[1])
  await page.mouse.down()
  await page.mouse.move(points.to[0], points.to[1], { steps: 12 })
  await page.mouse.up()
  const toolbar = page.getByRole('dialog', { name: '选文快捷发送' })
  await expect(toolbar).toBeVisible()
  await expect.poll(() => page.evaluate(() => getSelection()?.toString())).toBe('实际使用截图')
  return toolbar
}
