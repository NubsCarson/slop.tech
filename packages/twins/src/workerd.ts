import { createRequire } from "node:module";

const workerd = createRequire(import.meta.url)("workerd") as { readonly default: string; readonly compatibilityDate: string };

export const workerdBinary: string = workerd.default;
export const workerdNewestDate: string = workerd.compatibilityDate;
