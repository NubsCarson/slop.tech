declare module "*/src/auth.vibe" {
  export const isSlug: SpikeAuthModule["isSlug"];
  export const makeAuth: SpikeAuthModule["makeAuth"];
  export const mcpResource: SpikeAuthModule["mcpResource"];
  export type Auth = SpikeAuth;
}
