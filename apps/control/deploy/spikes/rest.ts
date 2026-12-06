export type PermitWindow = { readonly limit: number; readonly windowMs: number };

export type Allowance = "account" | "org" | "person";

export type Deferral = { readonly allowance: Allowance; readonly until: number; readonly waitMs: number };

export type Permit = {
  readonly take: () => Promise<void>;
  readonly refused: (retryAfterMs: number) => Promise<RestDeferred>;
};

const spent: Readonly<Record<Allowance, string>> = {
  account: "Cloudflare's API allowance for this account",
  org: "this org's share of Cloudflare's API allowance",
  person: "your share of Cloudflare's API allowance",
};

export class RestDeferred extends Error {
  constructor(readonly deferral: Deferral) {
    super(`${spent[deferral.allowance]} is spent until ${new Date(deferral.until).toISOString()}; try again then`);
  }
}

const cloudflareBlockMs = 5 * 60_000;

const retryAfterOf = (response: Response) => {
  const seconds = Number(response.headers.get("retry-after"));
  return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) * 1000 : cloudflareBlockMs;
};

export const restFetch = async (permit: Permit, input: string, init?: RequestInit) => {
  await permit.take();
  const response = await fetch(input, init);
  if (response.status === 429) {
    await response.body?.cancel();
    throw await permit.refused(retryAfterOf(response));
  }
  return response;
};

export const deferred = ({ message, deferral }: RestDeferred) =>
  Response.json({ error: message, allowance: deferral.allowance }, { status: 503, headers: { "retry-after": String(Math.max(1, Math.ceil(deferral.waitMs / 1000))) } });
