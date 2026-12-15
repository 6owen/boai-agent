/*
 * [INPUT]: Shared pagination implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import { useState } from 'react'
import * as P from '@boai/ui/pagination'
export default function Example() {
  const [page, setPage] = useState(1)
  return (
    <div className="example-stack">
      <P.Pagination>
        <P.PaginationContent>
          {[1, 2, 3].map((value) => (
            <P.PaginationItem key={value}>
              <P.PaginationLink
                href={`#page-${value}`}
                isActive={page === value}
                onClick={(event) => {
                  event.preventDefault()
                  setPage(value)
                }}
              >
                {value}
              </P.PaginationLink>
            </P.PaginationItem>
          ))}
        </P.PaginationContent>
      </P.Pagination>
      <output>第 {page} 页</output>
    </div>
  )
}
