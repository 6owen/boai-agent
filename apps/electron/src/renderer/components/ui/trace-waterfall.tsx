/*
 * [INPUT]: assistant-ui registry element elements-trace-waterfall, revision 48afd2ed.
 * [OUTPUT]: Shared-axis spans with optional detail triggers and an unknown-duration marker.
 * Source: https://github.com/assistant-ui/assistant-ui/blob/48afd2edc1a0dbb63996755a48ebd26fa8fb1614/packages/ui/src/components/react/assistant-ui/elements/trace-waterfall.tsx
 * MIT License
 *
 * Copyright (c) 2026 AgentbaseAI Inc.
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

import { Fragment, type ComponentProps, type ReactElement, type ReactNode } from "react";
import { cn } from "cn";
const mono = "font-mono text-[length:var(--text-ui-tiny)] tracking-tight";
const paper = "bg-background border border-border/60 dark:bg-popover";
const clamp = (value: number, min: number, max: number) => Number.isNaN(value) ? min : Math.min(max, Math.max(min, value));
const pct = (value: number, total: number) => total > 0 ? clamp(value / total * 100, 0, 100) : 0;

export type SpanStatus = "running" | "completed" | "failed" | "stopped" | "skipped" | "recorded";

export interface TraceSpan {
  id: string;
  name: string;
  depth: number;
  startMs: number;
  durationMs?: number;
  status: SpanStatus;
}

const TONE: Record<SpanStatus, string> = {
  running: "bg-blue-500 dark:bg-blue-400",
  completed: "bg-foreground/35",
  failed: "bg-red-500/80",
  stopped: "bg-muted-foreground/50",
  skipped: "bg-muted-foreground/50",
  recorded: "bg-muted-foreground/50",
};

export function TraceWaterfall({
  spans,
  totalMs,
  visibleCount,
  heading = "Trace",
  renderRow,
  className,
  ...props
}: Omit<
  ComponentProps<"div">,
  "children" | "spans" | "totalMs" | "visibleCount"
> & {
  spans: readonly TraceSpan[];
  totalMs: number;
  visibleCount: number;
  heading?: ReactNode;
  renderRow?(item: TraceSpan, row: ReactElement<ComponentProps<"div">>): ReactNode;
}) {
  const span = totalMs || 1;

  return (
    <div
      data-slot="trace-waterfall"
      className={cn(
        paper,
        "flex w-full max-w-md flex-col gap-2 rounded-2xl p-4",
        className,
      )}
      {...props}
    >
      <div className="flex items-baseline justify-between pe-7">
        {heading}
        <span className={cn(mono, "text-muted-foreground tabular-nums")}>
          {totalMs}ms
        </span>
      </div>

      <div className="flex flex-col gap-1">
        {spans.slice(0, clamp(visibleCount, 0, spans.length)).map((item) => {
          const left = pct(item.startMs, span);
          const width = Math.max(1.5, pct(item.durationMs ?? 0, span));
          const row = (
            <div
              data-node-id={item.id}
              data-status={item.status}
              className="fade-in slide-in-from-left-1 animate-in fill-mode-both grid grid-cols-[7.5rem_1fr_minmax(2.5rem,max-content)] items-center gap-2 duration-300"
            >
              <span
                className="text-foreground/70 min-w-0 truncate text-left text-xs"
                title={item.name}
                style={{ paddingInlineStart: `${item.depth * 0.75}rem` }}
              >
                {item.name}
              </span>
              <span
                role="img"
                aria-label={`开始于 ${item.startMs} 毫秒，${item.durationMs === undefined ? "未记录完整时长" : `${item.durationMs} 毫秒`}`}
                className="relative flex h-4 min-w-0 items-center overflow-hidden"
              >
                <span
                  className={cn(
                    "absolute h-[7px] rounded-full transition-[width] duration-500 ease-out motion-reduce:transition-none",
                    TONE[item.status],
                    item.status === "running" && "animate-pulse",
                  )}
                  style={{ insetInlineStart: `min(${left}%, calc(100% - 2px))`, width: item.durationMs === undefined ? 2 : `${width}%` }}
                />
              </span>
              <span
                data-slot="trace-duration"
                className={cn(
                  mono,
                  "text-muted-foreground text-end tabular-nums",
                )}
              >
                {item.durationMs ?? "—"}
              </span>
            </div>
          );
          return <Fragment key={item.id}>{renderRow ? renderRow(item, row) : row}</Fragment>;
        })}
      </div>
    </div>
  );
}
