import type { Evidence, Principal, Verified } from "./kit.ts"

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
