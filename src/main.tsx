import { createRoot } from "react-dom/client"
import App from "./App.tsx"
import { registerServiceWorker } from "./pwa.ts"
import "./index.css"

const root = document.getElementById("root")
if (!root) throw new Error("Missing root element")
createRoot(root).render(<App />)
registerServiceWorker()
