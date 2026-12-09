/*
 * [INPUT]: Actual ReUI Kanban with local task fixtures.
 * [OUTPUT]: Project board composition with two draggable columns.
 * [POS]: Isolated preview; no employee task service.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import { useState } from 'react'
import {
  Kanban,
  KanbanBoard,
  KanbanColumn,
  KanbanColumnContent,
  KanbanColumnHandle,
  KanbanItem,
  KanbanItemHandle,
} from '@boai/ui/kanban'
export default function KanbanExample() {
  const [columns, setColumns] = useState<Record<string, string[]>>({
    待处理: ['整理资料', '更新文档'],
    已完成: ['核对组件'],
  })
  return (
    <Kanban
      value={columns}
      onValueChange={setColumns}
      getItemValue={(value) => value}
    >
      <KanbanBoard>
        {Object.entries(columns).map(([name, tasks]) => (
          <KanbanColumn
            key={name}
            value={name}
            className="min-w-32 flex-1 rounded-lg bg-muted p-3"
          >
            <KanbanColumnHandle>{name}</KanbanColumnHandle>
            <KanbanColumnContent value={name}>
              {tasks.map((task) => (
                <KanbanItem
                  key={task}
                  value={task}
                  className="my-2 rounded-md bg-card p-2"
                >
                  <KanbanItemHandle>{task}</KanbanItemHandle>
                </KanbanItem>
              ))}
            </KanbanColumnContent>
          </KanbanColumn>
        ))}
      </KanbanBoard>
    </Kanban>
  )
}
