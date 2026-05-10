import { z } from "zod"

const publicSupabaseEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
})

const adminSupabaseEnvSchema = publicSupabaseEnvSchema.extend({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
})

type PublicSupabaseEnv = z.infer<typeof publicSupabaseEnvSchema>
type AdminSupabaseEnv = z.infer<typeof adminSupabaseEnvSchema>

function formatEnvError(scope: string, error: z.ZodError) {
  const details = error.issues
    .map((issue) => `${issue.path.join(".") || "env"} (${issue.message})`)
    .join(", ")

  return `Invalid ${scope} Supabase environment configuration: ${details}`
}

function parseEnv<TSchema extends z.ZodTypeAny>(
  schema: TSchema,
  values: Record<string, string | undefined>,
  scope: string
) {
  const parsed = schema.safeParse(values)

  if (!parsed.success) {
    throw new Error(formatEnvError(scope, parsed.error))
  }

  return parsed.data as z.infer<TSchema>
}

function readPublicSupabaseEnv(): PublicSupabaseEnv {
  return parseEnv(
    publicSupabaseEnvSchema,
    {
      NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    },
    "public"
  )
}

function readAdminSupabaseEnv(): AdminSupabaseEnv {
  return parseEnv(
    adminSupabaseEnvSchema,
    {
      NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    },
    "server"
  )
}

export function hasPublicSupabaseEnv() {
  return publicSupabaseEnvSchema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  }).success
}

export function getPublicSupabaseEnv() {
  const env = readPublicSupabaseEnv()

  return {
    url: env.NEXT_PUBLIC_SUPABASE_URL,
    anonKey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  }
}

export function getAdminSupabaseEnv() {
  const env = readAdminSupabaseEnv()

  return {
    url: env.NEXT_PUBLIC_SUPABASE_URL,
    anonKey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    serviceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY,
  }
}
