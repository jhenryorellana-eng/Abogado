import type { PrereviewStatus, Semaforo, ValidationStatus, ValidationVerdict } from '@/types/db'

/* ---------- Shapes de los endpoints /api/abogado/* ---------- */

export interface MeResponse {
  lawyer: { id: string; name: string }
  in_review: {
    validation_id: string
    case_number: string | null
    semaforo: Semaforo | null
    ai_score: number | null
    locked_at: string | null
    lock_expires_at: string | null
  } | null
  today: {
    reviewed: number
    validated: number
    corrections: number
    earned: number
    avg_seconds: number | null
  }
  batch: {
    earned_total: number
    pending_amount: number
    reviews_done: number
    batch_size: number
    tariff_per_review: number
  }
}

export interface QueueItem {
  validation_id: string
  case_number: string | null
  client_label: string | null
  service_slug: string | null
  semaforo: Semaforo | null
  ai_score: number | null
  prereview_status: PrereviewStatus
  summary: string | null
  findings_summary: { critical: number; moderate: number; suggestion: number }
  enqueued_at: string
  claimable: boolean
}

export interface QueueResponse {
  in_review: {
    validation_id: string
    case_number: string | null
    semaforo: Semaforo | null
    ai_score: number | null
    service_slug: string | null
    enqueued_at: string
    locked_at: string | null
    lock_expires_at: string | null
  } | null
  counts: { total: number; green: number; amber: number; red: number; sin_semaforo: number }
  items: QueueItem[]
  next_cursor: string | null
}

export interface ReviewFinding {
  severity: 'critical' | 'moderate' | 'suggestion'
  category: string
  location: string
  description: string
  recommendation: string
}

export interface ValidationContextResponse {
  validation: {
    id: string
    external_case_id: string
    status: ValidationStatus
    semaforo: Semaforo | null
    ai_score: number | null
    prereview_status: PrereviewStatus
    enqueued_at: string
    locked_at: string | null
    lock_expires_at: string | null
    verdict: ValidationVerdict | null
    verdict_notes: string | null
  }
  case: {
    case_number: string | null
    service_name: string | null
    service_slug: string | null
    client_label: string | null
  }
  review: {
    score: number
    ready_to_file: boolean
    summary: string
    findings: ReviewFinding[]
    strengths: string[]
    playbook_name: string | null
    reviewer_model: string | null
    reviewed_at: string
  } | null
  documents: Array<{
    id: string
    name: string
    kind: 'declaration' | 'official_form' | 'other'
    content: string
  }>
}

export interface ReviewHistoryItem {
  validation_id: string
  case_number: string | null
  service_slug: string | null
  semaforo: Semaforo | null
  verdict: ValidationVerdict
  verdict_at: string
  review_seconds: number | null
  payout_amount: number | null
  payout_status: 'pending' | 'paid' | null
}

/* ---------- Resultado del claim ---------- */

export type ClaimResult =
  | { status: 'claimed'; context: ValidationContextResponse }
  | { status: 'busy'; context: ValidationContextResponse }
  | { status: 'empty' }
  | { status: 'error'; message: string }

export async function claimNext(semaforo?: Semaforo | null): Promise<ClaimResult> {
  const res = await fetch('/api/abogado/queue/claim-next', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ semaforo: semaforo ?? null }),
  })
  if (res.status === 204) return { status: 'empty' }
  const data = await res.json().catch(() => null)
  if (res.status === 409 && data?.validation) return { status: 'busy', context: data }
  if (res.ok && data?.validation) return { status: 'claimed', context: data }
  return { status: 'error', message: data?.error || 'No se pudo tomar el siguiente expediente' }
}
