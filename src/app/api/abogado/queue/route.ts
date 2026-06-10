import { NextRequest, NextResponse } from 'next/server'
import { ensureLawyer } from '@/lib/validation/auth'
import { findingsSummary } from '@/lib/validation/serialize'
import { createLogger } from '@/lib/logger'
import type { LegalValidation, Semaforo } from '@/types/db'

const log = createLogger('abogado-queue')

const DEFAULT_LIMIT = 50
const MAX_LIMIT = 100

/**
 * GET /api/abogado/queue?semaforo=&limit=&cursor=
 * Cola FIFO disponible + el expediente en curso. Orden ESTRICTO por
 * enqueued_at ASC; el filtro por semáforo no altera el orden.
 */
export async function GET(request: NextRequest) {
  const { service, userId } = await ensureLawyer()
  if (!service || !userId) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  const params = request.nextUrl.searchParams
  const semaforoParam = params.get('semaforo')
  const semaforo: Semaforo | null =
    semaforoParam === 'green' || semaforoParam === 'amber' || semaforoParam === 'red'
      ? semaforoParam
      : null
  const limit = Math.min(Math.max(parseInt(params.get('limit') || '', 10) || DEFAULT_LIMIT, 1), MAX_LIMIT)
  const cursor = params.get('cursor')

  try {
    const { data: inReview } = await service
      .from('legal_validations')
      .select('id, case_number, semaforo, ai_score, service_slug, enqueued_at, locked_at, lock_expires_at')
      .eq('locked_by', userId)
      .eq('status', 'in_review')
      .maybeSingle()

    const { data: countRows } = await service
      .from('legal_validations')
      .select('semaforo')
      .eq('status', 'queued')
      .is('locked_by', null)

    const counts = { total: 0, green: 0, amber: 0, red: 0, sin_semaforo: 0 }
    for (const row of countRows || []) {
      counts.total += 1
      if (row.semaforo === 'green') counts.green += 1
      else if (row.semaforo === 'amber') counts.amber += 1
      else if (row.semaforo === 'red') counts.red += 1
      else counts.sin_semaforo += 1
    }

    let query = service
      .from('legal_validations')
      .select('id, case_number, client_label, service_slug, semaforo, ai_score, review, prereview_status, enqueued_at')
      .eq('status', 'queued')
      .is('locked_by', null)
      .order('enqueued_at', { ascending: true })
      .limit(limit + 1)

    if (semaforo) query = query.eq('semaforo', semaforo)
    if (cursor) query = query.gt('enqueued_at', cursor)

    const { data: rows, error } = await query
    if (error) {
      log.error('queue query failed', error)
      return NextResponse.json({ error: 'Error al cargar la cola' }, { status: 500 })
    }

    const page = (rows || []).slice(0, limit)
    const hasMore = (rows || []).length > limit

    const items = page.map((row, idx) => ({
      validation_id: row.id,
      case_number: row.case_number,
      client_label: row.client_label,
      service_slug: row.service_slug,
      semaforo: row.semaforo,
      ai_score: row.ai_score,
      prereview_status: row.prereview_status,
      summary: (row.review as LegalValidation['review'])?.summary ?? null,
      findings_summary: findingsSummary(row as Pick<LegalValidation, 'review'>),
      enqueued_at: row.enqueued_at,
      claimable: !inReview && idx === 0 && !cursor,
    }))

    return NextResponse.json({
      in_review: inReview
        ? {
            validation_id: inReview.id,
            case_number: inReview.case_number,
            semaforo: inReview.semaforo,
            ai_score: inReview.ai_score,
            service_slug: inReview.service_slug,
            enqueued_at: inReview.enqueued_at,
            locked_at: inReview.locked_at,
            lock_expires_at: inReview.lock_expires_at,
          }
        : null,
      counts,
      items,
      next_cursor: hasMore && page.length > 0 ? page[page.length - 1].enqueued_at : null,
    })
  } catch (err) {
    log.error('queue failed', err)
    return NextResponse.json({ error: 'Error al cargar la cola' }, { status: 500 })
  }
}
