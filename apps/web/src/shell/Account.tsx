// spec/identity/index.md, "Story: Work as a team"
import { Link } from "../Link.tsx"
import { navigate } from "../location.ts"
import { signOut } from "../session.vibe"
import { Menu, MenuButton, MenuLink } from "./Menu.tsx"
import { to, type Where } from "./where.ts"

export type Self = Pick<Where, "runtime" | "viewer" | "route">

const leave = async (where: Self) => {
  await where.runtime.runPromise(signOut())
  navigate("/signin?mode=in")
}

export function AccountItems({ where, item }: { readonly where: Self; readonly item: string }) {
  return (
    <>
      <Link to={to.account()} className={item} aria-current={where.route.place === "account" ? "page" : undefined}>Your account</Link>
      {where.viewer.staff ? <Link to={to.staff()} className={item} aria-current={where.route.place === "staff" ? "page" : undefined}>Staff console</Link> : null}
      <button type="button" className={item} onClick={() => void leave(where)}>Sign out</button>
    </>
  )
}

export function Avatar({ name }: { readonly name: string }) {
  const initials = name.split(/\s+/).map((part) => part[0] ?? "").slice(0, 2).join("").toUpperCase()
  return <span aria-hidden className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-semibold text-accent-foreground">{initials}</span>
}

export function YourAccount({ where }: { readonly where: Self }) {
  return (
    <Menu label={`${where.viewer.name}, your account`} side="right" buttonClassName="rounded-full p-0.5" button={<Avatar name={where.viewer.name} />}>
      <MenuLink to={to.account()}>Your account</MenuLink>
      {where.viewer.staff ? <MenuLink to={to.staff()}>Staff console</MenuLink> : null}
      <MenuButton onClick={() => void leave(where)}>Sign out</MenuButton>
    </Menu>
  )
}

export function AccountMenu({ where }: { readonly where: Self }) {
  return (
    <div className="hidden md:flex">
      <YourAccount where={where} />
    </div>
  )
}
