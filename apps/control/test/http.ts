export interface Sent { readonly method: string; readonly headers: Record<string, string>; readonly body?: string }

export interface Received { readonly status: number; readonly text: string; readonly headers: Record<string, string> }

const kept = ["www-authenticate", "mcp-session-id", "allow", "content-type"];

/** @throws {never} */
export async function sendTo(handler: (request: Request) => Promise<Response>, url: string, sent: Sent): Promise<Received> {
  const response = await handler(new Request(url, sent));
  const streamed = response.headers.get("content-type") === "text/event-stream";
  const text = streamed ? "" : await response.text();
  if (streamed) await response.body?.cancel();
  const headers = Object.fromEntries(kept.flatMap((name) => {
    const value = response.headers.get(name);
    return value === null ? [] : [[name, value]];
  }));
  return { status: response.status, text, headers };
}
