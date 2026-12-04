// spec/handoff/index.md, "Sign-in from a terminal shows a device code, and only the person confirms it"; spec/chat/index.md, "Story: See what is running"; spec/chat/index.md, "Story: Decide what waits on me"
// @vitest-environment happy-dom
import { assert, describe, it } from "@effect/vitest"
import { type CellRef, type OrgId, type PersonId, Transport, type TransportShape } from "@vc/kit"
import { Effect, Layer, Logger, ManagedRuntime, Stream } from "effect"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, vi } from "vitest"
import { App } from "../src/App.tsx"
import { navigate } from "../src/location.ts"
import { type CodeAsk, Session, type Viewer } from "../src/session.vibe"

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true

const mara: Viewer = {
  id: "mara" as PersonId,
  name: "Mara Okafor",
  email: "mara@tidewater.example",
  staff: false,
  orgs: [{ id: "tidewater" as OrgId, name: "Tidewater Studio" }],
}

const asks: ReadonlyMap<string, CodeAsk> = new Map([
  ["HBRK-4471", { kind: "signIn", harness: "Claude Code", computer: "MacBook Air" }],
  ["KQ7M-2290", { kind: "pair", computer: "MacBook Pro", harness: "Codex CLI" }],
])

const session = (who: Viewer | undefined) =>
  Layer.succeed(Session, {
    viewer: Stream.concat(Stream.make(who), Stream.never),
    signIn: () => Effect.die("no sign-in in this journey"),
    signOut: () => Effect.void,
    askOf: (code: string) => Effect.succeed(asks.get(code) ?? ({ kind: "unknown" } as const)),
  })

type Served = (cell: CellRef, area: string) => Stream.Stream<{ readonly seq: number; readonly state: unknown }, unknown>

const forbidden = () => Stream.fail({ kind: "Forbidden" } as const)

const transport = (serve: Served): TransportShape => ({
  tool: () => Effect.succeed({ kind: "done", value: {}, seq: 1 }),
  watch: (cell, area) => serve(cell, area) as ReturnType<TransportShape["watch"]>,
})

const frame = (state: unknown) => Stream.concat(Stream.make({ seq: 1, state }), Stream.never)

const harbor = { id: "harbor", name: "Harbor Booking", running: 2, waiting: 0 }

const tidewater = (override: Partial<Record<string, ReturnType<Served>>> = {}): Served => (_cell, area) =>
  override[area] ?? ({
    identity: frame({ name: "Tidewater Studio", role: "Owner" }),
    projects: frame({ projects: [harbor] }),
  } as Partial<Record<string, ReturnType<Served>>>)[area] ?? forbidden()

const mounted: Array<() => Promise<void>> = []

afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount()
})

const open = (to: string, who: Viewer | undefined, serve: Served = forbidden) => {
  const logged: Array<string> = []
  const logger = Logger.layer([Logger.make(({ logLevel, message }) => void logged.push(`${logLevel} ${JSON.stringify(message)}`))])
  const runtime = ManagedRuntime.make(Layer.mergeAll(session(who), Layer.succeed(Transport, transport(serve)), logger))
  navigate(to, { replace: true })
  const host = document.createElement("div")
  document.body.append(host)
  const root = createRoot(host)
  act(() => root.render(<App runtime={runtime} />))
  mounted.push(async () => {
    act(() => root.unmount())
    host.remove()
    await runtime.dispose()
  })
  const text = () => document.body.textContent ?? ""
  const shows = (words: string) => vi.waitFor(() => assert.include(text(), words), { timeout: 2000 })
  return { text, shows, logged }
}

describe(`Sign-in from a terminal names the agent, the computer and the person (spec/handoff/index.md, "Sign-in from a terminal shows a device code, and only the person confirms it")`, () => {
  it("the confirm page names the agent and computer the code was shown on, and the person, whatever agent the link names", async () => {
    const page = open("/signin?code=HBRK-4471&agent=codex", mara)
    await page.shows("Claude Code on MacBook Air wants to sign in as Mara Okafor")
    assert.include(page.text(), "HBRK-4471")
    assert.notInclude(page.text(), "Codex")
  })

  it("signed out, the page names the agent and computer before the person signs in", async () => {
    const page = open("/signin?code=HBRK-4471&agent=codex", undefined)
    await page.shows("Claude Code on MacBook Air wants to sign in")
    assert.notInclude(page.text(), "Codex")
  })

  it("a code shown to pair a computer names that computer, the agent it runs and the person", async () => {
    const page = open("/signin?code=KQ7M-2290", mara)
    await page.shows("MacBook Pro wants to run Codex CLI for Mara Okafor")
  })

  it("a code that was never shown, or has expired, names no agent and says so", async () => {
    const page = open("/signin?code=ZZZZ-0000&agent=claude", mara)
    await page.shows("That code is wrong or expired. Run the command again.")
    assert.notInclude(page.text(), "wants to")
  })
})

describe(`An organisation the viewer may not see is not found, and a broken watch says so (spec/chat/index.md, "Story: See what is running")`, () => {
  it("an organisation the viewer may not see is not found, and nothing is logged", async () => {
    const page = open("/tidewater", mara, tidewater({ identity: forbidden() }))
    await page.shows("Not found")
    assert.deepStrictEqual(page.logged, [])
  })

  it("an organisation whose watch fails says the page could not load, never that it is not found, and logs why", async () => {
    const page = open("/tidewater", mara, tidewater({ identity: Stream.fail(new TypeError("Failed to fetch")) }))
    await page.shows("This page could not load")
    assert.notInclude(page.text(), "Not found")
    assert.isTrue(page.logged.some((line) => line.includes("watch failed") && line.includes("identity")), page.logged.join("\n"))
  })

  it("an organisation frame of another shape says the page could not load and logs the mismatch", async () => {
    const page = open("/tidewater", mara, tidewater({ identity: frame({ name: 7 }) }))
    await page.shows("This page could not load")
    assert.isTrue(page.logged.some((line) => line.includes("frame does not match frames.vibe")), page.logged.join("\n"))
  })

  it("a projects watch that dies says the page could not load and logs the defect", async () => {
    const page = open("/tidewater/harbor/chat", mara, tidewater({ projects: Stream.die(new Error("socket closed")) }))
    await page.shows("This page could not load")
    assert.isTrue(page.logged.some((line) => line.includes("watch failed") && line.includes("socket closed")), page.logged.join("\n"))
  })
})

const click = (label: string) => {
  const button = document.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)
  if (button === null) return assert.fail(`no button named ${label}`)
  act(() => button.click())
}

describe(`The Running drawer tells nothing running from a watch that failed (spec/chat/index.md, "Story: See what is running")`, () => {
  it("a running watch that fails says what is running could not load, never that nothing is running, and logs why", async () => {
    const page = open("/tidewater/harbor/chat", mara, tidewater({ chat: Stream.fail(new TypeError("Failed to fetch")) }))
    await page.shows("Harbor Booking")
    click("2 running")
    await page.shows("What is running could not load")
    assert.notInclude(page.text(), "Nothing is running")
    assert.isTrue(page.logged.some((line) => line.includes("watch failed") && line.includes("chat")), page.logged.join("\n"))
  })

  it("a running watch the viewer may not see shows nothing running, and nothing is logged", async () => {
    const page = open("/tidewater/harbor/chat", mara, tidewater())
    await page.shows("Harbor Booking")
    click("2 running")
    await page.shows("Nothing is running in Harbor Booking")
    assert.deepStrictEqual(page.logged, [])
  })
})

describe(`The bell tells nothing waiting from a watch that failed (spec/chat/index.md, "Story: Decide what waits on me")`, () => {
  it("a waiting watch that fails says what waits could not load and logs why", async () => {
    const page = open("/tidewater/harbor/chat", mara, tidewater({ approvals: Stream.fail(new TypeError("Failed to fetch")) }))
    await page.shows("Harbor Booking")
    click("0 waiting on you")
    await page.shows("What waits on you could not load")
    assert.isTrue(page.logged.some((line) => line.includes("watch failed") && line.includes("approvals")), page.logged.join("\n"))
  })
})
