import type { TypedSchema, TypedSchemaError } from 'vee-validate'
import type { z } from 'zod'
import { normalizeFormPath } from './utils'

/**
 * Adapt a Zod 4 schema for vee-validate.
 * Replaces `toTypedSchema` from `@vee-validate/zod`, which only supports Zod 3.
 */
export function toTypedSchema<TSchema extends z.ZodType>(
  schema: TSchema,
): TypedSchema<z.input<TSchema>, z.output<TSchema>> {
  return {
    __type: 'VVTypedSchema',
    async parse(values) {
      const result = await schema.safeParseAsync(values)
      if (result.success)
        return { value: result.data, errors: [] }

      const errors: Record<string, TypedSchemaError> = {}
      for (const issue of result.error.issues) {
        const path = normalizeFormPath(issue.path.map(String).join('.'))
        errors[path] ??= { path, errors: [] }
        errors[path].errors.push(issue.message)
      }
      return { errors: Object.values(errors) }
    },
    cast(values) {
      const result = schema.safeParse(values)
      return (result.success ? result.data : values) as z.input<TSchema>
    },
  }
}
