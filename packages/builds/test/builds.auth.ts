import { ids, verifiedFrom, type Acting, type Instant, type OrgId, type PersonId } from "@vc/kit"

/** @throws {never} */
export function personActing(
  org: OrgId,
  person: PersonId = ids.make("PersonId"),
  passkey?: { readonly ask: string; readonly at: number },
): Acting {
  return {
    principal: verifiedFrom({
      kind: "session",
      person,
      via: "web",
      ...(passkey === undefined ? {} : { passkey: { ask: passkey.ask as never, at: passkey.at as Instant } }),
    }),
    org,
    role: "Owner",
  }
}
