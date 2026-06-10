import type { LegalValidation } from '@/types/db'

/**
 * Contexto del espacio de revisión (split-screen). Mismo shape que consumía
 * la UI original — todo sale del paquete autocontenido de la fila.
 */
export function toValidationContext(v: LegalValidation) {
  return {
    validation: {
      id: v.id,
      external_case_id: v.external_case_id,
      status: v.status,
      semaforo: v.semaforo,
      ai_score: v.ai_score,
      prereview_status: v.prereview_status,
      enqueued_at: v.enqueued_at,
      locked_at: v.locked_at,
      lock_expires_at: v.lock_expires_at,
      verdict: v.verdict,
      verdict_notes: v.verdict_notes,
    },
    case: {
      case_number: v.case_number,
      service_name: v.service_name,
      service_slug: v.service_slug,
      client_label: v.client_label,
    },
    review: v.review,
    documents: (v.documents || []).map((d, i) => ({
      id: `doc-${i}`,
      name: d.name,
      kind: d.kind,
      content: d.content,
    })),
  }
}

export function findingsSummary(v: Pick<LegalValidation, 'review'>) {
  const findings = v.review?.findings ?? []
  return {
    critical: findings.filter(f => f.severity === 'critical').length,
    moderate: findings.filter(f => f.severity === 'moderate').length,
    suggestion: findings.filter(f => f.severity === 'suggestion').length,
  }
}
