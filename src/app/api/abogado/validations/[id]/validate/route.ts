import { NextRequest, NextResponse } from 'next/server'
import { ensureLawyer } from '@/lib/validation/auth'
import { applyVerdict } from '@/lib/validation/verdict'

/**
 * POST /api/abogado/validations/:id/validate · body { notes?, review_seconds? }
 * Veredicto: CUMPLE estándares (validación de cumplimiento, no representación).
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { service, userId } = await ensureLawyer()
  if (!service || !userId) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  const { id } = await params

  let notes: string | null = null
  let reviewSeconds: number | null = null
  try {
    const body = await request.json()
    if (typeof body?.notes === 'string' && body.notes.trim()) notes = body.notes.trim()
    if (typeof body?.review_seconds === 'number' && body.review_seconds >= 0) {
      reviewSeconds = Math.round(body.review_seconds)
    }
  } catch {
    // body vacío permitido
  }

  const outcome = await applyVerdict({
    service,
    lawyerId: userId,
    validationId: id,
    verdict: 'validated',
    notes,
    reviewSeconds,
  })

  if (!outcome.ok) {
    return NextResponse.json({ error: outcome.error }, { status: outcome.status })
  }

  const { count } = await service
    .from('legal_validations')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'queued')
    .is('locked_by', null)

  return NextResponse.json({
    ok: true,
    payout: outcome.payoutAmount !== null ? { amount: outcome.payoutAmount } : null,
    next_available: (count ?? 0) > 0,
  })
}
