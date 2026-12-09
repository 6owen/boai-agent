/*
 * [INPUT]: Shared carousel implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import * as C from '@boai/ui/carousel'
export default function Example() {
  return (
    <div className="example-stack">
      <C.Carousel className="mx-12">
        <C.CarouselContent>
          {[1, 2, 3].map((value) => (
            <C.CarouselItem key={value}>
              <div className="example-slide">页面 {value}</div>
            </C.CarouselItem>
          ))}
        </C.CarouselContent>
        <C.CarouselPrevious />
        <C.CarouselNext />
      </C.Carousel>
    </div>
  )
}
