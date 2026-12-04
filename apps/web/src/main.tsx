import { ManagedRuntime } from "effect"
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { App } from "./App.tsx"
import { signedOut } from "./signedOut.vibe"
import "./main.css"

const layer = import.meta.env.DEV ? (await import("./dev/stub.vibe")).stub : signedOut
const runtime = ManagedRuntime.make(layer)

createRoot(document.getElementById("root")!).render(<StrictMode><App runtime={runtime} /></StrictMode>)
