import { NextRequest, NextResponse } from 'next/server'
import { ensureLawyer } from '@/lib/validation/auth'
import { releaseValidation } from '@/lib/validation/verdict'

/** POST /api/abogado/validations/:id/release — suelta el lock sin decidir. */
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { service, userId } = await ensureLawyer()
  if (!service || !userId) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  const { id } = await params
  const outcome = await releaseValidation({ service, lawyerId: userId, validationId: id })

  if (!outcome.ok) {
    return NextResponse.json({ error: outcome.error }, { status: outcome.status })
  }
  return NextResponse.json({ ok: true })
}
