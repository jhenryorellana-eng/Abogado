import { NextRequest, NextResponse } from 'next/server'
import { ensureLawyer } from '@/lib/validation/auth'
import { applyVerdict } from '@/lib/validation/verdict'
import type { ReviewFinding } from '@/types/db'

const SEVERITIES = ['critical', 'moderate', 'suggestion'] as const

function parseFindings(raw: unknown): ReviewFinding[] | null {
  if (!Array.isArray(raw)) return null
  const findings: ReviewFinding[] = []
  for (const f of raw) {
    if (
      f && typeof f === 'object' &&
      SEVERITIES.includes((f as ReviewFinding).severity) &&
      typeof (f as ReviewFinding).description === 'string'
    ) {
      const v = f as ReviewFinding
      findings.push({
        severity: v.severity,
        category: typeof v.category === 'string' ? v.category : 'custom',
        location: typeof v.location === 'string' ? v.location : '',
        description: v.description,
        recommendation: typeof v.recommendation === 'string' ? v.recommendation : '',
      })
    }
  }
  return findings.length ? findings : null
}

/**
 * POST /api/abogado/validations/:id/request-corrections
 * Body: { notes: string, findings?, review_seconds?, return_to?: 'team'|'client' }
 * El expediente NO se valida; el veredicto viaja al sistema externo por webhook.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { service, userId } = await ensureLawyer()
  if (!service || !userId) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  const { id } = await params

  let body: { notes?: unknown; findings?: unknown; review_seconds?: unknown; return_to?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Body inválido' }, { status: 400 })
  }

  const notes = typeof body.notes === 'string' ? body.notes.trim() : ''
  if (!notes) {
    return NextResponse.json(
      { error: 'Las notas son obligatorias al marcar correcciones' },
      { status: 400 },
    )
  }

  const returnTo = body.return_to === 'client' ? 'client' as const : 'team' as const
  const reviewSeconds =
    typeof body.review_seconds === 'number' && body.review_seconds >= 0
      ? Math.round(body.review_seconds)
      : null

  const outcome = await applyVerdict({
    service,
    lawyerId: userId,
    validationId: id,
    verdict: 'needs_corrections',
    notes,
    findings: parseFindings(body.findings),
    reviewSeconds,
    returnTo,
  })

  if (!outcome.ok) {
    return NextResponse.json({ error: outcome.error }, { status: outcome.status })
  }

  return NextResponse.json({
    ok: true,
    returned_to: returnTo,
    payout: outcome.payoutAmount !== null ? { amount: outcome.payoutAmount } : null,
  })
}
