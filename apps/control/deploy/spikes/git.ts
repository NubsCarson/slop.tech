export type RepoHost = {
  readonly apiUrl: string;
  readonly accountId: string;
  readonly namespace: string;
  readonly token: string;
};

export type RepoRef = { readonly org: string; readonly project: string };

export type Pushed = { readonly id: string; readonly project: string; readonly thread: string; readonly sha: string; readonly via: "edge" | "direct" };

type Command = { readonly old: string; readonly sha: string; readonly ref: string };

const zero = "0".repeat(40);
const decoder = new TextDecoder();

const concat = (chunks: ReadonlyArray<Uint8Array>) => {
  const out = new Uint8Array(chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0));
  chunks.reduce((at, chunk) => (out.set(chunk, at), at + chunk.byteLength), 0);
  return out;
};

const pktLines = (bytes: Uint8Array) => {
  const lines: Uint8Array[] = [];
  let at = 0;
  while (at + 4 <= bytes.byteLength) {
    const size = Number.parseInt(decoder.decode(bytes.subarray(at, at + 4)), 16);
    if (Number.isNaN(size)) return { lines, flushed: false };
    if (size === 0) return { lines, flushed: true };
    if (size < 4 || at + size > bytes.byteLength) return { lines, flushed: false };
    lines.push(bytes.subarray(at + 4, at + size));
    at += size;
  }
  return { lines, flushed: false };
};

const commandsOf = (head: Uint8Array): ReadonlyArray<Command> | undefined => {
  const { lines, flushed } = pktLines(head);
  if (!flushed) return undefined;
  return lines.flatMap((line) => {
    const [old, sha, ref] = decoder.decode(line).split("\0")[0]!.trim().split(" ");
    return old && sha && ref ? [{ old, sha, ref }] : [];
  });
};

const reportOf = (body: Uint8Array) => {
  const { lines } = pktLines(body);
  const sideband = lines.length > 0 && lines[0]![0]! <= 3;
  const report = sideband ? pktLines(concat(lines.filter((line) => line[0] === 1).map((line) => line.subarray(1)))).lines : lines;
  const text = report.map((line) => decoder.decode(line).trim());
  return { unpacked: text.includes("unpack ok"), accepted: new Set(text.filter((line) => line.startsWith("ok ")).map((line) => line.slice(3))) };
};

export const repoName = ({ org, project }: RepoRef) => `${org}--${project}`;
export const pushId = (project: string, sha: string) => `repo:${project}:${sha}`;
const threadOf = (ref: string) => ref.replace(/^refs\/heads\//, "");

export class PushTooLarge extends Error {
  constructor(readonly limit: number) {
    super(`this push is larger than the ${limit} bytes the git edge accepts; push with a repository token from the repoToken tool instead`);
  }
}

async function mintToken(host: RepoHost, repo: RepoRef, scope: "read" | "write", ttl: number) {
  const response = await fetch(`${host.apiUrl}/client/v4/accounts/${host.accountId}/artifacts/namespaces/${host.namespace}/repos/${repoName(repo)}/tokens`, {
    method: "POST",
    headers: { authorization: `Bearer ${host.token}`, "content-type": "application/json" },
    body: JSON.stringify({ scope, ttl }),
  });
  const envelope = (await response.json()) as { readonly success: boolean; readonly result: { readonly plaintext: string; readonly expiresAt: string } };
  if (!envelope.success) throw new Error(`artifacts refused a ${scope} token for ${repoName(repo)}: ${response.status}`);
  return envelope.result;
}

const remoteOf = (host: RepoHost, repo: RepoRef) => `${host.apiUrl}/git/${host.namespace}/${repoName(repo)}.git`;
const basic = (token: string) => `Basic ${btoa(`x:${token}`)}`;

function meter(limit: number) {
  const head: Uint8Array[] = [];
  const overflow = Promise.withResolvers<"tooLarge">();
  const upstream = new AbortController();
  let seen = 0;
  let commands: ReadonlyArray<Command> | undefined;
  const stream = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      seen += chunk.byteLength;
      if (seen > limit) {
        overflow.resolve("tooLarge");
        upstream.abort(new PushTooLarge(limit));
        return controller.error(new PushTooLarge(limit));
      }
      if (commands === undefined && seen <= 65_536) {
        head.push(chunk);
        commands = commandsOf(concat(head));
      }
      controller.enqueue(chunk);
    },
  });
  return { stream, signal: upstream.signal, overflowed: overflow.promise, commands: () => commands ?? [] };
}

const tooLarge = (limit: number) => new Response(`${new PushTooLarge(limit).message}\n`, { status: 413, headers: { "content-type": "text/plain" } });

export async function proxyGit(request: Request, host: RepoHost, repo: RepoRef, rest: string, limit: number, deliver: (pushed: Pushed) => Promise<unknown>) {
  const url = new URL(request.url);
  const pushing = rest === "/git-receive-pack" || url.searchParams.get("service") === "git-receive-pack";
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (pushing && declared > limit) return tooLarge(limit);
  const upstreamToken = await mintToken(host, repo, pushing ? "write" : "read", 60);
  const headers = new Headers({ authorization: basic(upstreamToken.plaintext) });
  for (const name of ["content-type", "accept", "git-protocol", "content-encoding", "user-agent"]) {
    const value = request.headers.get(name);
    if (value !== null) headers.set(name, value);
  }
  const metered = meter(limit);
  const body = request.method === "POST" && request.body ? (rest === "/git-receive-pack" ? request.body.pipeThrough(metered.stream) : request.body) : undefined;
  const upstream = await Promise.race([
    fetch(`${remoteOf(host, repo)}${rest}${url.search}`, { method: request.method, headers, body, signal: metered.signal }).catch((error: unknown) => {
      if (metered.signal.aborted) return "tooLarge" as const;
      throw error;
    }),
    metered.overflowed,
  ]);
  if (upstream === "tooLarge") return tooLarge(limit);
  if (rest !== "/git-receive-pack" || !upstream.ok || !upstream.body) return upstream;
  const report: Uint8Array[] = [];
  const watched = upstream.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        report.push(chunk);
        controller.enqueue(chunk);
      },
      async flush() {
        const { unpacked, accepted } = reportOf(concat(report));
        if (!unpacked) return;
        for (const command of metered.commands().filter((command) => command.sha !== zero && accepted.has(command.ref))) {
          await deliver({ id: pushId(repo.project, command.sha), project: repo.project, thread: threadOf(command.ref), sha: command.sha, via: "edge" });
        }
      },
    }),
  );
  return new Response(watched, { status: upstream.status, headers: upstream.headers });
}

export async function repoToken(host: RepoHost, repo: RepoRef) {
  const token = await mintToken(host, repo, "write", 600);
  return { remote: remoteOf(host, repo), token: token.plaintext, expiresAt: token.expiresAt };
}

export async function confirmPushed(host: RepoHost, repo: RepoRef, ref: string, sha: string): Promise<Pushed | undefined> {
  const token = await mintToken(host, repo, "read", 60);
  const response = await fetch(`${remoteOf(host, repo)}/info/refs?service=git-upload-pack`, { headers: { authorization: basic(token.plaintext) } });
  const advertisement = new Uint8Array(await response.arrayBuffer());
  const service = pktLines(advertisement);
  const serviceBytes = service.lines.reduce((sum, line) => sum + line.byteLength + 4, 0) + 4;
  const { lines } = pktLines(advertisement.subarray(serviceBytes));
  const advertised = new Map(
    lines.flatMap((line) => {
      const [objectId, name] = decoder.decode(line).split("\0")[0]!.trim().split(" ");
      return objectId && name ? [[name, objectId] as const] : [];
    }),
  );
  return advertised.get(ref) === sha ? { id: pushId(repo.project, sha), project: repo.project, thread: threadOf(ref), sha, via: "direct" } : undefined;
}
