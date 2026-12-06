// spec/handoff/index.md, "Sign-in from a terminal shows a device code, and only the person confirms it"
const codeShape = /^[A-Z0-9]{4}-[A-Z0-9]{4}$/

export const isCode = (text: string | null): text is string => text !== null && codeShape.test(text)

const parsed = (back: string, origin: string) => {
  try {
    return new URL(back, origin)
  } catch {
    return undefined
  }
}

export const safeBack = (back: string | null, origin = window.location.origin) => {
  const url = back === null ? undefined : parsed(back, origin)
  return url?.origin === origin && !url.pathname.startsWith("//") ? `${url.pathname}${url.search}${url.hash}` : undefined
}
