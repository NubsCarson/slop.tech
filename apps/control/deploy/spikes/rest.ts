export type PermitWindow = { readonly limit: number; readonly windowMs: number };

export type Permit = () => Promise<void>;

export class RestDeferred extends Error {
  constructor(readonly until: number) {
    super(`Cloudflare's API allowance for this account is spent until ${new Date(until).toISOString()}; try again then`);
  }
}

export const deferredBy = (response: Response) => {
  const seconds = Number(response.headers.get("retry-after"));
  return new RestDeferred(Date.now() + (Number.isFinite(seconds) && seconds > 0 ? seconds : 60) * 1000);
};

export const restFetch = async (permit: Permit, input: string, init?: RequestInit) => {
  await permit();
  const response = await fetch(input, init);
  if (response.status === 429) {
    await response.body?.cancel();
    throw deferredBy(response);
  }
  return response;
};

export const deferred = (error: RestDeferred) =>
  Response.json({ error: error.message }, { status: 503, headers: { "retry-after": String(Math.max(1, Math.ceil((error.until - Date.now()) / 1000))) } });
