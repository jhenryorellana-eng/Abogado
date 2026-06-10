import { createClient as createSupabaseClient } from '@supabase/supabase-js'

/**
 * Cliente service-role: BYPASA RLS. Solo en route handlers DESPUÉS de
 * autorizar al caller (ensureLawyer/ensureAdmin) o tras verificar la
 * x-api-key de integración. Nunca exponer al browser.
 */
export function createServiceClient() {
  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  )
}
