import { Redacted, Schema, SchemaAST } from "effect"

export const shownKey = "vc/shown"

export const hidden = "<redacted>"

const isShown = (ast: SchemaAST.AST): boolean =>
  ast.annotations?.[shownKey] === true || (ast.checks ?? []).some((check) => check.annotations?.[shownKey] === true)

const publicKey = (ast: SchemaAST.AST, marked: boolean): boolean => {
  const shownHere = marked || isShown(ast)
  switch (ast._tag) {
    case "Literal":
      return true
    case "Enum":
    case "String":
    case "TemplateLiteral":
      return shownHere
    case "Union":
      return ast.types.every((type) => publicKey(type, shownHere))
    case "Suspend":
      return publicKey(ast.thunk(), shownHere)
    case "Any":
    case "Arrays":
    case "BigInt":
    case "Boolean":
    case "Declaration":
    case "Never":
    case "Null":
    case "Number":
    case "ObjectKeyword":
    case "Objects":
    case "Symbol":
    case "Undefined":
    case "UniqueSymbol":
    case "Unknown":
    case "Void":
      return false
  }
}

const fields = (ast: SchemaAST.Objects, value: object, marked: boolean): unknown => {
  const record = value as Record<PropertyKey, unknown>
  const named = new Set<PropertyKey>(ast.propertySignatures.map((p) => p.name))
  const out: Record<string, unknown> = {}
  for (const p of ast.propertySignatures) {
    if (typeof p.name !== "string" || !Object.hasOwn(record, p.name)) continue
    out[p.name] = walk(p.type, record[p.name], marked)
  }
  for (const key of Object.keys(record)) {
    if (named.has(key)) continue
    const signature = ast.indexSignatures.find((s) => publicKey(s.parameter, false) && Schema.is(Schema.make(s.parameter))(key))
    if (signature === undefined) return hidden
    out[key] = walk(signature.type, record[key], marked)
  }
  return out
}

const elementAt = (ast: SchemaAST.Arrays, at: number, length: number): SchemaAST.AST | undefined => {
  if (at < ast.elements.length) return ast.elements[at]
  const [rest, ...after] = ast.rest
  const fromEnd = length - at
  return fromEnd <= after.length ? after[after.length - fromEnd] : rest
}

const walk = (ast: SchemaAST.AST, value: unknown, marked: boolean): unknown => {
  if (Redacted.isRedacted(value)) return hidden
  const shownHere = marked || isShown(ast)
  switch (ast._tag) {
    case "Literal":
    case "Null":
    case "Undefined":
    case "Void":
      return value
    case "Enum":
    case "Number":
    case "Boolean":
    case "String":
    case "TemplateLiteral":
      return shownHere ? value : hidden
    case "BigInt":
      return shownHere && typeof value === "bigint" ? value.toString() : hidden
    case "Suspend":
      return walk(ast.thunk(), value, shownHere)
    case "Union": {
      const member = ast.types.find((type) => Schema.is(Schema.make(type))(value))
      if (member === undefined || (member._tag === "Literal" && !shownHere)) return hidden
      return walk(member, value, shownHere)
    }
    case "Arrays": {
      if (!Array.isArray(value)) return hidden
      return value.map((item: unknown, at) => {
        const type = elementAt(ast, at, value.length)
        return type === undefined ? hidden : walk(type, item, shownHere)
      })
    }
    case "Objects":
      return typeof value === "object" && value !== null && !Array.isArray(value) ? fields(ast, value, shownHere) : hidden
    case "Declaration": {
      const [fieldsOf, ...rest] = ast.typeParameters
      const isRecord = typeof value === "object" && value !== null && !Array.isArray(value)
      return fieldsOf?._tag === "Objects" && rest.length === 0 && isRecord ? fields(fieldsOf, value, shownHere) : hidden
    }
    case "Any":
    case "Never":
    case "ObjectKeyword":
    case "Symbol":
    case "UniqueSymbol":
    case "Unknown":
      return hidden
  }
}

/** @throws {never} */
export function shownForm(schema: Schema.Top, value: unknown): unknown {
  return walk(SchemaAST.toType(schema.ast), value, false)
}

/** @throws {never} */
export function shown<S extends Schema.Top>(schema: S): S["Rebuild"] {
  return schema.annotate({ [shownKey]: true })
}

const tagged = (value: unknown): unknown => {
  if (Redacted.isRedacted(value)) return ["r", tagged(Redacted.value(value))]
  switch (typeof value) {
    case "string":
      return ["s", value]
    case "number":
      return ["n", Object.is(value, -0) ? "-0" : String(value)]
    case "boolean":
      return ["b", value]
    case "bigint":
      return ["i", value.toString()]
    case "undefined":
      return ["u"]
    case "object":
      if (value === null) return ["z"]
      if (Array.isArray(value)) return ["a", ...value.map(tagged)]
      if (value instanceof Date) return ["d", String(value.getTime())]
      if (value instanceof Uint8Array) return ["y", ...value]
      if (value instanceof Map) return ["m", ...[...value].map(([k, v]) => [tagged(k), tagged(v)])]
      if (value instanceof Set) return ["e", ...[...value].map(tagged)]
      return ["o", ...Object.keys(value).sort().map((key) => [key, tagged((value as Record<string, unknown>)[key])])]
    case "function":
    case "symbol":
      return ["?", typeof value]
  }
}

/** @throws {never} */
export function exactForm(value: unknown): string {
  return JSON.stringify(tagged(value))
}

/** @throws {never} */
export function revealed(value: unknown): unknown {
  if (Redacted.isRedacted(value)) return Redacted.value(value)
  if (Array.isArray(value)) return value.map(revealed)
  if (typeof value !== "object" || value === null) return value
  const proto: unknown = Object.getPrototypeOf(value)
  if (proto !== Object.prototype && proto !== null) return value
  return Object.fromEntries(Object.entries(value).map(([key, held]) => [key, revealed(held)]))
}
