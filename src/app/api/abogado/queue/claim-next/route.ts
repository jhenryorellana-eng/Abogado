import { NextRequest, NextResponse } from 'next/server'
import { ensureLawyer } from '@/lib/validation/auth'
import { toValidationContext } from '@/lib/validation/serialize'
import { createLogger } from '@/lib/logger'
import type { LegalValidation } from '@/types/db'

const log = createLogger('abogado-claim-next')

/**
 * POST /api/abogado/queue/claim-next  · body { semaforo? }
 * Claim atómico FIFO via RPC (FOR UPDATE SKIP LOCKED).
 * 200 contexto · 204 cola vacía · 409 ya tiene uno en curso (devuelve ese).
 */
export async function POST(request: NextRequest) {
  const { service, userId } = await ensureLawyer()
  if (!service || !userId) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  let semaforo: string | null = null
  try {
    const body = await request.json()
    if (body?.semaforo === 'green' || body?.semaforo === 'amber' || body?.semaforo === 'red') {
      semaforo = body.semaforo
    }
  } catch {
    // body vacío = sin filtro
  }

  try {
    const { data: current } = await service
      .from('legal_validations')
      .select('*')
      .eq('locked_by', userId)
      .eq('status', 'in_review')
      .maybeSingle()

    if (current) {
      const context = toValidationContext(current as LegalValidation)
      return NextResponse.json(
        { error: 'Ya tienes un expediente en curso — termínalo antes de tomar otro', ...context },
        { status: 409 },
      )
    }

    const { data: claimed, error: rpcErr } = await service.rpc('claim_next_validation', {
      p_lawyer: userId,
      p_semaforo: semaforo,
    })

    if (rpcErr) {
      log.error('claim rpc failed', rpcErr)
      return NextResponse.json({ error: 'No se pudo tomar el siguiente expediente' }, { status: 500 })
    }

    const row = (Array.isArray(claimed) ? claimed[0] : claimed) as LegalValidation | null
    if (!row || !row.id) {
      return new NextResponse(null, { status: 204 })
    }

    log.info('validation claimed', { validationId: row.id, lawyerId: userId })
    return NextResponse.json(toValidationContext(row))
  } catch (err) {
    log.error('claim-next failed', err)
    return NextResponse.json({ error: 'No se pudo tomar el siguiente expediente' }, { status: 500 })
  }
}
