export interface Sent { readonly method: string; readonly headers: Record<string, string>; readonly body?: string }

export interface Received { readonly status: number; readonly text: string; readonly headers: Record<string, string> }

const kept = ["www-authenticate", "mcp-session-id", "allow", "content-type"];

/** @throws {never} */
async function firstEvents(body: ReadableStream<Uint8Array> | null, events: number): Promise<string> {
  if (body === null) return "";
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  while (text.split("\n\n").length <= events) {
    const { done, value } = await reader.read();
    if (done) return text;
    text += decoder.decode(value, { stream: true });
  }
  await reader.cancel();
  return text;
}

/** @throws {never} */
export async function sendTo(handler: (request: Request) => Promise<Response>, url: string, sent: Sent, events = 0): Promise<Received> {
  const response = await handler(new Request(url, sent));
  const streamed = response.headers.get("content-type") === "text/event-stream";
  const text = streamed ? await firstEvents(response.body, events) : await response.text();
  const headers = Object.fromEntries(kept.flatMap((name) => {
    const value = response.headers.get(name);
    return value === null ? [] : [[name, value]];
  }));
  return { status: response.status, text, headers };
}

export interface Sse { readonly sub: string; readonly frame?: { readonly state: unknown } }

/** @throws {SyntaxError} */
export function sseEvents(text: string): ReadonlyArray<readonly [string, Sse]> {
  return text.split("\n\n").filter((event) => event !== "").map((event) => {
    const [name = "", data = ""] = event.split("\n").map((line) => line.replace(/^(event|data): /, ""));
    return [name, JSON.parse(data) as Sse] as const;
  });
}
