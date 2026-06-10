import { NextRequest, NextResponse } from 'next/server'
import { ensureAdmin } from '@/lib/validation/auth'
import { createLogger } from '@/lib/logger'

const log = createLogger('admin-payouts-mark-paid')

/**
 * POST /api/admin/payouts/mark-paid · { payout_ids: string[], method?: string }
 * Liquida pagos del abogado. Idempotente: solo transiciona filas en 'pending'.
 */
export async function POST(request: NextRequest) {
  const { service, userId } = await ensureAdmin()
  if (!service || !userId) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  let body: { payout_ids?: unknown; method?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Body inválido' }, { status: 400 })
  }

  const payoutIds = Array.isArray(body.payout_ids)
    ? body.payout_ids.filter((id): id is string => typeof id === 'string')
    : []
  if (payoutIds.length === 0) {
    return NextResponse.json({ error: 'payout_ids requerido' }, { status: 400 })
  }
  const method = typeof body.method === 'string' && body.method.trim() ? body.method.trim() : 'manual'

  try {
    const { data: updated, error } = await service
      .from('reviewer_payouts')
      .update({
        status: 'paid',
        paid_at: new Date().toISOString(),
        paid_method: method,
        paid_by: userId,
      })
      .in('id', payoutIds)
      .eq('status', 'pending')
      .select('id, reviewer_id, amount')

    if (error) {
      log.error('mark-paid failed', error)
      return NextResponse.json({ error: 'No se pudo registrar el pago' }, { status: 500 })
    }

    log.info('payouts marked paid', { count: updated?.length ?? 0, by: userId })
    return NextResponse.json({ paid: updated?.length ?? 0 })
  } catch (err) {
    log.error('mark-paid failed', err)
    return NextResponse.json({ error: 'No se pudo registrar el pago' }, { status: 500 })
  }
}
