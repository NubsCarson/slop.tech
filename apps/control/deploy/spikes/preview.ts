export type PreviewTarget = {
  readonly apiUrl: string;
  readonly accountId: string;
  readonly token: string;
  readonly namespace: string;
};

export type TenantBundle = {
  readonly mainModule: string;
  readonly code: string;
  readonly durableObjects: ReadonlyArray<{ readonly binding: string; readonly className: string }>;
  readonly assets: Readonly<Record<string, string>>;
};

type CloudflareEnvelope<T> = { readonly success: boolean; readonly errors: ReadonlyArray<{ readonly code: number; readonly message: string }>; readonly result: T };

export class CloudflareRefused extends Error {
  constructor(readonly step: string, readonly status: number, readonly errors: ReadonlyArray<{ readonly code: number; readonly message: string }>) {
    super(`${step}: ${status} ${errors.map((error) => `${error.code} ${error.message}`).join("; ")}`);
  }
}

const call = async <T>(step: string, response: Response): Promise<T> => {
  const envelope = (await response.json()) as CloudflareEnvelope<T>;
  if (!response.ok || !envelope.success) throw new CloudflareRefused(step, response.status, envelope.errors);
  return envelope.result;
};

const hex = (bytes: ArrayBuffer) => [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
const base64 = (text: string) => btoa(String.fromCharCode(...new TextEncoder().encode(text)));
const hashOf = async (file: string, body: string) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${base64(body)}${file.slice(file.lastIndexOf("."))}`))).slice(0, 32);
const typeOf = (file: string) => (file.endsWith(".html") ? "text/html" : file.endsWith(".js") ? "text/javascript" : file.endsWith(".css") ? "text/css" : "application/octet-stream");

export async function uploadPreview(target: PreviewTarget, script: string, bundle: TenantBundle, tags: ReadonlyArray<string>) {
  const scriptUrl = `${target.apiUrl}/client/v4/accounts/${target.accountId}/workers/dispatch/namespaces/${target.namespace}/scripts/${script}`;
  const deployer = { authorization: `Bearer ${target.token}` };
  const files = await Promise.all(Object.entries(bundle.assets).map(async ([file, body]) => ({ file, body, hash: await hashOf(file, body), size: new TextEncoder().encode(body).byteLength })));
  const session = await call<{ readonly jwt: string; readonly buckets?: ReadonlyArray<ReadonlyArray<string>> }>(
    "assets-upload-session",
    await fetch(`${scriptUrl}/assets-upload-session`, {
      method: "POST",
      headers: { ...deployer, "content-type": "application/json" },
      body: JSON.stringify({ manifest: Object.fromEntries(files.map(({ file, hash, size }) => [file, { hash, size }])) }),
    }),
  );
  let completion = session.jwt;
  for (const bucket of session.buckets ?? []) {
    const form = new FormData();
    for (const hash of bucket) {
      const asset = files.find((file) => file.hash === hash);
      if (!asset) throw new CloudflareRefused("assets-upload", 400, [{ code: 0, message: `bucket names unknown hash ${hash}` }]);
      form.append(hash, new File([base64(asset.body)], hash, { type: typeOf(asset.file) }));
    }
    const uploaded = await call<{ readonly jwt?: string }>(
      "assets-upload",
      await fetch(`${target.apiUrl}/client/v4/accounts/${target.accountId}/workers/assets/upload?base64=true`, { method: "POST", headers: { authorization: `Bearer ${session.jwt}` }, body: form }),
    );
    completion = uploaded.jwt ?? completion;
  }
  const metadata = {
    main_module: bundle.mainModule,
    compatibility_date: "2026-11-01",
    bindings: [
      ...bundle.durableObjects.map(({ binding, className }) => ({ type: "durable_object_namespace", name: binding, class_name: className })),
      { type: "assets", name: "ASSETS" },
    ],
    migrations: { new_tag: "v1", new_sqlite_classes: bundle.durableObjects.map(({ className }) => className) },
    assets: { jwt: completion, config: { html_handling: "auto-trailing-slash", not_found_handling: "single-page-application" } },
    tags,
  };
  const form = new FormData();
  form.append("metadata", new Blob([JSON.stringify(metadata)], { type: "application/json" }));
  form.append(bundle.mainModule, new File([bundle.code], bundle.mainModule, { type: "application/javascript+module" }));
  return call<{ readonly id: string; readonly etag: string; readonly has_assets: boolean }>("script-upload", await fetch(scriptUrl, { method: "PUT", headers: deployer, body: form }));
}
