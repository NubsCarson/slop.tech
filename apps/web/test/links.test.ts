// spec/prd/index.md, "Story: Follow a link both ways"; spec/review/index.md, "Story: Share a prototype with a client"; spec/chat/index.md, "Story: Talk to one chat per project"
import { assert, describe, it } from "@effect/vitest"
import { type OrgId, type ProjectId, Transport, type TransportShape } from "@vc/kit"
import { Effect, Logger, Option, Stream } from "effect"
import { awaited, canonical, match } from "../src/routes.ts"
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

const sectionsServed = (state: unknown, project = "harbor") =>
  Effect.gen(function* () {
    const logged: Array<{ readonly level: string; readonly message: unknown }> = []
    const facts = yield* Stream.runHead(sectionFacts("tidewater" as OrgId, project as ProjectId)).pipe(
      Effect.map(Option.getOrThrow),
      Effect.provideService(Transport, serving(state)),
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

  it.effect("a project whose PRD this viewer cannot read opens the PRD itself, with nothing logged", () =>
    Effect.gen(function* () {
      const { facts, logged } = yield* sectionsServed(prdFrame, "fieldnotes")
      assert.deepStrictEqual(facts, { sections: [] })
      assert.deepStrictEqual(logged, [])
      assert.strictEqual(canonical(at("/tidewater/fieldnotes/chat#specs/s2"), facts), "/tidewater/fieldnotes/prd")
    }))
})

describe(`An old review link opens the review it names (spec/review/index.md, "Story: Share a prototype with a client")`, () => {
  it("a link id with encoded slashes stays one segment of this site's review path", () => {
    const { to, route } = landed(canonical(at("/tidewater/harbor/chat#review/%2F%2Fevil.com")))
    assert.strictEqual(to, "/r/%2F%2Fevil.com")
    assert.strictEqual(route?.place, "review")
    assert.strictEqual(route?.params.link, "//evil.com")
  })
})

describe(`An old thread link opens the thread it names (spec/chat/index.md, "Story: Talk to one chat per project")`, () => {
  it("a thread id with encoded characters reaches the chat as the id the link named", () => {
    const { to, route } = landed(canonical(at("/tidewater/harbor/prd#chat/t%2F4%20b")))
    assert.strictEqual(to, "/tidewater/harbor/chat/t%2F4%20b")
    assert.strictEqual(route?.place, "chat")
    assert.strictEqual(route?.params.thread, "t/4 b")
  })
})
