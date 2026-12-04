// spec/handoff/index.md, "Story: Connect the agent I already use"; spec/handoff/index.md, "Sign-in from a terminal shows a device code, and only the person confirms it"; spec/identity/index.md, "Story: Work as a team"; spec/chat/index.md, "Story: See what is running"; spec/chat/index.md, "Story: Decide what waits on me"; spec/prd/index.md, "Story: Follow a link both ways"; spec/review/index.md, "Story: Share a prototype with a client"; spec/chat/index.md, "Story: Talk to one chat per project"; spec/builds/index.md, "Story: Try it on a device I don't own"
// @vitest-environment happy-dom
import { assert, it } from "@effect/vitest"
import { type CellRef, type InstanceKey, type OrgId, type PersonId, reservedSlugs, Transport, type TransportShape } from "@vc/kit"
import { Effect, Layer, Logger, ManagedRuntime, Stream } from "effect"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, vi } from "vitest"
import { App } from "../src/App.tsx"
import { type ListRef, Lists } from "../src/frames.vibe"
import { navigate } from "../src/location.ts"
import { href, orgPlaces, type Pattern, routes } from "../src/routes.ts"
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

type Address = { readonly cell: CellRef; readonly area: string; readonly key: InstanceKey } | ListRef

type Served = (address: Address) => Stream.Stream<{ readonly seq: number; readonly state: unknown }, unknown>

const forbidden = () => Stream.fail({ kind: "Forbidden" } as const)

type Tool = TransportShape["tool"]

const accepts: Tool = () => Effect.succeed({ kind: "done", value: {}, seq: 1 })

const frame = (state: unknown) => Stream.concat(Stream.make({ seq: 1, state }), Stream.never)

const harbor = { id: "harbor", name: "Harbor Booking", running: 2, waiting: 0 }

const prdFrame = {
  sections: [
    { id: "overview", title: "What this is", links: [] },
    { id: "berths", title: "Berths", links: [{ spec: "berths", story: "berth rules" }] },
    { id: "booking", title: "Booking a stay", links: [{ spec: "booking", story: "s2" }, { spec: "booking", story: "s3" }] },
  ],
}

const nameOf = (address: Address) => ("cell" in address ? address.area : address.kind)

const spelled = (address: Address) => ("cell" in address ? `${JSON.stringify(address.cell)}/${address.area}/${address.key}` : JSON.stringify(address))

const hosted: Readonly<Record<string, unknown>> = {
  [spelled({ cell: { kind: "org", org: "tidewater" as OrgId }, area: "identity", key: "mara" as InstanceKey })]: { name: "Tidewater Studio", role: "Owner" },
  [spelled({ cell: { kind: "org", org: "tidewater" as OrgId }, area: "billing", key: "" as InstanceKey })]: { spentCents: 4312, capCents: 20000, month: "December" },
  [spelled({ kind: "projects", org: "tidewater" as OrgId })]: { projects: [harbor] },
  [spelled({ kind: "waiting", person: "mara" as PersonId })]: { waiting: [] },
  [spelled({ kind: "sections", org: "tidewater" as OrgId, project: "harbor" as never })]: prdFrame,
}

const tidewater = (override: Partial<Record<string, ReturnType<Served>>> = {}): Served => (address) => {
  const state = hosted[spelled(address)]
  return override[nameOf(address)] ?? (state === undefined ? forbidden() : frame(state))
}

const mounted: Array<() => Promise<void>> = []

afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount()
})

const open = (to: string, who: Viewer | undefined, serve: Served = forbidden, tool: Tool = accepts) => {
  const logged: Array<string> = []
  const asked: Array<string> = []
  const watch = (address: Address) => Stream.suspend(() => {
    asked.push(spelled(address))
    return serve(address)
  })
  const transport: TransportShape = { tool, watch: (cell, area, key) => watch({ cell, area, key }) as ReturnType<TransportShape["watch"]> }
  const logger = Logger.layer([Logger.make(({ logLevel, message }) => void logged.push(`${logLevel} ${JSON.stringify(message)}`))])
  const lists = Layer.succeed(Lists, { watch: (list: ListRef) => watch(list) as ReturnType<TransportShape["watch"]> })
  const runtime = ManagedRuntime.make(Layer.mergeAll(session(who), Layer.succeed(Transport, transport), lists, logger))
  navigate(to, { replace: true })
  const host = document.createElement("div")
  document.body.append(host)
  const root = createRoot(host)
  act(() => root.render(<App runtime={runtime} />))
  const close = async () => {
    act(() => root.unmount())
    host.remove()
    await runtime.dispose()
  }
  mounted.push(close)
  const text = () => document.body.textContent ?? ""
  const shows = (words: string) => vi.waitFor(() => assert.include(text(), words), { timeout: 2000 })
  const lands = (address: string) => vi.waitFor(() => assert.strictEqual(here(), address), { timeout: 2000 })
  return { text, shows, lands, logged, asked, close: () => close().then(() => void mounted.splice(mounted.indexOf(close), 1)) }
}

const here = () => `${window.location.pathname}${window.location.search}${window.location.hash}`

const click = (label: string) => {
  const button = document.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)
  if (button === null) return assert.fail(`no button named ${label}`)
  act(() => button.click())
}

const button = (words: string) => {
  const found = [...document.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === words)
  return found ?? assert.fail(`no button reading ${words}`)
}

const press = async (words: string, then: string) => {
  act(() => button(words).click())
  globalThis.IS_REACT_ACT_ENVIRONMENT = false
  try {
    await vi.waitFor(() => assert.include(document.body.textContent ?? "", then), { timeout: 2000 })
  } finally {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true
  }
}

const journey = 60_000

it(`Connect the agent I already use: a terminal's code opens a page that names the agent, the computer and the person from the code alone, Approve tells a wrong code from a failure to reach VibeCloud, and the way back goes only to this site (spec/handoff/index.md, "Story: Connect the agent I already use"; spec/handoff/index.md, "Sign-in from a terminal shows a device code, and only the person confirms it")`, async () => {
  const signingIn = open("/signin?code=HBRK-4471&agent=codex", mara)
  await signingIn.shows("Claude Code on MacBook Air wants to sign in as Mara Okafor")
  assert.include(signingIn.text(), "HBRK-4471")
  assert.notInclude(signingIn.text(), "Codex")
  await signingIn.close()

  const signedOut = open("/signin?code=HBRK-4471&agent=codex", undefined)
  await signedOut.shows("Claude Code on MacBook Air wants to sign in")
  assert.notInclude(signedOut.text(), "Codex")
  await signedOut.close()

  const pairing = open("/signin?code=KQ7M-2290", mara)
  await pairing.shows("MacBook Pro wants to run Codex CLI for Mara Okafor")
  await pairing.close()

  const unknown = open("/signin?code=ZZZZ-0000&agent=claude", mara)
  await unknown.shows("That code is wrong or expired. Run the command again.")
  assert.notInclude(unknown.text(), "wants to")
  await unknown.close()

  const rejected = open("/signin?code=HBRK-4471", mara, forbidden, () => Effect.succeed({ kind: "refused", why: { kind: "Rejected", event: "confirm" } }))
  await rejected.shows("wants to sign in as Mara Okafor")
  await press("Approve", "That code is wrong or expired. Run the command again.")
  assert.isTrue(button("Approve").disabled)
  assert.deepStrictEqual(rejected.logged, [])
  await rejected.close()

  let calls = 0
  const flaky: Tool = (...args) => (++calls === 1 ? Effect.die(new TypeError("Failed to fetch")) : accepts(...args))
  const unreachable = open("/signin?code=HBRK-4471", mara, forbidden, flaky)
  await unreachable.shows("wants to sign in as Mara Okafor")
  await press("Approve", "Could not reach VibeCloud. Try again.")
  assert.notInclude(unreachable.text(), "wrong or expired")
  assert.isTrue(unreachable.logged.some((line) => line.includes("device code confirm failed") && line.includes("Failed to fetch")), unreachable.logged.join("\n"))
  assert.isFalse(button("Approve").disabled)
  await press("Approve", "You can go back to your terminal.")
  assert.strictEqual(calls, 2)
  await unreachable.close()

  for (const [why, tool, logged] of [
    ["NotPermitted", () => Effect.fail({ kind: "NotPermitted", needs: "a session" }), "device code confirm failed"],
    ["NoLease", () => Effect.succeed({ kind: "refused", why: { kind: "NoLease" } }), "device code confirm refused"],
  ] as const) {
    const refused = open("/signin?code=HBRK-4471", mara, forbidden, tool as Tool)
    await refused.shows("wants to sign in as Mara Okafor")
    await press("Approve", "VibeCloud could not confirm the code just now. Try again.")
    assert.notInclude(refused.text(), "wrong or expired", why)
    assert.isTrue(refused.logged.some((line) => line.includes(logged) && line.includes(why)), refused.logged.join("\n"))
    assert.isFalse(button("Approve").disabled, why)
    await refused.close()
  }

  const origin = window.location.origin
  for (const back of [`${origin}//evil.example`, "//evil.example/x", `${origin}/\\evil.example`, "/\\evil.example", "https://evil.example/x"]) {
    const page = open(`/signin?code=HBRK-4471&back=${encodeURIComponent(back)}`, mara)
    await page.shows("wants to sign in as Mara Okafor")
    await press("Approve", "You can go back to your terminal.")
    assert.strictEqual(window.location.pathname, "/signin", back)
    await page.close()
  }
  for (const [back, lands] of [[`${origin}/tidewater/agents?x=1`, "/tidewater/agents?x=1"], ["/tidewater/harbor/chat", "/tidewater/harbor/chat"]] as const) {
    const page = open(`/signin?code=HBRK-4471&back=${encodeURIComponent(back)}`, mara, tidewater())
    await page.shows("wants to sign in as Mara Okafor")
    act(() => button("Approve").click())
    await page.lands(lands)
    await page.close()
  }
}, journey)

it(`Work as a team: a member's org opens with their own membership, its bill and its lists, an org they may not see is not found, a watch that fails or is refused says the page could not load, and no org takes the address of one of the site's own pages (spec/identity/index.md, "Story: Work as a team")`, async () => {
  const member = open("/tidewater/harbor/chat", mara, tidewater())
  await member.shows("Harbor Booking")
  await vi.waitFor(() => assert.strictEqual(member.asked.length, 4))
  assert.sameMembers(member.asked, [
    spelled({ cell: { kind: "org", org: "tidewater" as OrgId }, area: "identity", key: "mara" as InstanceKey }),
    spelled({ cell: { kind: "org", org: "tidewater" as OrgId }, area: "billing", key: "" as InstanceKey }),
    spelled({ kind: "projects", org: "tidewater" as OrgId }),
    spelled({ kind: "waiting", person: "mara" as PersonId }),
  ])
  assert.deepStrictEqual(member.logged, [])
  await member.close()

  const outsider = open("/tidewater", mara, tidewater({ identity: forbidden() }))
  await outsider.shows("Not found")
  assert.deepStrictEqual(outsider.asked.filter((address) => address.includes("tidewater")), [spelled({ cell: { kind: "org", org: "tidewater" as OrgId }, area: "identity", key: "mara" as InstanceKey })])
  assert.deepStrictEqual(outsider.logged, [])
  await outsider.close()

  for (const [to, served, why] of [
    ["/tidewater", { identity: Stream.fail(new TypeError("Failed to fetch")) }, ["watch failed", "identity"]],
    ["/tidewater", { identity: frame({ name: 7 }) }, ["frame does not match frames.vibe"]],
    ["/tidewater/harbor/chat", { projects: Stream.die(new Error("socket closed")) }, ["watch failed", "socket closed"]],
    ["/tidewater", { projects: forbidden() }, ["watch refused", "projects"]],
  ] as const) {
    const broken = open(to, mara, tidewater(served))
    await broken.shows("This page could not load")
    assert.notInclude(broken.text(), "Not found")
    assert.isTrue(broken.logged.some((line) => why.every((part) => line.includes(part))), broken.logged.join("\n"))
    await broken.close()
  }

  const own = (Object.keys(routes) as Pattern[]).filter((pattern) => !pattern.startsWith("/:") && pattern !== "/")
  for (const pattern of own) {
    for (const [value] of orgPlaces) {
      const page = open(href(pattern, { link: value, ask: value, section: value }), undefined, tidewater())
      await vi.waitFor(() => assert.strictEqual(document.title, `${routes[pattern].title} · VibeCloud`, pattern))
      assert.isFalse(page.asked.some((address) => address.includes(`"org":"${value}"`)), pattern)
      await page.close()
    }
  }
  const flushed = () => act(async () => await Promise.resolve())
  const orgOf = (name: string) => `"org":"${name}"`
  for (const slug of reservedSlugs) {
    for (const path of [`/${slug}`, ...orgPlaces.map(([place]) => `/${slug}/${place}`), `/${slug}/harbor`, `/${slug}/harbor/chat`, `/${slug}/harbor/settings/code`]) {
      const page = open(path, mara, tidewater())
      await flushed()
      assert.isFalse(page.asked.some((address) => address.includes(orgOf(slug))), path)
      assert.isTrue(here() === path || !here().startsWith(`/${slug}/`), `${path} became ${here()}`)
      await page.close()
    }
  }
  for (const path of ["/tidewater", ...orgPlaces.map(([place]) => `/tidewater/${place}`), "/tidewater/harbor/chat"]) {
    const page = open(path, mara, tidewater())
    await flushed()
    assert.isTrue(page.asked.some((address) => address.includes(orgOf("tidewater"))), path)
    await page.close()
  }
  const project = open("/tidewater/harbor", mara, tidewater())
  await project.lands("/tidewater/harbor/chat")
}, journey)

it(`See what is running: the Running drawer lists what runs under the project, says when nothing does, and never calls a watch that failed or was refused empty (spec/chat/index.md, "Story: See what is running")`, async () => {
  const idle = open("/tidewater/harbor/chat", mara, tidewater({ running: frame({ running: [] }) }))
  await idle.shows("Harbor Booking")
  click("2 running")
  await idle.shows("Nothing is running in Harbor Booking")
  assert.deepStrictEqual(idle.logged, [])
  await idle.close()

  for (const [served, says, why] of [
    [Stream.fail(new TypeError("Failed to fetch")), "What is running could not load", "watch failed"],
    [undefined, "What is running in Harbor Booking is not shown to you", "watch refused"],
  ] as const) {
    const page = open("/tidewater/harbor/chat", mara, served === undefined ? tidewater() : tidewater({ running: served }))
    await page.shows("Harbor Booking")
    click("2 running")
    await page.shows(says)
    assert.notInclude(page.text(), "Nothing is running")
    assert.isTrue(page.logged.some((line) => line.includes(why) && line.includes("running")), page.logged.join("\n"))
    await page.close()
  }
}, journey)

it(`Decide what waits on me: the bell names no count until its watch answers, then counts what waits, and never calls a watch that failed or was refused empty (spec/chat/index.md, "Story: Decide what waits on me")`, async () => {
  const loading = open("/tidewater/harbor/chat", mara, tidewater({ waiting: Stream.never }))
  await loading.shows("Harbor Booking")
  assert.isNotNull(document.querySelector('button[aria-label="Waiting on you"]'))
  assert.isNull(document.querySelector('button[aria-label="0 waiting on you"]'))
  await loading.close()

  const answered = open("/tidewater/harbor/chat", mara, tidewater())
  await answered.shows("Harbor Booking")
  await vi.waitFor(() => assert.isNotNull(document.querySelector('button[aria-label="0 waiting on you"]')))
  click("0 waiting on you")
  await answered.shows("Nothing waits on you")
  await answered.close()

  for (const [served, label, says, why] of [
    [Stream.fail(new TypeError("Failed to fetch")), "Waiting on you could not load", "What waits on you could not load", "watch failed"],
    [forbidden(), "Waiting on you is not shown", "What waits on you is not shown to you", "watch refused"],
  ] as const) {
    const page = open("/tidewater/harbor/chat", mara, tidewater({ waiting: served }))
    await page.shows("Harbor Booking")
    await vi.waitFor(() => assert.isNotNull(document.querySelector(`button[aria-label="${label}"]`)))
    assert.isNull(document.querySelector('button[aria-label="0 waiting on you"]'))
    click(label)
    await page.shows(says)
    assert.notInclude(page.text(), "Nothing waits on you")
    assert.isTrue(page.logged.some((line) => line.includes(why) && line.includes("waiting")), page.logged.join("\n"))
    await page.close()
  }
}, journey)

it(`Follow a link both ways: a story link opens the PRD section that links the story once the PRD loads, keeping the address's query, and opens the PRD itself when its sections cannot be read (spec/prd/index.md, "Story: Follow a link both ways")`, async () => {
  const loading = open("/tidewater/harbor?x=1#specs/s2", mara, tidewater({ sections: Stream.never }))
  await loading.shows("Harbor Booking")
  assert.strictEqual(here(), "/tidewater/harbor/prd?x=1#specs/s2")
  await loading.close()

  const loaded = open("/tidewater/harbor?x=1#specs/s2", mara, tidewater())
  await loaded.lands("/tidewater/harbor/prd/booking?story=s2")
  assert.deepStrictEqual(loaded.logged, [])
  await loaded.close()

  const encoded = open("/tidewater/harbor/chat#specs/berth%20rules", mara, tidewater())
  await encoded.lands("/tidewater/harbor/prd/berths?story=berth+rules")
  assert.notInclude(here(), "%25")
  await encoded.close()

  for (const [served, why] of [
    [frame({ sections: [{ id: "booking", stories: [2, 3] }] }), "\"name\":\"sections\""],
    [Stream.fail(new TypeError("Failed to fetch")), "Failed to fetch"],
    [Stream.die(new Error("socket closed")), "socket closed"],
  ] as const) {
    const page = open("/tidewater/harbor/chat#specs/s2", mara, tidewater({ sections: served }))
    await page.lands("/tidewater/harbor/prd")
    assert.isTrue(page.logged.some((line) => line.startsWith("Error") && line.includes(why)), page.logged.join("\n"))
    await page.close()
  }

  const unread = open("/tidewater/fieldnotes/chat#specs/s2", mara, tidewater())
  await unread.lands("/tidewater/fieldnotes/prd")
  await unread.shows("Not found")
  assert.deepStrictEqual(unread.logged, [])
}, journey)

it(`Share a prototype with a client: an old review link opens the review it names on this site, and a link of dot segments names no review (spec/review/index.md, "Story: Share a prototype with a client")`, async () => {
  for (const hash of ["#review/%2E%2E", "#review/..", "#review/.", "#review/%2e"]) {
    const page = open(`/tidewater/harbor/chat${hash}`, mara, tidewater())
    await page.shows("Harbor Booking")
    assert.strictEqual(here(), `/tidewater/harbor/chat${hash}`)
    await page.close()
  }
  const page = open("/tidewater/harbor/chat#review/%2F%2Fevil.com", mara, tidewater())
  await page.lands("/r/%2F%2Fevil.com")
  assert.isNotNull(document.querySelector('[aria-label="Review"]'))
}, journey)

it(`Talk to one chat per project: a project's address and an old thread link open that chat on this site, as the ids they name, and a link of dot segments stays in its project (spec/chat/index.md, "Story: Talk to one chat per project")`, async () => {
  for (const path of ["//evil.example/x", "//evil.example//x/", "///evil.example/x?y=1"]) {
    const page = open(`${window.location.origin}${path}`, mara, tidewater())
    await vi.waitFor(() => assert.match(window.location.pathname, /^\/evil\.example\/x\/chat$/))
    assert.strictEqual(new URL(window.location.href).origin, window.location.origin)
    await page.close()
  }

  const spaced = open("/tidewater/har%20bor?x=1", mara, tidewater({ projects: frame({ projects: [{ ...harbor, id: "har bor" }] }) }))
  await spaced.lands("/tidewater/har%20bor/chat?x=1")
  await spaced.shows("Harbor Booking")
  await spaced.close()

  for (const hash of ["#chat/../../x", "#chat/%2E%2E/%2E%2E/x", "#settings/.."]) {
    const page = open(`/tidewater/harbor/chat${hash}`, mara, tidewater())
    await page.shows("Harbor Booking")
    assert.strictEqual(here(), `/tidewater/harbor/chat${hash}`)
    await page.close()
  }

  const thread = open("/tidewater/harbor/prd#chat/t%2F4%20b", mara, tidewater())
  await thread.lands("/tidewater/harbor/chat/t%2F4%20b")
  await thread.shows("Harbor Booking")
}, journey)

it(`Try it on a device I don't own: an old device-run link opens that device's session on Ship, and any other name, inherited object names too, opens the web target (spec/builds/index.md, "Story: Try it on a device I don't own")`, async () => {
  const expected = [["ios", "ios"], ["desktop", "macos"], ["__proto__", "web"], ["constructor", "web"], ["toString", "web"], ["hasOwnProperty", "web"]] as const
  for (const [device, target] of expected) {
    const page = open(`/tidewater/harbor#runs?device=${device}`, mara, tidewater())
    await page.lands(`/tidewater/harbor/ship/${target}?session=${device}`)
    await page.close()
  }
}, journey)
