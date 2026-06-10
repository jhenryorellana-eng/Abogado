import { NextResponse } from 'next/server'
import { ensureAdmin } from '@/lib/validation/auth'
import { createLogger } from '@/lib/logger'

const log = createLogger('admin-reviewers')

/** GET /api/admin/reviewers — abogados activos: en curso, ritmo de hoy y totales. */
export async function GET() {
  const { service } = await ensureAdmin()
  if (!service) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  try {
    const { data: lawyers, error } = await service
      .from('profiles')
      .select('id, first_name, last_name, email, lawyer_profiles(bar_number, bar_state, is_active)')
      .eq('role', 'abogado')

    if (error) {
      log.error('lawyers query failed', error)
      return NextResponse.json({ error: 'Error al cargar los revisores' }, { status: 500 })
    }

    const ids = (lawyers || []).map(l => l.id)
    const todayStart = new Date()
    todayStart.setUTCHours(0, 0, 0, 0)

    const [{ data: inReviewRows }, { data: todayRows }, { data: payoutRows }] = await Promise.all([
      ids.length
        ? service
            .from('legal_validations')
            .select('locked_by, case_number, semaforo, locked_at')
            .in('locked_by', ids)
            .eq('status', 'in_review')
        : Promise.resolve({ data: [] as never[] }),
      ids.length
        ? service
            .from('legal_validations')
            .select('reviewed_by, verdict, review_seconds')
            .in('reviewed_by', ids)
            .gte('verdict_at', todayStart.toISOString())
        : Promise.resolve({ data: [] as never[] }),
      ids.length
        ? service
            .from('reviewer_payouts')
            .select('reviewer_id, amount, status')
            .in('reviewer_id', ids)
        : Promise.resolve({ data: [] as never[] }),
    ])

    const reviewers = (lawyers || []).map(l => {
      const lp = Array.isArray(l.lawyer_profiles) ? l.lawyer_profiles[0] : l.lawyer_profiles
      const current = (inReviewRows || []).find(r => r.locked_by === l.id) ?? null
      const today = (todayRows || []).filter(r => r.reviewed_by === l.id)
      const payouts = (payoutRows || []).filter(p => p.reviewer_id === l.id)
      const seconds = today.map(r => r.review_seconds).filter((s): s is number => typeof s === 'number')

      return {
        id: l.id,
        name: [l.first_name, l.last_name].filter(Boolean).join(' ') || l.email || 'Abogado',
        email: l.email,
        bar_number: lp?.bar_number ?? null,
        bar_state: lp?.bar_state ?? null,
        is_active: lp?.is_active ?? true,
        in_review: current
          ? { case_number: current.case_number, semaforo: current.semaforo, locked_at: current.locked_at }
          : null,
        today: {
          reviewed: today.length,
          validated: today.filter(r => r.verdict === 'validated').length,
          corrections: today.filter(r => r.verdict === 'needs_corrections').length,
          avg_seconds: seconds.length ? Math.round(seconds.reduce((a, b) => a + b, 0) / seconds.length) : null,
        },
        totals: {
          reviews: payouts.length,
          earned: payouts.reduce((a, p) => a + Number(p.amount), 0),
          pending: payouts.filter(p => p.status === 'pending').reduce((a, p) => a + Number(p.amount), 0),
        },
      }
    })

    return NextResponse.json({ reviewers })
  } catch (err) {
    log.error('reviewers failed', err)
    return NextResponse.json({ error: 'Error al cargar los revisores' }, { status: 500 })
  }
}
