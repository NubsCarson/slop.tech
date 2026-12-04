# W1 spikes: answers

VibeCloud is the hosted platform where people build and ship apps from their
own coding agent or the web, hiding repository, containers, cache, checks,
hosting, builds and billing. These spikes answer whether three pieces of that
platform work on Cloudflare before the R1 areas build on them.

`pnpm --filter @vc/control test:deploy` runs `spikes.test.ts`. It boots
`worker.ts` in local workerd with a local D1 and a SQLite Durable Object, next
to two twins in the test process (`twins.ts`): Cloudflare's WfP upload API and
Artifacts over real `git http-backend` bare repositories.

| Question | Answer | Where it was run |
|---|---|---|
| Better Auth on D1: passkeys | **Yes** | local workerd |
| Better Auth on D1: device authorization | **Yes** | local workerd |
| Better Auth on D1: MCP OAuth with DCR and metadata | **Yes** | local workerd |
| WfP multipart upload with assets and a DO class, from a Worker | **Yes**, against the twin | local workerd, twin |
| Git push through the edge proxy to Artifacts, body limit | **Yes**, against the twin | local workerd, twin |
| One real WfP upload in `preview` | **Not done** | no credentials |
| One real Artifacts push in `preview` | **Not done** | no credentials |

## Chosen paths and fallbacks

- **Auth: Better Auth.** The WorkOS AuthKit fallback is not needed.
- **Large pushes: the direct-token path,** as designed. A push over the
  edge's limit gets a 413. The pusher then asks for a repository token,
  pushes straight to Artifacts and reports `repo.pushed` itself.

## Better Auth on D1 (`src/auth.vibe`)

- **Packages.** Better Auth 1.7 moved the OAuth provider out of
  `better-auth`. `mcp()` comes from `@better-auth/mcp`. The device grant that
  issues audience-bound tokens, `oauthDeviceAuthorization()`, comes from
  `@better-auth/oauth-provider`. Both were added to `apps/control`.
- **D1.** Better Auth's Kysely adapter takes the D1 binding as it is.
  `getMigrations(auth.options).runMigrations()` creates every table in D1.
- **Passkeys.** A person signs in by emailed link, registers a passkey in the
  same session, signs out and signs back in with the passkey alone. The
  journey uses a software P-256 authenticator with `none` attestation. The
  default is registration in a fresh session: signing up with a passkey and
  no prior session needs `registration.requireSession: false` and a
  `resolveUser`, which W2-IDENTITY decides.
- **Organizations.** An organization is created and listed after the passkey
  sign-in.
- **MCP OAuth.** The path an MCP client follows works end to end:
  1. `POST /mcp` with no token gets a 401 whose `WWW-Authenticate` names
     `/.well-known/oauth-protected-resource/mcp`.
  2. That metadata (RFC 9728) names the issuer `<origin>/auth`.
  3. `/.well-known/oauth-authorization-server/auth` (RFC 8414) gives the
     endpoints.
  4. Dynamic client registration at `/auth/oauth2/register` answers 201 for a
     public PKCE client.
  5. Authorize, then consent, then the token exchange with
     `resource=<origin>/mcp`, gives a token that `/mcp` accepts.
- **Device code.** The `vibecloud` client registers for the device grant.
  `/auth/device/code` gives a `user_code` and
  `verification_uri_complete = <origin>/signin?user_code=…`. The confirm page
  must first claim the code with `GET /auth/device?user_code=…` while signed
  in, then approve. The token is an EdDSA `at+jwt` whose `aud` is
  `<origin>/mcp`. `requireMcpAuth` verifies it locally against the JWKS in D1.
  The same token authenticates git pushes in the push journey.
- **Facts to carry into W2:**
  - The authorize endpoint answers a fetch with `{ redirect, url }` JSON, not
    a 302. The sign-in page follows `url`.
  - The confirm page's parameter is `user_code`, not the `code` in
    design.md.
  - Client ID Metadata Documents were not spiked. They need `@better-auth/cimd`
    and a `fetchClientMetadataResource` for Workers that keeps its SSRF
    boundary.
  - Social providers were not spiked. W2-IDENTITY does them with the oauth
    twin.
  - Dynamic registration is open to anyone, as MCP expects. Its default
    scopes and resources are pinned to the agent scopes and `/mcp`.

## WfP upload with assets and a DO class (`preview.ts`)

- **Flow.** The upload runs from inside the Worker, as the PlatformCell will:
  1. `POST …/dispatch/namespaces/<ns>/scripts/<script>/assets-upload-session`
     with the manifest. Hashes are 32 hex characters, sizes in bytes.
  2. Each bucket goes to `POST …/workers/assets/upload?base64=true` as a
     multipart form, with the session JWT as the bearer.
  3. `PUT …/dispatch/namespaces/<ns>/scripts/<script>` sends the `metadata`
     part and the module part (`application/javascript+module`). The
     metadata carries a `durable_object_namespace` binding, a
     `new_sqlite_classes` migration, an `assets` binding, the completion JWT
     and tags.
- **What the twin checks.** It refuses:
  - a DO binding whose class is not exported and migrated;
  - an assets JWT that is not a completion token for that script;
  - a missing module part.
- **Repeat uploads.** A second upload with the same assets gets no buckets
  and skips the asset upload.
- **Not proved until a real run:**
  - whether Cloudflare accepts our SHA-256-based asset hashes (wrangler uses
    BLAKE3);
  - that Durable Object classes and migrations are accepted for user Workers
    in a dispatch namespace on this account's plan.

## Git edge, body limit and the direct path (`git.ts`)

- **Principal.** The edge takes an OAuth access token as the bearer, or as
  the password of Basic auth, which is what `git` sends. With neither, it
  answers 401 with a Basic challenge.
- **Upstream.** Upstream it uses a 60-second Artifacts token minted for that
  repository and scope (read for fetches, write for `git-receive-pack`).
- **Push detection.**
  - The edge reads the receive-pack commands from the first pkt-lines of the
    request.
  - It reads `report-status` (inside side-band-64k) from the response.
  - For each ref reported `ok`, it delivers
    `repo.pushed {project, thread, sha}` to a SQLite DO under the id
    `repo:<project>:<sha>`. `INSERT OR IGNORE` makes the delivery happen
    once.
  - The delivery completes before the client reads the end of the response,
    so a finished `git push` means the push was recorded.
- **Body limit.**
  - A `Content-Length` over the limit gets 413 before any upstream call.
  - Above `http.postBuffer` (1 MiB), `git` sends chunked bodies, so the edge
    meters the stream. At the limit it answers 413 at once and aborts the
    upstream request.
  - The truncated pack never moves a ref; the journey asserts this.
  - On Cloudflare the platform itself rejects bodies over the plan limit
    (100 MB Free and Pro, 200 MB Business, 500 MB Enterprise) before the
    Worker runs. The edge's own limit must stay at or under it.
- **Direct path.**
  1. `repoToken` returns the Artifacts remote and a 10-minute write token.
  2. After pushing directly, the pusher reports the ref and sha.
  3. The edge confirms through `info/refs` that the ref points at that sha
     before it delivers.
  - A doubled report delivers once, a forged sha gets 409, and a report with
    no token gets 401.
- **Not proved until a real run:**
  - Artifacts' git auth scheme (Basic `x:<token>` is assumed);
  - the REST paths for repositories and tokens (the twin follows the Worker
    binding's shapes; production should mint tokens through the `Artifacts`
    binding);
  - whether Artifacts has a pack size limit of its own.

## Building a Worker that imports `.vibe`

Under `@alchemy.run/test` with `dev: true`, a `build.input.plugins` entry that
compiles `.vibe` never ran. The same plugin works in plain rolldown, so the
local provider drops function-valued build options. Rolldown's `resolve.alias`
does not match relative specifiers either. The spike therefore compiles the
Worker's local modules before Alchemy bundles them. `stack.ts` runs
`vibelang/emit` for `.vibe` files and `typescript` for `.ts` files into
`.cache/spikes`, and uses the result as `main`.

`deploy/tsconfig.json` gained `allowArbitraryExtensions` and `rootDirs` over
`.vibe/declarations`, so `tsc` types a `.vibe` import from `deploy/`. W1-CONTROL
needs both for `durable.vibe`.

## Real-credential runs: not done

- No `CLOUDFLARE_API_TOKEN` or Alchemy profile exists in `~/vibestack/**/.env`
  or `~/.env*`.
- Wrangler's OAuth login has `workers_scripts:write` and `artifacts:write`
  scopes, but its access token expired on 2026-12-03, and Alchemy does not
  read Wrangler's token.
- One WfP upload and one Artifacts push in the `preview` stage need:
  - a token with Workers Scripts Edit (dispatch namespaces) and Artifacts
    write;
  - a `previews-preview` dispatch namespace.
