import { createServiceClient } from '@/lib/supabase/service'
import { runLegalReview, LEGAL_REVIEWER_MODEL } from '@/lib/ai/anthropic-legal-review'
import { getPlaybookForService, getPlaybookName } from '@/lib/ai/legal-playbooks'
import { createLogger } from '@/lib/logger'
import { deriveSemaforo } from './semaforo'
import { getSettings } from './settings'
import type { LegalValidation, StoredReview } from '@/types/db'

const log = createLogger('prereview')

/**
 * Corre la pre-revisión IA sobre el paquete autocontenido de una validación
 * ya almacenada (documents jsonb) y actualiza review/semaforo/ai_score.
 *
 * Si la IA falla, la validación queda en la cola con semaforo=null y
 * prereview_status='failed' — el panel muestra "pre-revisión no disponible"
 * y NUNCA bloquea al abogado.
 */
export async function runPrereviewForValidation(validationId: string): Promise<void> {
  const service = createServiceClient()

  const { data } = await service
    .from('legal_validations')
    .select('*')
    .eq('id', validationId)
    .single()

  const validation = data as LegalValidation | null
  if (!validation) {
    log.warn('validation not found for prereview', { validationId })
    return
  }
  if (validation.review || validation.prereview_status === 'done') {
    return // ya tiene pre-revisión (la trajo el paquete o un retry previo)
  }
  if (!Array.isArray(validation.documents) || validation.documents.length === 0) {
    await service
      .from('legal_validations')
      .update({ prereview_status: 'failed', updated_at: new Date().toISOString() })
      .eq('id', validationId)
    return
  }

  await service
    .from('legal_validations')
    .update({ prereview_status: 'pending', updated_at: new Date().toISOString() })
    .eq('id', validationId)

  try {
    const settings = await getSettings(service)
    const summaryLines = [
      `Caso externo: ${validation.case_number || validation.external_case_id}`,
      `Servicio: ${validation.service_name || 'Desconocido'} (slug: ${validation.service_slug || 'n/a'})`,
      validation.client_label ? `Cliente: ${validation.client_label}` : null,
      `Origen: ${validation.source}`,
    ].filter(Boolean).join('\n')

    const review = await runLegalReview({
      playbook: getPlaybookForService(validation.service_slug),
      documents: validation.documents.map(d => ({ name: d.name, type: d.kind, content: d.content })),
      caseSummary: summaryLines,
    })

    const stored: StoredReview = {
      score: review.score,
      ready_to_file: review.ready_to_file,
      summary: review.summary,
      findings: review.findings,
      strengths: review.strengths,
      playbook_name: getPlaybookName(validation.service_slug),
      reviewer_model: LEGAL_REVIEWER_MODEL,
      reviewed_at: new Date().toISOString(),
    }

    await service
      .from('legal_validations')
      .update({
        review: stored,
        semaforo: deriveSemaforo(review, settings),
        ai_score: review.score,
        prereview_status: 'done',
        updated_at: new Date().toISOString(),
      })
      .eq('id', validationId)

    log.info('prereview done', { validationId, score: review.score })
  } catch (err) {
    log.error('prereview failed', {
      validationId,
      err: err instanceof Error ? err.message : String(err),
    })
    await service
      .from('legal_validations')
      .update({ prereview_status: 'failed', updated_at: new Date().toISOString() })
      .eq('id', validationId)
  }
}
