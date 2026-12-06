// spec/projects/index.md, "Story: Start a project from a prompt"; spec/handoff/index.md, "Story: Connect the agent I already use"
import { Button, Textarea } from "@repo/ui"
import { useRef, useState } from "react"
import { Icon } from "../../Icon.tsx"
import { Link } from "../../Link.tsx"
import { navigate } from "../../location.ts"
import { usd } from "../../money.ts"
import type { Viewer } from "../../session.vibe"
import { builder, markupPercent, targets, vendors } from "./catalog.ts"
import { VendorMark } from "./VendorMark.tsx"

function Fan({ count, out }: { readonly count: number; readonly out: boolean }) {
  const h = count * 10
  return (
    <svg aria-hidden viewBox={`0 0 40 ${h}`} preserveAspectRatio="none" className="h-full w-full text-input">
      {Array.from({ length: count }, (_, i) => {
        const y = 5 + i * 10
        return <path key={i} d={out ? `M0 ${h / 2}C20 ${h / 2} 20 ${y} 40 ${y}` : `M0 ${y}C20 ${y} 20 ${h / 2} 40 ${h / 2}`} fill="none" stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
      })}
    </svg>
  )
}

const row = "flex min-h-9 min-w-0 items-center gap-1.5 text-xs leading-tight sm:min-h-10 sm:gap-2 sm:text-sm"

function Figure() {
  const from = Object.entries(vendors)
  return (
    <figure aria-label="From your agent or the browser to every platform" className="mx-auto grid w-full max-w-3xl grid-cols-[minmax(0,1fr)_clamp(1.5rem,9vw,6rem)_auto_clamp(1.5rem,9vw,6rem)_minmax(0,1fr)] items-stretch">
      <ul aria-label="From" className="grid auto-rows-fr">
        {from.map(([id, v]) => (
          <li key={id} className={`${row} justify-end text-right`}>
            <Link to={`/connect?agent=${id}`} className="inline-flex min-w-0 items-center gap-2 text-foreground no-underline hover:text-info">
              <span className="truncate">{v.name}</span>
              <VendorMark vendor={id as keyof typeof vendors} />
            </Link>
          </li>
        ))}
        <li className={`${row} justify-end`}><span>Browser</span><Icon name="globe" /></li>
      </ul>
      <Fan count={from.length + 1} out={false} />
      <div role="img" aria-label="VibeCloud" className="grid size-12 place-items-center self-center rounded-xl bg-primary text-primary-foreground sm:size-16">
        <Icon name="cloud" className="size-7" />
      </div>
      <Fan count={targets.length} out />
      <ul aria-label="To" className="grid auto-rows-fr">
        {targets.map(([name, icon], i) => (
          <li key={name} className={`${row} text-muted-foreground`}>
            <Icon name={icon} />
            <span className="text-foreground">{name}</span>
            {i === 0 ? <span className="flex items-center gap-1 text-xs"><Icon name="check" className="size-3" />Installable</span> : null}
          </li>
        ))}
      </ul>
    </figure>
  )
}

function PriceCard() {
  const fee = usd(builder.cents, 0)
  const cell = (big: string, small: string) => (
    <span className="flex flex-col gap-1">
      <span className="text-2xl font-medium tracking-tight tabular-nums sm:text-3xl">{big}</span>
      <span className="text-sm text-muted-foreground">{small}</span>
    </span>
  )
  return (
    <Link
      to="/pricing"
      aria-label={`Pricing: ${fee} per builder, a month; +${markupPercent}% on hosting and builds; +$0 on your own agent`}
      className="mx-auto grid w-full max-w-3xl grid-cols-3 gap-2 rounded-lg border border-border bg-card p-4 text-foreground no-underline transition-colors hover:border-input sm:gap-4 sm:px-6 sm:py-5"
    >
      {cell(fee, "per builder, a month")}
      {cell(`+${markupPercent}%`, "on hosting and builds")}
      {cell("+$0", "on your own agent")}
    </Link>
  )
}

export function Home({ viewer, kept }: { readonly viewer: Viewer | undefined; readonly kept: string | undefined }) {
  const [prompt, setPrompt] = useState(kept ?? "")
  const fieldRef = useRef<HTMLTextAreaElement>(null)
  const start = () => {
    const text = prompt.trim()
    if (!text) return fieldRef.current?.focus()
    const home = viewer?.orgs[0]
    navigate(home ? `/${encodeURIComponent(home.id)}` : "/signin?mode=join", { kept: { prompt: text } })
  }
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-12 pt-4 sm:gap-20 sm:pt-16">
      <section className="mx-auto flex w-full max-w-2xl flex-col gap-8">
        <h1 className="text-center text-4xl leading-none font-semibold tracking-tighter text-balance sm:text-5xl">What do you want to build?</h1>
        <form
          className="flex flex-col gap-2 rounded-lg border border-input bg-card p-2 focus-within:border-ring focus-within:ring-1 focus-within:ring-ring"
          onSubmit={(event) => { event.preventDefault(); start() }}
        >
          <Textarea
            ref={fieldRef}
            aria-label="What do you want to build?"
            placeholder="A booking page for my yoga studio with class passes"
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            onKeyDown={(event) => { if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) { event.preventDefault(); start() } }}
            className="min-h-24 resize-none border-0 bg-transparent text-base focus-visible:ring-0"
          />
          <div className="flex justify-end">
            <Button type="submit"><Icon name="arrow" className="size-3.5" />Start</Button>
          </div>
        </form>
      </section>
      <Figure />
      <PriceCard />
    </div>
  )
}
