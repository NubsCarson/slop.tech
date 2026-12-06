import { Skeleton } from "@repo/ui"
import type { Route } from "../routes.ts"

export function Outline({ route }: { readonly route: Route }) {
  return (
    <div aria-busy="true" aria-label={route.title} className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      <Skeleton className="h-8 w-1/3" />
      <Skeleton className="h-24" />
      <Skeleton className="h-24" />
      <Skeleton className="h-24 w-2/3" />
    </div>
  )
}
