import { NextRequest, NextResponse } from 'next/server'
import { ensureAdmin } from '@/lib/validation/auth'
import { getSettings } from '@/lib/validation/settings'
import { createLogger } from '@/lib/logger'

const log = createLogger('admin-settings')

/** GET /api/admin/settings — ajustes del servicio. */
export async function GET() {
  const { service } = await ensureAdmin()
  if (!service) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  const settings = await getSettings(service)
  return NextResponse.json({ settings })
}

function num(v: unknown, min: number, max: number): number | undefined {
  if (typeof v !== 'number' || Number.isNaN(v)) return undefined
  return Math.min(Math.max(v, min), max)
}

/** PUT /api/admin/settings — actualiza el singleton (solo campos válidos presentes). */
export async function PUT(request: NextRequest) {
  const { service, userId } = await ensureAdmin()
  if (!service || !userId) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Body inválido' }, { status: 400 })
  }

  const patch: Record<string, number | boolean> = {}
  const tariff = num(body.tariff_per_review, 1, 10000)
  if (tariff !== undefined) patch.tariff_per_review = tariff
  if (typeof body.pay_corrections === 'boolean') patch.pay_corrections = body.pay_corrections
  const batch = num(body.batch_size, 1, 100000)
  if (batch !== undefined) patch.batch_size = Math.round(batch)
  if (typeof body.auto_trigger_ai === 'boolean') patch.auto_trigger_ai = body.auto_trigger_ai
  const green = num(body.green_min_score, 0, 100)
  if (green !== undefined) patch.green_min_score = Math.round(green)
  const amber = num(body.amber_min_score, 0, 100)
  if (amber !== undefined) patch.amber_min_score = Math.round(amber)
  const ttl = num(body.lock_ttl_minutes, 5, 24 * 60)
  if (ttl !== undefined) patch.lock_ttl_minutes = Math.round(ttl)
  const premium = num(body.premium_price, 0, 1000000)
  if (premium !== undefined) patch.premium_price = premium
  const normal = num(body.normal_price, 0, 1000000)
  if (normal !== undefined) patch.normal_price = normal

  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ error: 'Nada que actualizar' }, { status: 400 })
  }
  if (
    typeof patch.green_min_score === 'number' &&
    typeof patch.amber_min_score === 'number' &&
    patch.amber_min_score >= patch.green_min_score
  ) {
    return NextResponse.json({ error: 'El umbral ámbar debe ser menor que el verde' }, { status: 400 })
  }

  const { data: updated, error } = await service
    .from('legal_validation_settings')
    .update({ ...patch, updated_at: new Date().toISOString(), updated_by: userId })
    .eq('id', true)
    .select('*')
    .single()

  if (error) {
    log.error('settings update failed', error)
    return NextResponse.json({ error: 'No se pudieron guardar los ajustes' }, { status: 500 })
  }

  log.info('settings updated', { by: userId, fields: Object.keys(patch) })
  return NextResponse.json({ settings: updated })
}
