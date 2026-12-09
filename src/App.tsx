import { AppShell } from "@/components/app-shell"
import { NotesProvider } from "@/store"

export default function App() {
  return (
    <NotesProvider>
      <AppShell />
    </NotesProvider>
  )
}
