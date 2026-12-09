/*
 * [INPUT]: Shared navigation-menu implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import * as N from '@boai/ui/navigation-menu'
export default function Example() {
  return (
    <div className="example-stack">
      <N.NavigationMenu>
        <N.NavigationMenuList>
          <N.NavigationMenuItem>
            <N.NavigationMenuTrigger>资源</N.NavigationMenuTrigger>
            <N.NavigationMenuContent>
              <N.NavigationMenuLink href="/foundations/tokens" target="_top">
                Token 文档
              </N.NavigationMenuLink>
            </N.NavigationMenuContent>
          </N.NavigationMenuItem>
        </N.NavigationMenuList>
      </N.NavigationMenu>
    </div>
  )
}
