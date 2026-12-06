import type { ComponentProps, MouseEvent } from "react"
import { type Kept, navigate } from "./location.ts"

export type LinkProps = Omit<ComponentProps<"a">, "href"> & {
  readonly to: string
  readonly kept?: Kept
}

const isPlainClick = (event: MouseEvent<HTMLAnchorElement>) =>
  event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && event.currentTarget.target !== "_blank"

export function Link({ to, kept, onClick, ...props }: LinkProps) {
  return (
    <a
      {...props}
      href={to}
      onClick={(event) => {
        onClick?.(event)
        if (event.defaultPrevented || !isPlainClick(event)) return
        event.preventDefault()
        event.currentTarget.closest<HTMLElement>("[popover]")?.hidePopover()
        navigate(to, { kept })
      }}
    />
  )
}
