/*
 * [INPUT]: Shared breadcrumb implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import * as B from '@boai/ui/breadcrumb'
export default function Example() {
  return (
    <div className="example-stack">
      <B.Breadcrumb>
        <B.BreadcrumbList>
          <B.BreadcrumbItem>
            <B.BreadcrumbLink href="/" target="_top">
              首页
            </B.BreadcrumbLink>
          </B.BreadcrumbItem>
          <B.BreadcrumbSeparator />
          <B.BreadcrumbItem>
            <B.BreadcrumbPage>导航</B.BreadcrumbPage>
          </B.BreadcrumbItem>
        </B.BreadcrumbList>
      </B.Breadcrumb>
    </div>
  )
}
