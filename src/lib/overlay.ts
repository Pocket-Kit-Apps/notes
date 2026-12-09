const stack: Array<() => void> = []
let ignore = 0
let bound = false

export function bindOverlayHistory(): void {
  if (bound || typeof window === "undefined") return
  bound = true
  window.addEventListener("popstate", () => {
    if (ignore > 0) {
      ignore -= 1
      return
    }
    const close = stack.pop()
    close?.()
  })
}

/** Tie an open overlay to the Android back button. Call the returned function on close. */
export function retainOverlay(close: () => void): () => void {
  stack.push(close)
  history.pushState({ notesOverlay: stack.length }, "")
  let released = false
  return () => {
    if (released) return
    released = true
    const index = stack.lastIndexOf(close)
    if (index === -1) return
    stack.splice(index, 1)
    if (
      history.state &&
      typeof history.state === "object" &&
      "notesOverlay" in history.state
    ) {
      ignore += 1
      history.back()
    }
  }
}
