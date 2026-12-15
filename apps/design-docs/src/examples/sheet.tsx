/*
 * [INPUT]: Shared sheet implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import { Button } from '@boai/ui/button'
import * as S from '@boai/ui/sheet'
export default function Example() {
  return (
    <div className="example-stack">
      <S.Sheet>
        <S.SheetTrigger render={<Button variant="secondary" />}>
          打开 Sheet
        </S.SheetTrigger>
        <S.SheetContent>
          <S.SheetHeader>
            <S.SheetTitle>详情</S.SheetTitle>
            <S.SheetDescription>从侧边展开的补充内容。</S.SheetDescription>
          </S.SheetHeader>
          <S.SheetClose render={<Button />}>关闭详情</S.SheetClose>
        </S.SheetContent>
      </S.Sheet>
    </div>
  )
}
