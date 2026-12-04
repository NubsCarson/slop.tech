// spec/handoff/index.md, "Story: Connect the agent I already use"; spec/projects/index.md, "Story: Start a project from a prompt"
import { useState } from "react"
import type { Kept } from "../../location.ts"
import { isVendor, type Vendor, vendors } from "./catalog.ts"
import { OnYourComputer, VendorPicker } from "./ConnectAgent.tsx"
import { Said } from "./Said.tsx"

const named = (prompt: string | undefined): Vendor | undefined =>
  (Object.keys(vendors) as Vendor[]).find((id) => prompt !== undefined && new RegExp(`\\b(${vendors[id].name}|${vendors[id].harness})\\b`, "i").test(prompt))

export function Start({ agent, kept }: { readonly agent: string | null; readonly kept: Kept }) {
  const [picked, setPicked] = useState<Vendor | undefined>(undefined)
  const vendor = picked ?? (isVendor(agent) ? agent : named(kept.prompt) ?? "claude")
  const or = vendors[vendor].or
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-8 pt-2 sm:pt-10">
      <h1 className="text-2xl font-semibold tracking-tight">Connect your agent</h1>
      <Said text={kept.prompt} />
      <VendorPicker vendor={vendor} onPick={setPicked} />
      <OnYourComputer vendor={vendor} back="/start" kept={kept} />
      {or ? <span className="text-sm text-muted-foreground">{or}</span> : null}
    </div>
  )
}
