import type { z } from 'zod'

// Zod 4 removed ZodEffects: refinements no longer wrap the object schema, so the form schema is a plain ZodObject.
export type ZodObjectOrWrapped = z.ZodObject<any>

type AnyZod = z.ZodType | z.core.$ZodType

function getDef(schema: AnyZod): any {
  return (schema as any)?._zod?.def
}

/**
 * Get the Zod 3 style type name (e.g. "ZodString", "ZodOptional") of a Zod 4 schema.
 */
export function getZodTypeName(schema: AnyZod | null | undefined): string {
  const type: string | undefined = schema ? getDef(schema)?.type : undefined
  if (!type)
    return ''
  return `Zod${type.replace(/(^|_)(\w)/g, (_, __, c: string | undefined) => (c ?? '').toUpperCase())}`
}

/**
 * Get the next schema down the wrapper stack (optional, nullable, default, pipe, ...), if any.
 */
function getInnerSchema(schema: AnyZod): AnyZod | undefined {
  const def = getDef(schema)
  if (!def)
    return undefined
  if (def.innerType)
    return def.innerType
  if (def.type === 'pipe')
    return def.in
  if (def.type === 'lazy')
    return def.getter()
  return undefined
}

/**
 * Beautify a camelCase string.
 * e.g. "myString" -> "My String"
 */
export function beautifyObjectName(string: string) {
  // Remove bracketed indices
  // if numbers only return the string
  let output = string.replace(/\[\d+\]/g, '').replace(/([A-Z])/g, ' $1')
  output = output.charAt(0).toUpperCase() + output.slice(1)
  return output
}

/**
 * Parse string and extract the index
 * @param string
 * @returns index or undefined
 */
export function getIndexIfArray(string: string) {
  const indexRegex = /\[(\d+)\]/
  // Match the index
  const match = string.match(indexRegex)
  // Extract the index (number)
  const index = match ? Number.parseInt(match[1]) : undefined
  return index
}

/**
 * Get the lowest level Zod type.
 * This will unpack optionals, defaults, pipes, etc.
 */
export function getBaseSchema<ChildType extends AnyZod = z.ZodType>(schema: AnyZod | null | undefined): ChildType | null {
  if (!schema)
    return null
  const inner = getInnerSchema(schema)
  if (inner)
    return getBaseSchema(inner)
  return schema as ChildType
}

/**
 * Get the type name of the lowest level Zod type.
 * This will unpack optionals, refinements, etc.
 */
export function getBaseType(schema: AnyZod | null | undefined) {
  return getZodTypeName(getBaseSchema(schema))
}

/**
 * Get the options of an enum schema, if it is one.
 */
export function getEnumOptions(schema: AnyZod | null | undefined): string[] | undefined {
  const def = schema ? getDef(schema) : undefined
  if (def?.type !== 'enum' || !def.entries)
    return undefined
  return Object.values(def.entries) as string[]
}

/**
 * Search for a "ZodDefault" in the Zod stack and return its value.
 */
export function getDefaultValueInZodStack(schema: AnyZod): any {
  const def = getDef(schema)
  if (!def)
    return undefined
  if (def.type === 'default' || def.type === 'prefault')
    return typeof def.defaultValue === 'function' ? def.defaultValue() : def.defaultValue
  const inner = getInnerSchema(schema)
  if (inner)
    return getDefaultValueInZodStack(inner)
  return undefined
}

export function getObjectFormSchema(
  schema: ZodObjectOrWrapped,
): z.ZodObject<any> {
  return getBaseSchema(schema) as z.ZodObject<any>
}

function isIndex(value: unknown): value is number {
  return Number(value) >= 0
}
/**
 * Constructs a path with dot paths for arrays to use brackets to be compatible with vee-validate path syntax
 */
export function normalizeFormPath(path: string): string {
  const pathArr = path.split('.')
  if (!pathArr.length)
    return ''

  let fullPath = String(pathArr[0])
  for (let i = 1; i < pathArr.length; i++) {
    if (isIndex(pathArr[i])) {
      fullPath += `[${pathArr[i]}]`
      continue
    }

    fullPath += `.${pathArr[i]}`
  }

  return fullPath
}

type NestedRecord = Record<string, unknown> | { [k: string]: NestedRecord }
/**
 * Checks if the path opted out of nested fields using `[fieldName]` syntax
 */
export function isNotNestedPath(path: string) {
  return /^\[.+\]$/i.test(path)
}
function isObject(obj: unknown): obj is Record<string, unknown> {
  return obj !== null && !!obj && typeof obj === 'object' && !Array.isArray(obj)
}
function isContainerValue(value: unknown): value is Record<string, unknown> {
  return isObject(value) || Array.isArray(value)
}
function cleanupNonNestedPath(path: string) {
  if (isNotNestedPath(path))
    return path.replace(/\[|\]/gi, '')

  return path
}

/**
 * Gets a nested property value from an object
 */
export function getFromPath<TValue = unknown>(object: NestedRecord | undefined, path: string): TValue | undefined
export function getFromPath<TValue = unknown, TFallback = TValue>(
  object: NestedRecord | undefined,
  path: string,
  fallback?: TFallback,
): TValue | TFallback
export function getFromPath<TValue = unknown, TFallback = TValue>(
  object: NestedRecord | undefined,
  path: string,
  fallback?: TFallback,
): TValue | TFallback | undefined {
  if (!object)
    return fallback

  if (isNotNestedPath(path))
    return object[cleanupNonNestedPath(path)] as TValue | undefined

  const resolvedValue = (path || '')
    .split(/\.|\[(\d+)\]/)
    .filter(Boolean)
    .reduce((acc, propKey) => {
      if (isContainerValue(acc) && propKey in acc)
        return acc[propKey]

      return fallback
    }, object as unknown)

  return resolvedValue as TValue | undefined
}
