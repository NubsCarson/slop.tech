import path from "node:path"

export const kitStandIn = path.resolve(import.meta.dirname, "kit.ts")

export const standInPlugin = {
  name: "vc-kit-stand-in",
  enforce: "pre" as const,
  resolveId(source: string, importer: string | undefined) {
    return source === "@vc/kit" && importer !== kitStandIn ? kitStandIn : null
  },
}
