// Setup inicial: crea el admin (Henry) y un abogado de PRUEBA en el Supabase
// del SaaS. Idempotente: si ya existen, lo reporta y sigue.
// Uso: node scripts/create-users.mjs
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

async function ensureUser({ email, password, role, firstName, lastName }) {
  const { data, error } = await service.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { first_name: firstName, last_name: lastName, role },
  })
  if (error) {
    if (/already|exists|registered/i.test(error.message)) {
      console.log(`= ${email} ya existe (${role})`)
      return null
    }
    throw new Error(`${email}: ${error.message}`)
  }
  const id = data.user.id
  // Refuerzo por si el trigger no corrió
  await service.from('profiles').upsert(
    { id, email, first_name: firstName, last_name: lastName, role },
    { onConflict: 'id' },
  )
  if (role === 'abogado') {
    await service.from('lawyer_profiles').upsert({ id, is_active: true }, { onConflict: 'id' })
  }
  console.log(`+ ${email} creado (${role}) id=${id}`)
  return id
}

// Uso: node scripts/create-users.mjs <email-admin> <password-admin> [email-abogado] [password-abogado]
const adminEmail = process.argv[2]
const adminPwd = process.argv[3]
if (!adminEmail || !adminPwd) {
  console.error('Uso: node scripts/create-users.mjs <email-admin> <password-admin> [email-abogado] [password-abogado]')
  process.exit(1)
}

const adminId = await ensureUser({
  email: adminEmail,
  password: adminPwd,
  role: 'admin',
  firstName: 'Henry',
  lastName: 'Orellana',
})

if (process.argv[4] && process.argv[5]) {
  await ensureUser({
    email: process.argv[4],
    password: process.argv[5],
    role: 'abogado',
    firstName: 'Ana',
    lastName: 'Ramírez',
  })
}

// Verificación de roles
const { data: profiles } = await service
  .from('profiles')
  .select('email, role, first_name, last_name')
console.log('\nPerfiles en la BD:')
for (const p of profiles || []) console.log(`  ${p.email} → ${p.role} (${p.first_name} ${p.last_name})`)
void adminId
