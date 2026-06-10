// QA: limpia los datos de prueba creados durante el test del flujo
// (casos test-case-flow-*, sus payouts y los usuarios claude-qa.*).
// NO toca los seeds preexistentes (test-case-green-001, red-002, ai-003).
import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'node:fs'

const env = Object.fromEntries(
  readFileSync('C:/Users/mauri/Documents/Trabajos/Abogados/Abogado/.env.local', 'utf8')
    .split(/\r?\n/)
    .filter(l => l.includes('=') && !l.trim().startsWith('#'))
    .map(l => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]),
)

const service = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const { data: qaCases } = await service
  .from('legal_validations')
  .select('id, external_case_id')
  .like('external_case_id', 'test-case-flow-%')

const ids = (qaCases ?? []).map(c => c.id)
console.log(`Casos QA a borrar: ${(qaCases ?? []).map(c => c.external_case_id).join(', ') || '(ninguno)'}`)

if (ids.length) {
  const { error: pErr, count: pCount } = await service
    .from('reviewer_payouts').delete({ count: 'exact' }).in('validation_id', ids)
  if (pErr) throw pErr
  console.log(`Payouts QA borrados: ${pCount}`)

  const { error: vErr, count: vCount } = await service
    .from('legal_validations').delete({ count: 'exact' }).in('id', ids)
  if (vErr) throw vErr
  console.log(`Validaciones QA borradas: ${vCount}`)
}

for (const email of ['claude-qa.admin@usalatinoprime.com', 'claude-qa.abogado@usalatinoprime.com']) {
  const { data: profile } = await service.from('profiles').select('id').eq('email', email).maybeSingle()
  if (!profile) { console.log(`= ${email}: sin perfil`); continue }
  await service.from('lawyer_profiles').delete().eq('id', profile.id)
  await service.from('profiles').delete().eq('id', profile.id)
  const { error } = await service.auth.admin.deleteUser(profile.id)
  if (error) throw new Error(`${email}: ${error.message}`)
  console.log(`- ${email} eliminado (auth + profile)`)
}

const { data: left } = await service.from('profiles').select('email, role')
console.log('\nPerfiles restantes:', (left ?? []).map(p => `${p.email} (${p.role})`).join(' · '))
const { count } = await service
  .from('legal_validations').select('id', { count: 'exact', head: true }).like('external_case_id', 'test-case-flow-%')
console.log(`Casos QA restantes: ${count}`)
