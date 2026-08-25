// QA: crea o elimina un abogado temporal para verificación post-deploy.
// Uso: node scripts/qa-temp-user.mjs create|delete <email> [password]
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

const [action, email, password] = process.argv.slice(2)
if (action === 'create') {
  const { data, error } = await service.auth.admin.createUser({
    email, password, email_confirm: true,
    user_metadata: { first_name: 'QA', last_name: 'Temp', role: 'abogado' },
  })
  if (error) throw new Error(error.message)
  await service.from('profiles').upsert(
    { id: data.user.id, email, first_name: 'QA', last_name: 'Temp', role: 'abogado' },
    { onConflict: 'id' },
  )
  await service.from('lawyer_profiles').upsert({ id: data.user.id, is_active: true }, { onConflict: 'id' })
  console.log(`+ ${email} creado (abogado temporal)`)
} else if (action === 'delete') {
  const { data: profile } = await service.from('profiles').select('id').eq('email', email).maybeSingle()
  if (!profile) { console.log(`= ${email}: no existe`); process.exit(0) }
  await service.from('lawyer_profiles').delete().eq('id', profile.id)
  await service.from('profiles').delete().eq('id', profile.id)
  const { error } = await service.auth.admin.deleteUser(profile.id)
  if (error) throw new Error(error.message)
  console.log(`- ${email} eliminado`)
} else {
  console.error('Uso: node scripts/qa-temp-user.mjs create|delete <email> [password]')
  process.exit(1)
}
