/*
 * [INPUT]: Shared message implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import * as M from '@boai/ui/message'
export default function Example() {
  return (
    <M.MessageGroup>
      <M.Message align="start">
        <M.MessageContent>
          <M.MessageHeader>设计助手</M.MessageHeader>
          <p>项目资料已经整理完成。</p>
          <M.MessageFooter>刚刚</M.MessageFooter>
        </M.MessageContent>
      </M.Message>
    </M.MessageGroup>
  )
}
