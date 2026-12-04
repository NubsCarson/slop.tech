// spec/prd/index.md, "Story: Follow a link both ways"; spec/builds/index.md, "Story: Try it on a device I don't own"; spec/review/index.md, "Story: Share a prototype with a client"; spec/chat/index.md, "Story: Talk to one chat per project"; spec/handoff/index.md, "Sign-in from a terminal shows a device code, and only the person confirms it"; spec/identity/index.md, "Story: Work as a team"
import { assert, describe, it } from "@effect/vitest"
import { type OrgId, type ProjectId, reservedSlugs, Transport, type TransportShape } from "@vc/kit"
import { Effect, Logger, Option, Stream } from "effect"
import { awaited, canonical, href, match, orgPlaces, type Pattern, routes } from "../src/routes.ts"
import { safeBack } from "../src/screens/public/code.ts"
import { sectionFacts } from "../src/shell/watches.ts"

const prdFrame = {
  sections: [
    { id: "overview", title: "What this is", links: [] },
    { id: "berths", title: "Berths", links: [{ spec: "berths", story: "berth rules" }] },
    { id: "booking", title: "Booking a stay", links: [{ spec: "booking", story: "s2" }, { spec: "booking", story: "s3" }] },
  ],
}

const serving = (state: unknown): TransportShape => ({
  tool: () => Effect.die("no tool is called"),
  watch: (cell, area, key) =>
    cell.kind === "project" && cell.org === "tidewater" && cell.project === "harbor" && area === "prd" && key === "harbor"
      ? Stream.make({ seq: 1, state })
      : Stream.fail({ kind: "Forbidden" } as const),
})

const dropping = (how: "fails" | "dies"): TransportShape => ({
  tool: () => Effect.die("no tool is called"),
  watch: () => (how === "fails" ? Stream.fail(new TypeError("Failed to fetch") as never) : Stream.die(new Error("socket closed"))),
})

const sectionsServed = (state: unknown, project = "harbor", transport = serving(state)) =>
  Effect.gen(function* () {
    const logged: Array<{ readonly level: string; readonly message: unknown }> = []
    const facts = yield* Stream.runHead(sectionFacts("tidewater" as OrgId, project as ProjectId)).pipe(
      Effect.map(Option.getOrThrow),
      Effect.provideService(Transport, transport),
      Effect.provide(Logger.layer([Logger.make(({ logLevel, message }) => logged.push({ level: logLevel, message }))])),
    )
    return { facts, logged }
  })

const at = (to: string) => {
  const url = new URL(to, "http://vibecloud.invalid")
  return { pathname: url.pathname, search: url.search, hash: url.hash }
}

const landed = (to: string | undefined) => {
  assert.isDefined(to)
  const url = at(to)
  return { to, route: match(url.pathname, url.search) }
}

describe(`A story link opens its PRD section (spec/prd/index.md, "Story: Follow a link both ways")`, () => {
  it.effect("a story link waits for the PRD, keeps the address's query, then opens the section that links the story", () =>
    Effect.gen(function* () {
      const bare = at("/tidewater/harbor?x=1#specs/s2")
      assert.deepStrictEqual(awaited(match(bare.pathname, bare.search), bare.hash), undefined)
      const waiting = canonical(bare)
      assert.strictEqual(waiting, "/tidewater/harbor/prd?x=1#specs/s2")

      const prd = at(waiting!)
      assert.deepStrictEqual(awaited(match(prd.pathname, prd.search), prd.hash), { fact: "sections", org: "tidewater", project: "harbor" })
      assert.strictEqual(canonical(prd), undefined)

      const { facts, logged } = yield* sectionsServed(prdFrame)
      assert.deepStrictEqual(logged, [])
      const { route } = landed(canonical(prd, facts))
      assert.strictEqual(route?.place, "prd")
      assert.strictEqual(route?.params.section, "booking")
      assert.strictEqual(route?.query.get("story"), "s2")
    }))

  it.effect("a story whose name is percent-encoded in the link opens its section once, not encoded twice", () =>
    Effect.gen(function* () {
      const { facts } = yield* sectionsServed(prdFrame)
      const { to, route } = landed(canonical(at("/tidewater/harbor/chat#specs/berth%20rules"), facts))
      assert.notInclude(to, "%25")
      assert.strictEqual(route?.params.section, "berths")
      assert.strictEqual(route?.query.get("story"), "berth rules")
    }))

  it.effect("a PRD frame of another shape is logged as an error and the link opens the PRD itself", () =>
    Effect.gen(function* () {
      const { facts, logged } = yield* sectionsServed({ sections: [{ id: "booking", stories: [2, 3] }] })
      assert.deepStrictEqual(facts, { sections: [] })
      assert.deepStrictEqual(logged.map(({ level }) => level), ["Error"])
      assert.include(JSON.stringify(logged[0]?.message), "\"area\":\"prd\"")
      assert.strictEqual(canonical(at("/tidewater/harbor/chat#specs/s2"), facts), "/tidewater/harbor/prd")
    }))

  for (const how of ["fails", "dies"] as const) {
    it.effect(`a PRD watch whose connection ${how} is logged as an error and the link opens the PRD itself`, () =>
      Effect.gen(function* () {
        const { facts, logged } = yield* sectionsServed(prdFrame, "harbor", dropping(how))
        assert.deepStrictEqual(facts, { sections: [] })
        assert.deepStrictEqual(logged.map(({ level }) => level), ["Error"])
        assert.include(JSON.stringify(logged[0]?.message), how === "fails" ? "Failed to fetch" : "socket closed")
        assert.strictEqual(canonical(at("/tidewater/harbor/chat#specs/s2"), facts), "/tidewater/harbor/prd")
      }))
  }

  it.effect("a project whose PRD this viewer cannot read opens the PRD itself, with nothing logged", () =>
    Effect.gen(function* () {
      const { facts, logged } = yield* sectionsServed(prdFrame, "fieldnotes")
      assert.deepStrictEqual(facts, { sections: [] })
      assert.deepStrictEqual(logged, [])
      assert.strictEqual(canonical(at("/tidewater/fieldnotes/chat#specs/s2"), facts), "/tidewater/fieldnotes/prd")
    }))
})

describe(`An old review link opens the review it names (spec/review/index.md, "Story: Share a prototype with a client")`, () => {
  it("a link id of dot segments names no review, so the page stays where it is", () => {
    for (const hash of ["#review/%2E%2E", "#review/..", "#review/.", "#review/%2e"]) assert.strictEqual(canonical(at(`/tidewater/harbor/chat${hash}`)), undefined, hash)
  })

  it("a link id with encoded slashes stays one segment of this site's review path", () => {
    const { to, route } = landed(canonical(at("/tidewater/harbor/chat#review/%2F%2Fevil.com")))
    assert.strictEqual(to, "/r/%2F%2Fevil.com")
    assert.strictEqual(route?.place, "review")
    assert.strictEqual(route?.params.link, "//evil.com")
  })
})

describe(`A project's address opens its chat on this site (spec/chat/index.md, "Story: Talk to one chat per project")`, () => {
  it("a project address that starts with two slashes opens that project's chat here, never another host", () => {
    for (const path of ["//evil.example/x", "//evil.example//x/", "///evil.example/x?y=1"]) {
      const { to, route } = landed(canonical(at(`http://vibecloud.invalid${path}`)))
      assert.isFalse(to.startsWith("//"), to)
      assert.strictEqual(new URL(to, "http://vibecloud.invalid").origin, "http://vibecloud.invalid")
      assert.strictEqual(route?.place, "chat")
      assert.strictEqual(route?.params.org, "evil.example")
      assert.strictEqual(route?.params.project, "x")
    }
  })

  it("a project address with encoded characters opens the chat of the project it names", () => {
    const { to, route } = landed(canonical(at("/tidewater/har%20bor?x=1")))
    assert.strictEqual(to, "/tidewater/har%20bor/chat?x=1")
    assert.strictEqual(route?.params.project, "har bor")
  })
})

describe(`An old thread link opens the thread it names (spec/chat/index.md, "Story: Talk to one chat per project")`, () => {
  it("a thread link of dot segments names no thread, so the page stays in its project", () => {
    for (const hash of ["#chat/../../x", "#chat/%2E%2E/%2E%2E/x", "#settings/.."]) assert.strictEqual(canonical(at(`/tidewater/harbor/chat${hash}`)), undefined, hash)
  })

  it("a thread id with encoded characters reaches the chat as the id the link named", () => {
    const { to, route } = landed(canonical(at("/tidewater/harbor/prd#chat/t%2F4%20b")))
    assert.strictEqual(to, "/tidewater/harbor/chat/t%2F4%20b")
    assert.strictEqual(route?.place, "chat")
    assert.strictEqual(route?.params.thread, "t/4 b")
  })
})

describe(`An old device-run link opens that device's session on Ship (spec/builds/index.md, "Story: Try it on a device I don't own")`, () => {
  it("a known device opens its target, and any other name, inherited object names too, opens the web target", () => {
    assert.strictEqual(canonical(at("/tidewater/harbor#runs?device=ios")), "/tidewater/harbor/ship/ios?session=ios")
    assert.strictEqual(canonical(at("/tidewater/harbor#runs?device=desktop")), "/tidewater/harbor/ship/macos?session=desktop")
    for (const device of ["__proto__", "constructor", "toString", "hasOwnProperty"]) {
      assert.strictEqual(canonical(at(`/tidewater/harbor#runs?device=${device}`)), `/tidewater/harbor/ship/web?session=${device}`, device)
    }
  })
})

describe(`A device sign-in goes back only to this site (spec/handoff/index.md, "Sign-in from a terminal shows a device code, and only the person confirms it")`, () => {
  it("a way back whose path starts with two slashes is refused, and one on this site is kept", () => {
    const origin = "http://vibecloud.invalid"
    for (const back of [`${origin}//evil.example`, "//evil.example/x", `${origin}/\\evil.example`, "/\\evil.example", "https://evil.example/x"]) assert.isUndefined(safeBack(back, origin), back)
    assert.strictEqual(safeBack(`${origin}/tidewater?x=1#runs`, origin), "/tidewater?x=1#runs")
    assert.strictEqual(safeBack("/tidewater/harbor/chat", origin), "/tidewater/harbor/chat")
  })
})

describe(`An org's name never takes an address of the site's own pages (spec/identity/index.md, "Story: Work as a team")`, () => {
  it("each page under a name of its own opens itself, whatever its parameters, and a reserved name never opens as an org", () => {
    const own = (Object.keys(routes) as Pattern[]).filter((pattern) => !pattern.startsWith("/:") && pattern !== "/")
    for (const pattern of own) {
      for (const [value] of orgPlaces) {
        const to = href(pattern, { link: value, ask: value, section: value })
        assert.deepStrictEqual([match(to)?.pattern, match(to)?.params.org], [pattern, undefined], to)
      }
    }
    for (const slug of reservedSlugs) {
      for (const path of [`/${slug}`, ...orgPlaces.map(([place]) => `/${slug}/${place}`), `/${slug}/harbor/chat`, `/${slug}/harbor/settings/code`]) {
        assert.isUndefined(match(path)?.params.org, path)
      }
      assert.isUndefined(canonical(at(`/${slug}/harbor`)), slug)
    }
    assert.deepStrictEqual([match("/tidewater/agents")?.params, canonical(at("/tidewater/harbor"))], [{ org: "tidewater" }, "/tidewater/harbor/chat"])
  })
})
