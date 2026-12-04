import type * as Declared from "../../.vibe/declarations/src/auth.d.vibe.ts";

declare global {
  type SpikeAuthModule = typeof Declared;
  type SpikeAuth = Declared.Auth;
}
