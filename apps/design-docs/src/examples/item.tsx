/*
 * [INPUT]: Shared item implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import {
  Item,
  ItemContent,
  ItemTitle,
  ItemDescription,
  ItemActions,
} from '@boai/ui/item'
import { Button } from '@boai/ui/button'
export default function Example() {
  return (
    <div className="example-stack">
      <Item variant="outline">
        <ItemContent>
          <ItemTitle>项目说明</ItemTitle>
          <ItemDescription>标题、说明与操作共享同一行。</ItemDescription>
        </ItemContent>
        <ItemActions>
          <Button variant="ghost">查看</Button>
        </ItemActions>
      </Item>
    </div>
  )
}
