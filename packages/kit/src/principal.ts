import type { Acting, CellRef, Evidence, Principal, Verified } from "./kit.ts"

/** @throws {never} */
function principalOf(evidence: Evidence): Principal {
  switch (evidence.kind) {
    case "session": return { kind: "person", person: evidence.person, via: evidence.via, ...(evidence.passkeyAt === undefined ? {} : { passkeyAt: evidence.passkeyAt }) }
    case "oauth": return { kind: "agent", person: evidence.person, client: evidence.client, scopes: evidence.scopes }
    case "review": return { kind: "reviewer", link: evidence.link, ...(evidence.name === undefined ? {} : { name: evidence.name }) }
    case "runToken": return { kind: "run", org: evidence.org, project: evidence.project, container: evidence.container, lease: evidence.lease, trusted: evidence.trusted }
    case "delivered": return { kind: "service", service: evidence.service, cause: evidence.cause }
    case "access": return { kind: "staff", person: evidence.person }
  }
}

/** @throws {never} */
export function verifiedFrom(evidence: Evidence): Verified {
  return Object.freeze(principalOf(evidence)) as Verified
}

/**
 * Who a command's replay belongs to: two principals that send the same tool with the same idempotency key get
 * their own results. A person is the same through every channel; an agent is its person through one client.
 * @throws {never}
 */
export function principalKey(principal: Principal): string {
  switch (principal.kind) {
    case "person": return `person:${principal.person}`
    case "agent": return `agent:${principal.person}:${principal.client}`
    case "reviewer": return `reviewer:${principal.link}`
    case "run": return `run:${principal.org}/${principal.project}/${principal.container}`
    case "service": return `service:${principal.service}`
    case "staff": return `staff:${principal.person}`
  }
}

/**
 * Whether a viewer may watch any instance in a cell: the cell's tenant only. A person or agent sees their own
 * PersonCell, and the cells of the organization the edge resolved a role in; a run sees its own project and
 * container; the platform's services and staff see every cell. Which areas each role may read within its own
 * tenant is the edge's to decide before it subscribes.
 * @throws {never}
 */
export function mayWatch(cell: CellRef, viewer: Acting): boolean {
  const principal = viewer.principal
  if (principal.kind === "service" || principal.kind === "staff") return true
  switch (cell.kind) {
    case "platform": return false
    case "person": return (principal.kind === "person" || principal.kind === "agent") && principal.person === cell.person
    case "cache": return cell.scope === "public" || member(viewer, cell.scope)
    case "org": return member(viewer, cell.org)
    case "project":
    case "thread": return member(viewer, cell.org) && (principal.kind !== "run" || principal.project === cell.project)
    case "container": return member(viewer, cell.org) && (principal.kind !== "run" || (principal.project === cell.project && principal.container === cell.container))
  }
}

/** @throws {never} */
function member(viewer: Acting, org: string): boolean {
  const principal = viewer.principal
  if (principal.kind === "run") return principal.org === org
  return viewer.org === org && viewer.role !== undefined
}
