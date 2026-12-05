import type { Role } from "@/lib/auth/roles";

const MANAGER_GIVES = ["cashier", "barista", "rider"] as const satisfies readonly Role[];
const OWNER_GIVES = [...MANAGER_GIVES, "manager"] as const satisfies readonly Role[];

/** The roles this person may give to staff. Nobody gives `owner` or `customer` here. */
export function assignableRoles(actor: Role): readonly Role[] {
  if (actor === "owner") return OWNER_GIVES;
  if (actor === "manager") return MANAGER_GIVES;
  return [];
}

/** Whether `actor` may edit, reset or deactivate `target`: never themselves, and only roles they could give. */
export function canManage(actor: { id: string; role: Role }, target: { id: string; role: Role }): boolean {
  return actor.id !== target.id && assignableRoles(actor.role).includes(target.role);
}

/** Whether `actor` may put `target` on the schedule: anyone they could manage, and themselves. */
export function canSchedule(actor: { id: string; role: Role }, target: { id: string; role: Role }): boolean {
  if (assignableRoles(actor.role).length === 0) return false;
  return target.id === actor.id || assignableRoles(actor.role).includes(target.role);
}

export const STAFF_MESSAGES = {
  self: "You can't change your own account here.",
  notAllowed: "You can't manage this account.",
  missing: "That staff account doesn't exist.",
  emailTaken: "An account with this email already exists.",
  role: "Choose a role you're allowed to give.",
  onTheWay: (name: string, n: number) =>
    n === 1
      ? `${name} has 1 delivery on the way. Mark it delivered or cancel it first.`
      : `${name} has ${n} deliveries on the way. Mark them delivered or cancel them first.`,
} as const;
