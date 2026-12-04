import { Redacted, Schema, SchemaAST } from "effect"

export const shownKey = "vc/shown"

export const hidden = "<redacted>"

const isShown = (ast: SchemaAST.AST): boolean => SchemaAST.resolveAt<boolean>(shownKey)(ast) === true

const publicKey = (ast: SchemaAST.AST): boolean => {
  switch (ast._tag) {
    case "Literal":
    case "Enum":
      return true
    case "String":
    case "TemplateLiteral":
      return isShown(ast)
    case "Union":
      return ast.types.every(publicKey)
    case "Suspend":
      return publicKey(ast.thunk())
    default:
      return false
  }
}

const fields = (ast: SchemaAST.Objects, value: object): unknown => {
  const record = value as Record<PropertyKey, unknown>
  const named = new Set<PropertyKey>(ast.propertySignatures.map((p) => p.name))
  const out: Record<string, unknown> = {}
  for (const p of ast.propertySignatures) {
    if (typeof p.name !== "string" || !Object.hasOwn(record, p.name)) continue
    out[p.name] = walk(p.type, record[p.name])
  }
  for (const key of Object.keys(record)) {
    if (named.has(key)) continue
    const signature = ast.indexSignatures.find((s) => publicKey(s.parameter) && Schema.is(Schema.make(s.parameter))(key))
    if (signature === undefined) return hidden
    out[key] = walk(signature.type, record[key])
  }
  return out
}

const walk = (ast: SchemaAST.AST, value: unknown): unknown => {
  if (Redacted.isRedacted(value)) return hidden
  switch (ast._tag) {
    case "Literal":
    case "Enum":
    case "Number":
    case "Boolean":
    case "Null":
    case "Undefined":
    case "Void":
      return value
    case "BigInt":
      return typeof value === "bigint" ? value.toString() : hidden
    case "String":
    case "TemplateLiteral":
      return isShown(ast) ? value : hidden
    case "Suspend":
      return walk(ast.thunk(), value)
    case "Union": {
      const member = ast.types.find((type) => Schema.is(Schema.make(type))(value))
      return member === undefined ? hidden : walk(member, value)
    }
    case "Arrays": {
      if (!Array.isArray(value)) return hidden
      return value.map((item: unknown, at) => {
        const type = ast.elements[at] ?? ast.rest[0]
        return type === undefined ? hidden : walk(type, item)
      })
    }
    case "Objects":
      return typeof value === "object" && value !== null && !Array.isArray(value) ? fields(ast, value) : hidden
    default:
      return hidden
  }
}

/** @throws {never} */
export function shownForm(schema: Schema.Top, value: unknown): unknown {
  return walk(SchemaAST.toType(schema.ast), value)
}

/** @throws {never} */
export function shown<S extends Schema.Top>(schema: S): S["Rebuild"] {
  return schema.annotate({ [shownKey]: true })
}
