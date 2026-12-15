/*
 * [INPUT]: Shared message-scroller implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import { useState } from 'react'
import * as S from '@boai/ui/message-scroller'
import { Button } from '@boai/ui/button'
export default function Example() {
  const [count, setCount] = useState(10)
  return (
    <div className="example-stack">
      <div className="h-48">
        <S.MessageScrollerProvider>
          <S.MessageScroller>
            <S.MessageScrollerViewport>
              <S.MessageScrollerContent>
                {Array.from({ length: count }, (_, index) => (
                  <S.MessageScrollerItem
                    key={index}
                    scrollAnchor={index === count - 1}
                  >
                    <p>消息 {index + 1}</p>
                  </S.MessageScrollerItem>
                ))}
              </S.MessageScrollerContent>
            </S.MessageScrollerViewport>
            <S.MessageScrollerButton />
          </S.MessageScroller>
        </S.MessageScrollerProvider>
      </div>
      <Button onClick={() => setCount(count + 1)}>追加消息</Button>
    </div>
  )
}
