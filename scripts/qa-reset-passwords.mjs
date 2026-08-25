// Resetea la contraseña de los usuarios reales (autorizado por Henry, 10-jun-2026).
// Uso: node scripts/qa-reset-passwords.mjs <email1> <password1> [<email2> <password2> ...]
import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const env = Object.fromEntries(
  readFileSync(join(root, '.env.local'), 'utf8')
    .split(/\r?\n/)
    .filter(l => l.includes('=') && !l.trim().startsWith('#'))
    .map(l => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]),
)
const service = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const args = process.argv.slice(2)
for (let i = 0; i < args.length; i += 2) {
  const [email, password] = [args[i], args[i + 1]]
  const { data: profile } = await service.from('profiles').select('id, role').eq('email', email).maybeSingle()
  if (!profile) { console.log(`! ${email}: no existe`); continue }
  const { error } = await service.auth.admin.updateUserById(profile.id, { password })
  if (error) throw new Error(`${email}: ${error.message}`)
  console.log(`~ ${email} (${profile.role}): contraseña actualizada`)
}
