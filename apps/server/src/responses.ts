import { z } from '@hono/zod-openapi'
import { errorCodes } from './errors.ts'
import { Slot } from './booking/schemas.ts'

export const ApiErrorBody = z
  .object({
    error: z.enum(errorCodes).openapi({ description: 'Stable code. Translate by this.' }),
    message: z.string().optional().openapi({ description: 'English text for developers' }),
    issues: z
      .array(z.object({ path: z.string(), code: z.string() }))
      .optional()
      .openapi({ description: 'The invalid fields, with `validation_error`' }),
    suggestions: z
      .array(Slot)
      .optional()
      .openapi({ description: 'Nearest free times that day, with `slot_unavailable`' }),
  })
  .openapi('Error')

export const json = <T extends z.ZodType>(schema: T, description: string) => ({
  description,
  content: { 'application/json': { schema } },
})
export const failure = (description: string) => json(ApiErrorBody, description)

/** What any request with a body can fail with, before its fields are looked at. */
export const unreadableBody = {
  400: failure('`invalid_request`: not valid JSON'),
  413: failure('`body_too_large`'),
  415: failure('`unsupported_media_type`'),
}
