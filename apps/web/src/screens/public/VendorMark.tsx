import { cn } from "@repo/ui"
import { type Vendor, vendors } from "./catalog.ts"

export function VendorMark({ vendor, large = false }: { readonly vendor: Vendor; readonly large?: boolean }) {
  return (
    <span
      role="img"
      aria-label={vendors[vendor].name}
      title={vendors[vendor].name}
      className={cn("inline-flex shrink-0 items-center justify-center rounded-md bg-muted font-mono font-semibold", large ? "size-9 text-sm" : "size-5 text-[0.5625rem] sm:size-6 sm:text-xs")}
    >
      {vendors[vendor].short}
    </span>
  )
}
