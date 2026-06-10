import { NextResponse } from 'next/server'
import { ensureLawyer } from '@/lib/validation/auth'
import { getSettings } from '@/lib/validation/settings'
import { createLogger } from '@/lib/logger'

const log = createLogger('abogado-metrics')

const SCORE_BINS: Array<{ label: string; min: number; max: number }> = [
  { label: '<50', min: 0, max: 49 },
  { label: '50-69', min: 50, max: 69 },
  { label: '70-84', min: 70, max: 84 },
  { label: '85-89', min: 85, max: 89 },
  { label: '90-100', min: 90, max: 100 },
]

/** GET /api/abogado/metrics — productividad del revisor. */
export async function GET() {
  const { service, userId } = await ensureLawyer()
  if (!service || !userId) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  try {
    const [{ data: rows, error }, settings] = await Promise.all([
      service
        .from('legal_validations')
        .select('semaforo, ai_score, verdict, review_seconds')
        .eq('reviewed_by', userId)
        .in('status', ['validated', 'needs_corrections']),
      getSettings(service),
    ])

    if (error) {
      log.error('metrics query failed', error)
      return NextResponse.json({ error: 'Error al cargar las métricas' }, { status: 500 })
    }

    const reviews = rows || []
    const total = reviews.length
    const seconds = reviews.map(r => r.review_seconds).filter((s): s is number => typeof s === 'number' && s > 0)
    const avgSeconds = seconds.length ? seconds.reduce((a, b) => a + b, 0) / seconds.length : null

    const bySemaforo = (['green', 'amber', 'red'] as const).map(sf => {
      const subset = reviews.filter(r => r.semaforo === sf)
      const subSeconds = subset.map(r => r.review_seconds).filter((s): s is number => typeof s === 'number' && s > 0)
      return {
        semaforo: sf,
        count: subset.length,
        avg_seconds: subSeconds.length ? Math.round(subSeconds.reduce((a, b) => a + b, 0) / subSeconds.length) : null,
      }
    })

    const validated = reviews.filter(r => r.verdict === 'validated').length

    return NextResponse.json({
      totals: {
        reviews: total,
        validated,
        corrections: total - validated,
        validation_rate: total ? Math.round((validated / total) * 100) : null,
        avg_seconds: avgSeconds ? Math.round(avgSeconds) : null,
        reviews_per_hour: avgSeconds ? Number((3600 / avgSeconds).toFixed(1)) : null,
      },
      by_semaforo: bySemaforo,
      score_bins: SCORE_BINS.map(b => ({
        label: b.label,
        count: reviews.filter(r => typeof r.ai_score === 'number' && r.ai_score >= b.min && r.ai_score <= b.max).length,
      })),
      batch: {
        done: total,
        size: settings.batch_size,
        remaining: Math.max(0, settings.batch_size - total),
        projected_hours_to_finish: avgSeconds
          ? Number(((Math.max(0, settings.batch_size - total) * avgSeconds) / 3600).toFixed(1))
          : null,
      },
    })
  } catch (err) {
    log.error('metrics failed', err)
    return NextResponse.json({ error: 'Error al cargar las métricas' }, { status: 500 })
  }
}
