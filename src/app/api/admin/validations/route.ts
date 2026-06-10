import { NextRequest, NextResponse } from 'next/server'
import { ensureAdmin } from '@/lib/validation/auth'
import { createLogger } from '@/lib/logger'

const log = createLogger('admin-validations')

/**
 * GET /api/admin/validations?status=&semaforo=&limit=
 * Cola global (supervisión de Henry): estado en vivo, quién tiene cada
 * expediente, semáforo y antigüedad.
 */
export async function GET(request: NextRequest) {
  const { service } = await ensureAdmin()
  if (!service) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  const params = request.nextUrl.searchParams
  const status = params.get('status')
  const semaforo = params.get('semaforo')
  const limit = Math.min(Math.max(parseInt(params.get('limit') || '', 10) || 100, 1), 300)

  try {
    let query = service
      .from('legal_validations')
      .select(`
        id, external_case_id, source, case_number, client_label, service_slug, service_name,
        semaforo, ai_score, prereview_status, status, enqueued_at, locked_at, lock_expires_at,
        verdict, verdict_notes, verdict_at, review_seconds, webhook_delivered_at,
        locked:profiles!legal_validations_locked_by_fkey(first_name, last_name),
        reviewer:profiles!legal_validations_reviewed_by_fkey(first_name, last_name)
      `)
      .order('enqueued_at', { ascending: true })
      .limit(limit)

    if (status) query = query.eq('status', status)
    if (semaforo) query = query.eq('semaforo', semaforo)

    const { data: rows, error } = await query
    if (error) {
      log.error('list failed', error)
      return NextResponse.json({ error: 'Error al cargar las validaciones' }, { status: 500 })
    }

    const { data: countRows } = await service.from('legal_validations').select('status')
    const counts = { queued: 0, in_review: 0, validated: 0, needs_corrections: 0, cancelled: 0, total: 0 }
    for (const r of countRows || []) {
      counts.total += 1
      if (r.status in counts) counts[r.status as keyof typeof counts] += 1
    }

    const name = (p: { first_name?: string | null; last_name?: string | null } | null | undefined) =>
      p ? [p.first_name, p.last_name].filter(Boolean).join(' ') || null : null

    const items = (rows || []).map(r => {
      const locked = Array.isArray(r.locked) ? r.locked[0] : r.locked
      const reviewer = Array.isArray(r.reviewer) ? r.reviewer[0] : r.reviewer
      return {
        validation_id: r.id,
        external_case_id: r.external_case_id,
        source: r.source,
        case_number: r.case_number,
        client_name: r.client_label,
        service_slug: r.service_slug,
        service_name: r.service_name,
        semaforo: r.semaforo,
        ai_score: r.ai_score,
        prereview_status: r.prereview_status,
        status: r.status,
        enqueued_at: r.enqueued_at,
        locked_by_name: name(locked),
        lock_expires_at: r.lock_expires_at,
        verdict: r.verdict,
        verdict_notes: r.verdict_notes,
        verdict_at: r.verdict_at,
        reviewed_by_name: name(reviewer),
        review_seconds: r.review_seconds,
        webhook_delivered_at: r.webhook_delivered_at,
      }
    })

    return NextResponse.json({ counts, items })
  } catch (err) {
    log.error('list failed', err)
    return NextResponse.json({ error: 'Error al cargar las validaciones' }, { status: 500 })
  }
}
