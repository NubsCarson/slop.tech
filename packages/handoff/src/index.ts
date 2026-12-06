export { handoff, workMachine } from "./area.vibe";
export type { Actor, Driver, Event, Work } from "./area.vibe";
export {
  HandoffProvider,
  clearHandoffTargets,
  configureHandoffTarget,
  handoffScopeKey,
  handoffTargetOf,
  makeHandoffProviderLayer,
} from "./provider.vibe";
export type { HandoffTargetConfig, HeavyExecResult, VendorCloudTarget, VendorHandoffRequest, VendorHandoffResult } from "./provider.vibe";
