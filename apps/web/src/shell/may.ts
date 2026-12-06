import type { OrgFrame } from "../frames.vibe"

type Role = OrgFrame["role"]
export type Gate = "agents" | "billing" | "team"

const opens: Readonly<Record<Gate, ReadonlyArray<Role>>> = {
  agents: ["Owner", "Admin", "Developer"],
  billing: ["Owner", "Admin", "Billing"],
  team: ["Owner", "Admin", "Developer"],
}

export const may = (role: Role | undefined, gate: Gate) => role !== undefined && opens[gate].includes(role)
