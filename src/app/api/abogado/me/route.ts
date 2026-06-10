import { NextResponse } from 'next/server'
import { ensureLawyer } from '@/lib/validation/auth'
import { getSettings } from '@/lib/validation/settings'
import { createLogger } from '@/lib/logger'

const log = createLogger('abogado-me')

/** GET /api/abogado/me — perfil + en curso + KPIs de hoy + lote. */
export async function GET() {
  const { service, userId } = await ensureLawyer()
  if (!service || !userId) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  try {
    const [{ data: profile }, { data: inReview }, settings] = await Promise.all([
      service.from('profiles').select('first_name, last_name').eq('id', userId).single(),
      service
        .from('legal_validations')
        .select('id, case_number, semaforo, ai_score, locked_at, lock_expires_at')
        .eq('locked_by', userId)
        .eq('status', 'in_review')
        .maybeSingle(),
      getSettings(service),
    ])

    const todayStart = new Date()
    todayStart.setUTCHours(0, 0, 0, 0)

    const [{ data: todayValidations }, { data: allPayouts }] = await Promise.all([
      service
        .from('legal_validations')
        .select('verdict, review_seconds')
        .eq('reviewed_by', userId)
        .gte('verdict_at', todayStart.toISOString()),
      service
        .from('reviewer_payouts')
        .select('amount, status')
        .eq('reviewer_id', userId),
    ])

    const today = todayValidations || []
    const seconds = today.map(v => v.review_seconds).filter((s): s is number => typeof s === 'number')
    const payouts = allPayouts || []

    return NextResponse.json({
      lawyer: {
        id: userId,
        name: [profile?.first_name, profile?.last_name].filter(Boolean).join(' ') || 'Abogado',
      },
      in_review: inReview
        ? {
            validation_id: inReview.id,
            case_number: inReview.case_number,
            semaforo: inReview.semaforo,
            ai_score: inReview.ai_score,
            locked_at: inReview.locked_at,
            lock_expires_at: inReview.lock_expires_at,
          }
        : null,
      today: {
        reviewed: today.length,
        validated: today.filter(v => v.verdict === 'validated').length,
        corrections: today.filter(v => v.verdict === 'needs_corrections').length,
        earned: today.length * Number(settings.tariff_per_review),
        avg_seconds: seconds.length
          ? Math.round(seconds.reduce((a, b) => a + b, 0) / seconds.length)
          : null,
      },
      batch: {
        earned_total: payouts.reduce((a, p) => a + Number(p.amount), 0),
        pending_amount: payouts.filter(p => p.status === 'pending').reduce((a, p) => a + Number(p.amount), 0),
        reviews_done: payouts.length,
        batch_size: settings.batch_size,
        tariff_per_review: Number(settings.tariff_per_review),
      },
    })
  } catch (err) {
    log.error('me failed', err)
    return NextResponse.json({ error: 'Error al cargar el perfil' }, { status: 500 })
  }
}
