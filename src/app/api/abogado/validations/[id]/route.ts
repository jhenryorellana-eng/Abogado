import { NextRequest, NextResponse } from 'next/server'
import { ensureLawyer } from '@/lib/validation/auth'
import { toValidationContext } from '@/lib/validation/serialize'
import { createLogger } from '@/lib/logger'
import type { LegalValidation } from '@/types/db'

const log = createLogger('abogado-validation-detail')

/** GET /api/abogado/validations/:id — re-hidrata el espacio de revisión (solo dueño del lock). */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { service, userId } = await ensureLawyer()
  if (!service || !userId) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  const { id } = await params

  try {
    const { data: validation, error } = await service
      .from('legal_validations')
      .select('*')
      .eq('id', id)
      .maybeSingle()

    if (error) {
      log.error('fetch validation failed', error)
      return NextResponse.json({ error: 'Error al cargar la validación' }, { status: 500 })
    }
    if (!validation) {
      return NextResponse.json({ error: 'Validación no encontrada' }, { status: 404 })
    }
    if (validation.locked_by !== userId) {
      return NextResponse.json(
        { error: 'Este expediente está siendo revisado por otro abogado' },
        { status: 409 },
      )
    }

    return NextResponse.json(toValidationContext(validation as LegalValidation))
  } catch (err) {
    log.error('validation detail failed', err)
    return NextResponse.json({ error: 'Error al cargar la validación' }, { status: 500 })
  }
}
