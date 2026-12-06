// spec/handoff/index.md, "Story: Connect the agent I already use"
import { useState } from "react"
import { isVendor, type Vendor, vendors } from "./catalog.ts"
import { OnYourComputer, VendorPicker } from "./ConnectAgent.tsx"

export function Connect({ agent }: { readonly agent: string | null }) {
  const [picked, setPicked] = useState<Vendor | undefined>(undefined)
  const vendor = picked ?? (isVendor(agent) ? agent : "claude")
  const or = vendors[vendor].or
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-8 pt-2 sm:pt-10">
      <h1 className="text-2xl font-semibold tracking-tight">Use your agent</h1>
      <VendorPicker vendor={vendor} onPick={setPicked} />
      <OnYourComputer vendor={vendor} back="/connect" />
      {or ? <span className="text-sm text-muted-foreground">{or}</span> : null}
    </div>
  )
}
