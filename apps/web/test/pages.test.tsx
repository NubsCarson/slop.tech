// spec/handoff/index.md, "Sign-in from a terminal shows a device code, and only the person confirms it"; spec/chat/index.md, "Story: See what is running"; spec/chat/index.md, "Story: Decide what waits on me"; spec/prd/index.md, "Story: Follow a link both ways"; spec/review/index.md, "Story: Share a prototype with a client"; spec/chat/index.md, "Story: Talk to one chat per project"; spec/builds/index.md, "Story: Try it on a device I don't own"; spec/identity/index.md, "Story: Work as a team"
// @vitest-environment happy-dom
import { assert, describe, it } from "@effect/vitest"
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
  it("the shell asks the org for the viewer's own membership and the org's bill, and the read models for the lists", async () => {
    const page = open("/tidewater/harbor/chat", mara, tidewater())
    await page.shows("Harbor Booking")
    await vi.waitFor(() => assert.strictEqual(page.asked.length, 4))
    assert.sameMembers(page.asked, [
      spelled({ cell: { kind: "org", org: "tidewater" as OrgId }, area: "identity", key: "mara" as InstanceKey }),
      spelled({ cell: { kind: "org", org: "tidewater" as OrgId }, area: "billing", key: "" as InstanceKey }),
      spelled({ kind: "projects", org: "tidewater" as OrgId }),
      spelled({ kind: "waiting", person: "mara" as PersonId }),
    ])
    assert.deepStrictEqual(page.logged, [])
  })

  it("an organisation the viewer may not see is not found, its lists and bill are never asked for, and nothing is logged", async () => {
    const page = open("/tidewater", mara, tidewater({ identity: forbidden() }))
    await page.shows("Not found")
    assert.deepStrictEqual(page.asked.filter((address) => address.includes("tidewater")), [spelled({ cell: { kind: "org", org: "tidewater" as OrgId }, area: "identity", key: "mara" as InstanceKey })])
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

  it("a projects list refused to a member says the page could not load, never that nothing is there, and logs the refusal", async () => {
    const page = open("/tidewater", mara, tidewater({ projects: forbidden() }))
    await page.shows("This page could not load")
    assert.isTrue(page.logged.some((line) => line.includes("watch refused") && line.includes("projects")), page.logged.join("\n"))
  })
})

describe(`The Running drawer tells nothing running from a watch that failed (spec/chat/index.md, "Story: See what is running")`, () => {
  it("a running watch that fails says what is running could not load, never that nothing is running, and logs why", async () => {
    const page = open("/tidewater/harbor/chat", mara, tidewater({ running: Stream.fail(new TypeError("Failed to fetch")) }))
    await page.shows("Harbor Booking")
    click("2 running")
    await page.shows("What is running could not load")
    assert.notInclude(page.text(), "Nothing is running")
    assert.isTrue(page.logged.some((line) => line.includes("watch failed") && line.includes("running")), page.logged.join("\n"))
  })

  it("a running watch refused to a member says it is not shown, never that nothing is running, and logs the refusal", async () => {
    const page = open("/tidewater/harbor/chat", mara, tidewater())
    await page.shows("Harbor Booking")
    click("2 running")
    await page.shows("What is running in Harbor Booking is not shown to you")
    assert.notInclude(page.text(), "Nothing is running")
    assert.isTrue(page.logged.some((line) => line.includes("watch refused") && line.includes("running")), page.logged.join("\n"))
  })

  it("a project with nothing running says so", async () => {
    const page = open("/tidewater/harbor/chat", mara, tidewater({ running: frame({ running: [] }) }))
    await page.shows("Harbor Booking")
    click("2 running")
    await page.shows("Nothing is running in Harbor Booking")
    assert.deepStrictEqual(page.logged, [])
  })
})

describe(`The bell tells nothing waiting from a watch that failed (spec/chat/index.md, "Story: Decide what waits on me")`, () => {
  it("a waiting watch that fails says what waits could not load and logs why", async () => {
    const page = open("/tidewater/harbor/chat", mara, tidewater({ waiting: Stream.fail(new TypeError("Failed to fetch")) }))
    await page.shows("Harbor Booking")
    await vi.waitFor(() => assert.isNotNull(document.querySelector('button[aria-label="Waiting on you could not load"]')))
    assert.isNull(document.querySelector('button[aria-label="0 waiting on you"]'))
    click("Waiting on you could not load")
    await page.shows("What waits on you could not load")
    assert.isTrue(page.logged.some((line) => line.includes("watch failed") && line.includes("waiting")), page.logged.join("\n"))
  })

  it("a waiting watch that is refused names no count, says what waits is not shown, and logs the refusal", async () => {
    const page = open("/tidewater/harbor/chat", mara, tidewater({ waiting: forbidden() }))
    await page.shows("Harbor Booking")
    await vi.waitFor(() => assert.isNotNull(document.querySelector('button[aria-label="Waiting on you is not shown"]')))
    assert.isNull(document.querySelector('button[aria-label="0 waiting on you"]'))
    click("Waiting on you is not shown")
    await page.shows("What waits on you is not shown to you")
    assert.notInclude(page.text(), "Nothing waits on you")
    assert.isTrue(page.logged.some((line) => line.includes("watch refused") && line.includes("waiting")), page.logged.join("\n"))
  })

  it("while the waiting watch loads the bell names no count", async () => {
    const page = open("/tidewater/harbor/chat", mara, tidewater({ waiting: Stream.never }))
    await page.shows("Harbor Booking")
    assert.isNotNull(document.querySelector('button[aria-label="Waiting on you"]'))
    assert.isNull(document.querySelector('button[aria-label="0 waiting on you"]'))
  })

  it("the bell counts what waits once the watch answers", async () => {
    const page = open("/tidewater/harbor/chat", mara, tidewater())
    await page.shows("Harbor Booking")
    await vi.waitFor(() => assert.isNotNull(document.querySelector('button[aria-label="0 waiting on you"]')))
    click("0 waiting on you")
    await page.shows("Nothing waits on you")
  })
})

describe(`Approving a device code tells a wrong code from a failure to reach VibeCloud (spec/handoff/index.md, "Sign-in from a terminal shows a device code, and only the person confirms it")`, () => {
  it("a code the sign-in server rejects is wrong or expired, nothing is logged, and Approve stays off", async () => {
    const page = open("/signin?code=HBRK-4471", mara, forbidden, () => Effect.succeed({ kind: "refused", why: { kind: "Rejected", event: "confirm" } }))
    await page.shows("wants to sign in as Mara Okafor")
    await press("Approve", "That code is wrong or expired. Run the command again.")
    assert.isTrue(button("Approve").disabled)
    assert.deepStrictEqual(page.logged, [])
  })

  it("a network failure says VibeCloud could not be reached, logs why, and Approve works again", async () => {
    let calls = 0
    const tool: Tool = (...args) => (++calls === 1 ? Effect.die(new TypeError("Failed to fetch")) : accepts(...args))
    const page = open("/signin?code=HBRK-4471", mara, forbidden, tool)
    await page.shows("wants to sign in as Mara Okafor")
    await press("Approve", "Could not reach VibeCloud. Try again.")
    assert.notInclude(page.text(), "wrong or expired")
    assert.isTrue(page.logged.some((line) => line.includes("device code confirm failed") && line.includes("Failed to fetch")), page.logged.join("\n"))
    assert.isFalse(button("Approve").disabled)
    await press("Approve", "You can go back to your terminal.")
    assert.strictEqual(calls, 2)
  })

  it("a refusal other than a wrong code, such as NotPermitted, is logged and may be tried again, never called wrong or expired", async () => {
    const page = open("/signin?code=HBRK-4471", mara, forbidden, () => Effect.fail({ kind: "NotPermitted", needs: "a session" }))
    await page.shows("wants to sign in as Mara Okafor")
    await press("Approve", "VibeCloud could not confirm the code just now. Try again.")
    assert.notInclude(page.text(), "wrong or expired")
    assert.isTrue(page.logged.some((line) => line.includes("device code confirm failed") && line.includes("NotPermitted")), page.logged.join("\n"))
    assert.isFalse(button("Approve").disabled)
  })

  it("a NoLease reply is logged and may be tried again, never called wrong or expired", async () => {
    const page = open("/signin?code=HBRK-4471", mara, forbidden, () => Effect.succeed({ kind: "refused", why: { kind: "NoLease" } }))
    await page.shows("wants to sign in as Mara Okafor")
    await press("Approve", "VibeCloud could not confirm the code just now. Try again.")
    assert.isTrue(page.logged.some((line) => line.includes("device code confirm refused") && line.includes("NoLease")), page.logged.join("\n"))
    assert.isFalse(button("Approve").disabled)
  })
})

describe(`A story link opens its PRD section (spec/prd/index.md, "Story: Follow a link both ways")`, () => {
  it("a story link waits for the PRD while it loads, keeping the address's query, then opens the section that links the story", async () => {
    const loading = open("/tidewater/harbor?x=1#specs/s2", mara, tidewater({ sections: Stream.never }))
    await loading.shows("Harbor Booking")
    assert.strictEqual(here(), "/tidewater/harbor/prd?x=1#specs/s2")
    await loading.close()
    const page = open("/tidewater/harbor?x=1#specs/s2", mara, tidewater())
    await page.lands("/tidewater/harbor/prd/booking?story=s2")
    assert.deepStrictEqual(page.logged, [])
  })

  it("a story whose name is percent-encoded in the link opens its section once, not encoded twice", async () => {
    const page = open("/tidewater/harbor/chat#specs/berth%20rules", mara, tidewater())
    await page.lands("/tidewater/harbor/prd/berths?story=berth+rules")
    assert.notInclude(here(), "%25")
  })

  it("a PRD frame of another shape is logged as an error and the link opens the PRD itself", async () => {
    const page = open("/tidewater/harbor/chat#specs/s2", mara, tidewater({ sections: frame({ sections: [{ id: "booking", stories: [2, 3] }] }) }))
    await page.lands("/tidewater/harbor/prd")
    assert.isTrue(page.logged.some((line) => line.startsWith("Error") && line.includes("\"name\":\"sections\"")), page.logged.join("\n"))
  })

  for (const [how, served, why] of [["fails", Stream.fail(new TypeError("Failed to fetch")), "Failed to fetch"], ["dies", Stream.die(new Error("socket closed")), "socket closed"]] as const) {
    it(`a PRD watch whose connection ${how} is logged as an error and the link opens the PRD itself`, async () => {
      const page = open("/tidewater/harbor/chat#specs/s2", mara, tidewater({ sections: served }))
      await page.lands("/tidewater/harbor/prd")
      assert.isTrue(page.logged.some((line) => line.startsWith("Error") && line.includes(why)), page.logged.join("\n"))
    })
  }

  it("a project whose PRD this viewer cannot read opens the PRD itself, with nothing logged", async () => {
    const page = open("/tidewater/fieldnotes/chat#specs/s2", mara, tidewater())
    await page.lands("/tidewater/fieldnotes/prd")
    await page.shows("Not found")
    assert.deepStrictEqual(page.logged, [])
  })
})

describe(`An old review link opens the review it names (spec/review/index.md, "Story: Share a prototype with a client")`, () => {
  it("a link id of dot segments names no review, so the page stays where it is", async () => {
    for (const hash of ["#review/%2E%2E", "#review/..", "#review/.", "#review/%2e"]) {
      const page = open(`/tidewater/harbor/chat${hash}`, mara, tidewater())
      await page.shows("Harbor Booking")
      assert.strictEqual(here(), `/tidewater/harbor/chat${hash}`)
      await page.close()
    }
  })

  it("a link id with encoded slashes stays one segment of this site's review path", async () => {
    const page = open("/tidewater/harbor/chat#review/%2F%2Fevil.com", mara, tidewater())
    await page.lands("/r/%2F%2Fevil.com")
    assert.isNotNull(document.querySelector('[aria-label="Review"]'))
  })
})

describe(`A project's address opens its chat on this site (spec/chat/index.md, "Story: Talk to one chat per project")`, () => {
  it("a project address that starts with two slashes opens that project's chat here, never another host", async () => {
    for (const path of ["//evil.example/x", "//evil.example//x/", "///evil.example/x?y=1"]) {
      const page = open(`${window.location.origin}${path}`, mara, tidewater())
      await vi.waitFor(() => assert.match(window.location.pathname, /^\/evil\.example\/x\/chat$/))
      assert.strictEqual(new URL(window.location.href).origin, window.location.origin)
      await page.close()
    }
  })

  it("a project address with encoded characters opens the chat of the project it names", async () => {
    const page = open("/tidewater/har%20bor?x=1", mara, tidewater({ projects: frame({ projects: [{ ...harbor, id: "har bor" }] }) }))
    await page.lands("/tidewater/har%20bor/chat?x=1")
    await page.shows("Harbor Booking")
  })
})

describe(`An old thread link opens the thread it names (spec/chat/index.md, "Story: Talk to one chat per project")`, () => {
  it("a thread link of dot segments names no thread, so the page stays in its project", async () => {
    for (const hash of ["#chat/../../x", "#chat/%2E%2E/%2E%2E/x", "#settings/.."]) {
      const page = open(`/tidewater/harbor/chat${hash}`, mara, tidewater())
      await page.shows("Harbor Booking")
      assert.strictEqual(here(), `/tidewater/harbor/chat${hash}`)
      await page.close()
    }
  })

  it("a thread id with encoded characters reaches the chat as the id the link named", async () => {
    const page = open("/tidewater/harbor/prd#chat/t%2F4%20b", mara, tidewater())
    await page.lands("/tidewater/harbor/chat/t%2F4%20b")
    await page.shows("Harbor Booking")
  })
})

describe(`An old device-run link opens that device's session on Ship (spec/builds/index.md, "Story: Try it on a device I don't own")`, () => {
  it("a known device opens its target, and any other name, inherited object names too, opens the web target", async () => {
    const expected = [["ios", "ios"], ["desktop", "macos"], ["__proto__", "web"], ["constructor", "web"], ["toString", "web"], ["hasOwnProperty", "web"]] as const
    for (const [device, target] of expected) {
      const page = open(`/tidewater/harbor#runs?device=${device}`, mara, tidewater())
      await page.lands(`/tidewater/harbor/ship/${target}?session=${device}`)
      await page.close()
    }
  })
})

describe(`A device sign-in goes back only to this site (spec/handoff/index.md, "Sign-in from a terminal shows a device code, and only the person confirms it")`, () => {
  it("a way back whose path starts with two slashes, or names another host, is refused after Approve, and one on this site is followed", async () => {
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
  })
})

describe(`An org's name never takes an address of the site's own pages (spec/identity/index.md, "Story: Work as a team")`, () => {
  const titled = () => document.title

  it("each page under a name of its own opens itself, whatever its parameters", async () => {
    const own = (Object.keys(routes) as Pattern[]).filter((pattern) => !pattern.startsWith("/:") && pattern !== "/")
    for (const pattern of own) {
      for (const [value] of orgPlaces) {
        const page = open(href(pattern, { link: value, ask: value, section: value }), undefined, tidewater())
        await vi.waitFor(() => assert.strictEqual(titled(), `${routes[pattern].title} · VibeCloud`, pattern))
        assert.isFalse(page.asked.some((address) => address.includes(`"org":"${value}"`)), pattern)
        await page.close()
      }
    }
  })

  it("a reserved name never opens as an org, and an org's own places and projects still do", async () => {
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
  })
})
