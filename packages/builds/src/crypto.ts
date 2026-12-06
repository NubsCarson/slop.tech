const encoder = new TextEncoder();

function toBytes(data: Uint8Array | string): Uint8Array<ArrayBuffer> {
  if (typeof data === "string") return new Uint8Array(encoder.encode(data));
  const copy = new Uint8Array(data.byteLength);
  copy.set(data);
  return copy;
}

function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.byteLength; i += 1) {
    out += (bytes[i] ?? 0).toString(16).padStart(2, "0");
  }
  return out;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i] ?? 0);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64ToBytes(raw: string): Uint8Array<ArrayBuffer> {
  const binary = atob(raw);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function pemToDer(pem: string): Uint8Array<ArrayBuffer> {
  const cleaned = pem
    .replace(/-----BEGIN [A-Z0-9 ]+-----/g, "")
    .replace(/-----END [A-Z0-9 ]+-----/g, "")
    .replace(/\s+/g, "");
  return base64ToBytes(cleaned);
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function sha256Hex(data: Uint8Array | string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", toBytes(data));
  return bytesToHex(new Uint8Array(digest));
}

export async function hmacSha256Hex(secret: string, data: Uint8Array | string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    toBytes(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, toBytes(data));
  return bytesToHex(new Uint8Array(sig));
}

export const WEBHOOK_REPLAY_WINDOW_SEC = 300;

export async function verifySignedWebhook(
  sigHeader: string | null,
  secret: string,
  body: Uint8Array,
  nowSec: number = Math.floor(Date.now() / 1000),
): Promise<boolean> {
  if (secret === "" || sigHeader === null || sigHeader === "") return false;
  const parts = new Map<string, string>();
  for (const entry of sigHeader.split(",")) {
    const idx = entry.indexOf("=");
    if (idx > 0) parts.set(entry.slice(0, idx).trim(), entry.slice(idx + 1).trim());
  }
  const timestamp = parts.get("t");
  const signature = parts.get("v1");
  if (timestamp === undefined || signature === undefined || timestamp === "" || signature === "") return false;
  const parsedTs = Number(timestamp);
  if (!Number.isFinite(parsedTs) || Math.abs(nowSec - parsedTs) > WEBHOOK_REPLAY_WINDOW_SEC) return false;
  const bodyText = new TextDecoder().decode(body);
  const expected = await hmacSha256Hex(secret, `${timestamp}.${bodyText}`);
  return timingSafeEqualHex(expected, signature);
}

export async function signAscEs256Jwt(input: {
  readonly kid: string;
  readonly iss: string;
  readonly privateKeyPem: string;
  readonly nowSec: number;
  readonly ttlSec?: number;
}): Promise<string> {
  const ttl = Math.max(1, Math.min(input.ttlSec ?? 600, 1200));
  const head = bytesToBase64Url(encoder.encode(JSON.stringify({ alg: "ES256", kid: input.kid, typ: "JWT" })));
  const payload = bytesToBase64Url(encoder.encode(JSON.stringify({
    iss: input.iss,
    iat: input.nowSec,
    exp: input.nowSec + ttl,
    aud: "appstoreconnect-v1",
  })));
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToDer(input.privateKeyPem),
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  const rawSig = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    toBytes(`${head}.${payload}`),
  );
  return `${head}.${payload}.${bytesToBase64Url(new Uint8Array(rawSig))}`;
}
