import { createHmac } from 'crypto'
import { createServiceClient } from '@/lib/supabase/service'
import { createLogger } from '@/lib/logger'
import type { LegalValidation } from '@/types/db'

const log = createLogger('webhook-out')

// Reintentos con backoff ante fallos transitorios (DOC-70 §10.2).
const MAX_ATTEMPTS = 3
const BACKOFF_MS = [0, 1000, 3000] as const

/**
 * Entrega un webhook FIRMADO al callback_url externo (HMAC-SHA256, header
 * x-abogados-signature) con reintentos.
 *
 * Firma OBLIGATORIA (DOC-70 §10.5): si INTEGRATION_WEBHOOK_SECRET no está
 * configurado NO se envía un webhook sin firmar (el sistema externo rechaza todo
 * webhook sin firma) — se loggea un error de config y se deja para que el
 * polling externo (GET /api/integration/validations/:id) lo reconcilie.
 */
async function deliverSignedWebhook(
  callbackUrl: string,
  payload: string,
  validationId: string,
): Promise<boolean> {
  const secret = process.env.INTEGRATION_WEBHOOK_SECRET || ''
  if (!secret) {
    log.error(
      'INTEGRATION_WEBHOOK_SECRET no configurado — NO se envía un webhook sin firmar; el sistema externo lo recuperará por polling',
      { validationId },
    )
    return false
  }

  const signature = createHmac('sha256', secret).update(payload).digest('hex')

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    if (BACKOFF_MS[attempt]) await new Promise((r) => setTimeout(r, BACKOFF_MS[attempt]))
    try {
      const res = await fetch(callbackUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-abogados-signature': signature },
        body: payload,
        signal: AbortSignal.timeout(15000),
      })
      if (res.ok) return true
      log.warn('webhook non-ok response', { validationId, status: res.status, attempt: attempt + 1 })
    } catch (err) {
      log.error('webhook delivery attempt failed', {
        validationId,
        attempt: attempt + 1,
        err: err instanceof Error ? err.message : String(err),
      })
    }
  }
  return false
}

/**
 * Entrega el veredicto al sistema externo (callback_url del paquete), firmado y
 * con reintentos. Si tras los reintentos no se entrega, el veredicto queda en
 * esta BD y se recupera por GET /api/integration/validations/:external_case_id.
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

  const delivered = await deliverSignedWebhook(validation.callback_url, payload, validation.id)

  const service = createServiceClient()
  await service
    .from('legal_validations')
    .update({
      webhook_attempts: validation.webhook_attempts + 1,
      ...(delivered ? { webhook_delivered_at: new Date().toISOString() } : {}),
      updated_at: new Date().toISOString(),
    })
    .eq('id', validation.id)

  return delivered
}
