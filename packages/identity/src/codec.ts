// spec/identity/index.md, "Story: Sign in and stay signed in"
const decoder = new TextDecoder();

/** @throws {never} */
export function decodeUtf8(bytes: Uint8Array): string {
  return decoder.decode(bytes);
}

/** @throws {never} */
export function makeHeaders(init: Record<string, string> = {}): Headers {
  return new Headers(init);
}
