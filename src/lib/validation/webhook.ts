import { createHmac } from 'crypto'
import { createServiceClient } from '@/lib/supabase/service'
import { createLogger } from '@/lib/logger'
import type { LegalValidation } from '@/types/db'

const log = createLogger('webhook-out')

/**
 * Entrega el veredicto al sistema externo (callback_url del paquete) con
 * firma HMAC-SHA256 en el header x-abogados-signature. Best-effort: si el
 * sistema externo no responde, el veredicto queda en esta BD y se puede
 * consultar por GET /api/integration/validations/:external_case_id.
 */
export async function deliverVerdictWebhook(validation: LegalValidation): Promise<boolean> {
  if (!validation.callback_url) return false

  const payload = JSON.stringify({
    event: 'validation.verdict',
    validation_id: validation.id,
    external_case_id: validation.external_case_id,
    source: validation.source,
    case_number: validation.case_number,
    verdict: validation.verdict,
    verdict_notes: validation.verdict_notes,
    verdict_findings: validation.verdict_findings,
    verdict_at: validation.verdict_at,
    review_seconds: validation.review_seconds,
    return_to: validation.return_to,
    semaforo: validation.semaforo,
    ai_score: validation.ai_score,
  })

  const secret = process.env.INTEGRATION_WEBHOOK_SECRET || ''
  const signature = secret ? createHmac('sha256', secret).update(payload).digest('hex') : ''

  const service = createServiceClient()
  try {
    const res = await fetch(validation.callback_url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(signature ? { 'x-abogados-signature': signature } : {}),
      },
      body: payload,
      signal: AbortSignal.timeout(15000),
    })

    await service
      .from('legal_validations')
      .update({
        webhook_attempts: validation.webhook_attempts + 1,
        ...(res.ok ? { webhook_delivered_at: new Date().toISOString() } : {}),
        updated_at: new Date().toISOString(),
      })
      .eq('id', validation.id)

    if (!res.ok) {
      log.warn('webhook non-ok response', { validationId: validation.id, status: res.status })
    }
    return res.ok
  } catch (err) {
    log.error('webhook delivery failed', {
      validationId: validation.id,
      err: err instanceof Error ? err.message : String(err),
    })
    await service
      .from('legal_validations')
      .update({ webhook_attempts: validation.webhook_attempts + 1, updated_at: new Date().toISOString() })
      .eq('id', validation.id)
    return false
  }
}
