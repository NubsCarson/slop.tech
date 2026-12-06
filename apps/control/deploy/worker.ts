import * as Cloudflare from "@alchemy.run/cloudflare";
import { areas } from "../src/areas.vibe";
import { controlWorker } from "../src/durable.vibe";
import { nobody } from "../src/edge.auth.vibe";

export default Cloudflare.Worker("Control", { main: import.meta.url }, controlWorker(areas, nobody));
