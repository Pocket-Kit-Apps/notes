import { useMemo, useRef, useState, type HTMLAttributes } from "react"
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core"
import {
  SortableContext,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable"
import { Masonry } from "@/components/masonry"
import { NoteCard } from "@/components/note-card"
import { estimateNoteHeight, reorderList } from "@/lib/notes"
import type { Label, Note } from "@/types"

interface BoardProps {
  notes: Note[]
  labels: Label[]
  dark: boolean
  columns: number
  reorder: boolean
  trash?: boolean
  showArchiveBadge?: boolean
  onOpen: (note: Note) => void
  onTogglePin: (id: string) => void
  onToggleItem: (noteId: string, itemId: string) => void
  onFilterLabel: (labelId: string) => void
  onRestore: (id: string) => void
  onDeleteForever: (id: string) => void
  onUnarchive: (id: string) => void
  onReorder: (notes: Note[]) => void
}

export function NoteBoard(props: BoardProps) {
  const [override, setOverride] = useState<Note[] | null>(null)
  const shown = override ?? props.notes
  const shownRef = useRef(shown)
  shownRef.current = shown
  const [activeId, setActiveId] = useState<string | null>(null)
  const [activeWidth, setActiveWidth] = useState<number | null>(null)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const estimate = useMemo(() => estimateNoteHeight, [])
  const getId = useMemo(() => (note: Note) => note.id, [])

  const pinned = shown.filter((note) => note.pinned)
  const others = shown.filter((note) => !note.pinned)
  const grouped = props.reorder && pinned.length > 0
  const sections = grouped
    ? [
        { key: "pinned", title: "Pinned", notes: pinned },
        ...(others.length > 0
          ? [{ key: "others", title: "Others" as string | null, notes: others }]
          : []),
      ]
    : [{ key: "all", title: null, notes: shown }]

  function onDragStart(event: DragStartEvent) {
    const id = String(event.active.id)
    setActiveId(id)
    const element = document.querySelector(`[data-note-id="${CSS.escape(id)}"]`)
    setActiveWidth(element?.getBoundingClientRect().width ?? null)
  }

  function onDragOver(event: DragOverEvent) {
    if (!event.over) return
    const next = reorderList(shownRef.current, String(event.active.id), String(event.over.id))
    if (!next) return
    shownRef.current = next
    setOverride(next)
  }

  function onDragEnd(event: DragEndEvent) {
    const overId = event.over ? String(event.over.id) : null
    const next = overId
      ? reorderList(shownRef.current, String(event.active.id), overId) ?? shownRef.current
      : shownRef.current
    const changed = override != null
    setActiveId(null)
    setOverride(null)
    if (changed) props.onReorder(next)
  }

  function onDragCancel() {
    setActiveId(null)
    setOverride(null)
  }

  const active = shown.find((note) => note.id === activeId) ?? null

  const grid = (
    <div className="space-y-4">
      {sections.map((section) => (
        <section key={section.key}>
          {section.title ? (
            <h2 className="mb-2 px-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">
              {section.title}
            </h2>
          ) : null}
          {props.reorder ? (
            <SortableContext items={section.notes.map((note) => note.id)} strategy={rectSortingStrategy}>
              <Masonry
                items={section.notes}
                columns={props.columns}
                getId={getId}
                estimate={estimate}
                render={(note) => <SortableNote {...props} note={note} />}
              />
            </SortableContext>
          ) : (
            <Masonry
              items={section.notes}
              columns={props.columns}
              getId={getId}
              estimate={estimate}
              render={(note) => <StaticNote {...props} note={note} />}
            />
          )}
        </section>
      ))}
    </div>
  )

  if (!props.reorder) return grid

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={onDragCancel}
    >
      {grid}
      <DragOverlay dropAnimation={null}>
        {active ? (
          <div style={{ width: activeWidth ?? undefined }}>
            <StaticNote {...props} note={active} reorder overlay />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  )
}

function SortableNote(props: BoardProps & { note: Note }) {
  const sortable = useSortable({ id: props.note.id, animateLayoutChanges: () => false })
  return (
    <div ref={sortable.setNodeRef} className={sortable.isDragging ? "opacity-40" : undefined}>
      <StaticNote
        {...props}
        dragHandleProps={{ ...sortable.attributes, ...sortable.listeners }}
      />
    </div>
  )
}

function StaticNote({
  note,
  dragHandleProps,
  overlay = false,
  ...props
}: BoardProps & {
  note: Note
  overlay?: boolean
  dragHandleProps?: HTMLAttributes<HTMLButtonElement>
}) {
  return (
    <NoteCard
      note={note}
      labels={props.labels}
      dark={props.dark}
      reorder={props.reorder}
      trash={props.trash}
      overlay={overlay}
      archivedBadge={props.showArchiveBadge && note.archived}
      dragHandleProps={dragHandleProps}
      onOpen={() => props.onOpen(note)}
      onTogglePin={() => props.onTogglePin(note.id)}
      onToggleItem={(itemId) => props.onToggleItem(note.id, itemId)}
      onFilterLabel={props.onFilterLabel}
      onRestore={() => props.onRestore(note.id)}
      onDeleteForever={() => props.onDeleteForever(note.id)}
      onUnarchive={() => props.onUnarchive(note.id)}
    />
  )
}
