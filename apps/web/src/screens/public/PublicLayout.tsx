// spec/handoff/index.md, "Story: Connect the agent I already use"
import { Button } from "@repo/ui"
import type { ReactNode } from "react"
import { Icon } from "../../Icon.tsx"
import { Link } from "../../Link.tsx"
import type { Place } from "../../routes.ts"
import type { Viewer } from "../../session.vibe"
import { to } from "../../shell/where.ts"

interface PublicLayoutProps {
  readonly place: Place
  readonly signinMode: string | null
  readonly viewer: Viewer | undefined
  readonly children: ReactNode
}

const navLink = "text-foreground no-underline hover:text-info aria-[current=page]:font-medium"

export function PublicLayout({ place, signinMode, viewer, children }: PublicLayoutProps) {
  const home = viewer === undefined ? undefined : to.home(viewer)
  return (
    <div className="flex min-h-dvh flex-col bg-background pt-safe-top">
      <header className="mx-auto flex w-full max-w-5xl items-center gap-4 px-4 py-3.5">
        <Link to="/" aria-label="slop.tech" className="flex items-center gap-2 px-1 py-0.5 font-semibold tracking-tight text-foreground no-underline">
          <Icon name="brand" className="size-5.5" />
          <span>slop.tech</span>
        </Link>
        <nav aria-label="Site" className="ml-auto flex items-center gap-3 text-sm whitespace-nowrap sm:gap-5 sm:text-base">
          <Link to="/pricing" className={navLink} aria-current={place === "pricing" ? "page" : undefined}>Pricing</Link>
          {home ? (
            <Button asChild size="sm"><Link to={home}>Open app</Link></Button>
          ) : (
            <>
              <Link to="/signin?mode=in" className={navLink} aria-current={place === "signin" && signinMode !== "join" ? "page" : undefined}>Sign in</Link>
              <Button asChild size="sm"><Link to="/signin?mode=join">Start free</Link></Button>
            </>
          )}
        </nav>
      </header>
      <main className="flex-1 px-4 pt-6 pb-16">{children}</main>
    </div>
  )
}
