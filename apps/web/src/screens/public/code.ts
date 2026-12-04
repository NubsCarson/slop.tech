// spec/handoff/index.md, "Sign-in from a terminal shows a device code, and only the person confirms it"
const codeShape = /^[A-Z0-9]{4}-[A-Z0-9]{4}$/

export const isCode = (text: string | null): text is string => text !== null && codeShape.test(text)

export const safeBack = (back: string | null, origin = window.location.origin) => {
  if (back === null || !URL.canParse(back, origin)) return undefined
  const url = new URL(back, origin)
  return url.origin === origin ? `${url.pathname}${url.search}${url.hash}` : undefined
}
