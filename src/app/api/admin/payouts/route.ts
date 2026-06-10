import { NextRequest, NextResponse } from 'next/server'
import { ensureAdmin } from '@/lib/validation/auth'
import { createLogger } from '@/lib/logger'

const log = createLogger('admin-payouts')

/** GET /api/admin/payouts?status=&reviewer_id= — lo que se debe, agrupado por abogado. */
export async function GET(request: NextRequest) {
  const { service } = await ensureAdmin()
  if (!service) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  const params = request.nextUrl.searchParams
  const status = params.get('status')
  const reviewerId = params.get('reviewer_id')

  try {
    let query = service
      .from('reviewer_payouts')
      .select(`
        id, validation_id, reviewer_id, amount, verdict, status, paid_at, paid_method, created_at,
        reviewer:profiles!reviewer_payouts_reviewer_id_fkey(first_name, last_name, email),
        validation:legal_validations!reviewer_payouts_validation_id_fkey(case_number)
      `)
      .order('created_at', { ascending: false })
      .limit(500)

    if (status === 'pending' || status === 'paid') query = query.eq('status', status)
    if (reviewerId) query = query.eq('reviewer_id', reviewerId)

    const { data: rows, error } = await query
    if (error) {
      log.error('payouts query failed', error)
      return NextResponse.json({ error: 'Error al cargar los pagos' }, { status: 500 })
    }

    const items = (rows || []).map(r => {
      const reviewer = Array.isArray(r.reviewer) ? r.reviewer[0] : r.reviewer
      const validation = Array.isArray(r.validation) ? r.validation[0] : r.validation
      return {
        payout_id: r.id,
        validation_id: r.validation_id,
        case_number: validation?.case_number ?? null,
        reviewer_id: r.reviewer_id,
        reviewer_name: reviewer
          ? [reviewer.first_name, reviewer.last_name].filter(Boolean).join(' ') || reviewer.email
          : null,
        amount: Number(r.amount),
        verdict: r.verdict,
        status: r.status,
        paid_at: r.paid_at,
        paid_method: r.paid_method,
        created_at: r.created_at,
      }
    })

    const byReviewer = new Map<string, { reviewer_id: string; reviewer_name: string | null; pending: number; pending_count: number; paid: number }>()
    for (const it of items) {
      const g = byReviewer.get(it.reviewer_id) ?? {
        reviewer_id: it.reviewer_id,
        reviewer_name: it.reviewer_name,
        pending: 0,
        pending_count: 0,
        paid: 0,
      }
      if (it.status === 'pending') {
        g.pending += it.amount
        g.pending_count += 1
      } else {
        g.paid += it.amount
      }
      byReviewer.set(it.reviewer_id, g)
    }

    return NextResponse.json({ items, summary: Array.from(byReviewer.values()) })
  } catch (err) {
    log.error('payouts failed', err)
    return NextResponse.json({ error: 'Error al cargar los pagos' }, { status: 500 })
  }
}
