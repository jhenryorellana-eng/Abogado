import { NextRequest, NextResponse } from 'next/server'
import { ensureLawyer } from '@/lib/validation/auth'
import { createLogger } from '@/lib/logger'

const log = createLogger('abogado-reviews')

/** GET /api/abogado/reviews?limit= — historial de revisiones cerradas + payout. */
export async function GET(request: NextRequest) {
  const { service, userId } = await ensureLawyer()
  if (!service || !userId) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  const limit = Math.min(Math.max(parseInt(request.nextUrl.searchParams.get('limit') || '', 10) || 50, 1), 200)

  try {
    const { data: rows, error } = await service
      .from('legal_validations')
      .select('id, case_number, service_slug, semaforo, verdict, verdict_at, review_seconds')
      .eq('reviewed_by', userId)
      .in('status', ['validated', 'needs_corrections'])
      .order('verdict_at', { ascending: false })
      .limit(limit)

    if (error) {
      log.error('reviews query failed', error)
      return NextResponse.json({ error: 'Error al cargar el historial' }, { status: 500 })
    }

    const ids = (rows || []).map(r => r.id)
    const payoutsById = new Map<string, { amount: number; status: string }>()
    if (ids.length) {
      const { data: payouts } = await service
        .from('reviewer_payouts')
        .select('validation_id, amount, status')
        .in('validation_id', ids)
      for (const p of payouts || []) {
        payoutsById.set(p.validation_id, { amount: Number(p.amount), status: p.status })
      }
    }

    const items = (rows || []).map(r => {
      const payout = payoutsById.get(r.id)
      return {
        validation_id: r.id,
        case_number: r.case_number,
        service_slug: r.service_slug,
        semaforo: r.semaforo,
        verdict: r.verdict,
        verdict_at: r.verdict_at,
        review_seconds: r.review_seconds,
        payout_amount: payout?.amount ?? null,
        payout_status: (payout?.status as 'pending' | 'paid' | undefined) ?? null,
      }
    })

    return NextResponse.json({ items })
  } catch (err) {
    log.error('reviews failed', err)
    return NextResponse.json({ error: 'Error al cargar el historial' }, { status: 500 })
  }
}
