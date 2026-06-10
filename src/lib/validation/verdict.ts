import { createServiceClient } from '@/lib/supabase/service'
import { createLogger } from '@/lib/logger'
import { getSettings } from './settings'
import { deliverVerdictWebhook } from './webhook'
import type { LegalValidation, ReviewFinding, ValidationVerdict } from '@/types/db'

const log = createLogger('verdict')

type Service = ReturnType<typeof createServiceClient>

export type VerdictOutcome =
  | { ok: true; payoutAmount: number | null }
  | { ok: false; status: number; error: string }

/**
 * Aplica el veredicto humano: transición atómica (guard sobre locked_by +
 * status), payout idempotente y entrega del resultado al sistema externo
 * vía webhook firmado. Encuadre legal: validación de cumplimiento documental,
 * no representación.
 */
export async function applyVerdict(args: {
  service: Service
  lawyerId: string
  validationId: string
  verdict: ValidationVerdict
  notes?: string | null
  findings?: ReviewFinding[] | null
  reviewSeconds?: number | null
  returnTo?: 'team' | 'client'
}): Promise<VerdictOutcome> {
  const { service, lawyerId, validationId, verdict } = args

  const { data: updated, error: updErr } = await service
    .from('legal_validations')
    .update({
      status: verdict,
      verdict,
      reviewed_by: lawyerId,
      verdict_notes: args.notes ?? null,
      verdict_findings: args.findings ?? null,
      verdict_at: new Date().toISOString(),
      review_seconds: args.reviewSeconds ?? null,
      return_to: args.returnTo ?? null,
      locked_by: null,
      locked_at: null,
      lock_expires_at: null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', validationId)
    .eq('locked_by', lawyerId)
    .eq('status', 'in_review')
    .select('*')
    .maybeSingle()

  if (updErr) {
    log.error('verdict update failed', updErr)
    return { ok: false, status: 500, error: 'No se pudo registrar el veredicto' }
  }
  if (!updated) {
    return {
      ok: false,
      status: 409,
      error: 'El expediente ya no está en tu revisión (veredicto previo o lock vencido)',
    }
  }

  // Payout idempotente (unique one_per_validation)
  const settings = await getSettings(service)
  const paysOut = verdict === 'validated' || settings.pay_corrections
  let payoutAmount: number | null = null

  if (paysOut) {
    const amount = Number(settings.tariff_per_review)
    const { error: payErr } = await service.from('reviewer_payouts').insert({
      validation_id: validationId,
      reviewer_id: lawyerId,
      amount,
      verdict,
      status: 'pending',
    })
    if (payErr && payErr.code !== '23505') {
      log.error('payout insert failed', payErr)
    } else {
      payoutAmount = amount
    }
  }

  // Entrega del veredicto al sistema externo (best-effort, no bloquea)
  try {
    await deliverVerdictWebhook(updated as LegalValidation)
  } catch (err) {
    log.error('webhook dispatch threw', err)
  }

  log.info('verdict recorded', { validationId, verdict, lawyerId, payoutAmount })
  return { ok: true, payoutAmount }
}

/** Suelta el lock sin decidir — conserva enqueued_at (no pierde su lugar FIFO). */
export async function releaseValidation(args: {
  service: Service
  lawyerId: string
  validationId: string
}): Promise<VerdictOutcome> {
  const { service, lawyerId, validationId } = args

  const { data: released, error } = await service
    .from('legal_validations')
    .update({
      status: 'queued',
      locked_by: null,
      locked_at: null,
      lock_expires_at: null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', validationId)
    .eq('locked_by', lawyerId)
    .eq('status', 'in_review')
    .select('id')
    .maybeSingle()

  if (error) {
    log.error('release failed', error)
    return { ok: false, status: 500, error: 'No se pudo liberar el expediente' }
  }
  if (!released) {
    return { ok: false, status: 409, error: 'El expediente no está en tu revisión' }
  }
  return { ok: true, payoutAmount: null }
}
