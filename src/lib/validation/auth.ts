import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'

type AuthResult =
  | { service: ReturnType<typeof createServiceClient>; userId: string }
  | { service: null; userId: null }

async function ensureRole(role: 'abogado' | 'admin'): Promise<AuthResult> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { service: null, userId: null }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  if (profile?.role !== role) return { service: null, userId: null }
  return { service: createServiceClient(), userId: user.id }
}

/** Autoriza al abogado revisor y entrega el cliente service-role. */
export async function ensureLawyer(): Promise<AuthResult> {
  return ensureRole('abogado')
}

/** Autoriza a Henry (admin) y entrega el cliente service-role. */
export async function ensureAdmin(): Promise<AuthResult> {
  return ensureRole('admin')
}

/**
 * Autoriza una llamada de la API de integración (sistemas externos).
 * Comparación en tiempo constante del header x-api-key.
 */
export function ensureIntegrationKey(request: Request): boolean {
  const provided = request.headers.get('x-api-key') || ''
  const expected = process.env.INTEGRATION_API_KEY || ''
  if (!expected || provided.length !== expected.length) return false
  let diff = 0
  for (let i = 0; i < expected.length; i++) {
    diff |= provided.charCodeAt(i) ^ expected.charCodeAt(i)
  }
  return diff === 0
}
