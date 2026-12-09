import { useCallback, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react"

export function Masonry<T>({
  items,
  columns,
  getId,
  estimate,
  render,
}: {
  items: T[]
  columns: number
  getId: (item: T) => string
  estimate: (item: T) => number
  render: (item: T) => ReactNode
}) {
  const heights = useRef(new Map<string, number>())
  const pending = useRef(new Map<string, number>())
  const frame = useRef(0)
  const [tick, setTick] = useState(0)

  const onHeight = useCallback((id: string, height: number) => {
    const known = heights.current.get(id)
    if (known != null && Math.abs(known - height) < 2) return
    pending.current.set(id, height)
    if (frame.current) return
    frame.current = window.requestAnimationFrame(() => {
      frame.current = 0
      let changed = false
      for (const [key, value] of pending.current) {
        const before = heights.current.get(key)
        if (before == null || Math.abs(before - value) >= 2) {
          heights.current.set(key, value)
          changed = true
        }
      }
      pending.current.clear()
      if (changed) setTick((value) => value + 1)
    })
  }, [])

  const packed = useMemo(() => {
    const cols: T[][] = Array.from({ length: Math.max(1, columns) }, () => [])
    const totals = Array.from({ length: Math.max(1, columns) }, () => 0)
    for (const item of items) {
      let target = 0
      for (let index = 1; index < totals.length; index += 1) {
        if (totals[index]! < totals[target]!) target = index
      }
      cols[target]!.push(item)
      totals[target]! += (heights.current.get(getId(item)) ?? estimate(item)) + 12
    }
    return cols
  }, [items, columns, estimate, getId, tick])

  return (
    <div className="flex items-start gap-2 sm:gap-3" data-columns={columns}>
      {packed.map((column, index) => (
        <div key={index} className="flex min-w-0 flex-1 flex-col gap-2 sm:gap-3">
          {column.map((item) => (
            <Measure key={getId(item)} id={getId(item)} onHeight={onHeight}>
              {render(item)}
            </Measure>
          ))}
        </div>
      ))}
    </div>
  )
}

function Measure({
  id,
  onHeight,
  children,
}: {
  id: string
  onHeight: (id: string, height: number) => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const node = ref.current
    if (!node) return
    const report = () => onHeight(id, node.getBoundingClientRect().height)
    report()
    const observer = new ResizeObserver(report)
    observer.observe(node)
    return () => observer.disconnect()
  }, [id, onHeight])
  return <div ref={ref}>{children}</div>
}
