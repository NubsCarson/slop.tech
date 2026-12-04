import { project } from "vibestack/testing/vitest";
import { standInPlugin } from "./test/stand-in.ts";

export default project({ root: import.meta.dirname, plugins: [standInPlugin] });
