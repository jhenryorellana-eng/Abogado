// Tipos de la BD del SaaS Abogados (proyecto Supabase "Abogados").
// Mantenidos a mano — reflejar aquí cada migración.

export type Role = 'abogado' | 'admin'
export type Semaforo = 'green' | 'amber' | 'red'
export type ValidationStatus =
  | 'queued' | 'in_review' | 'validated' | 'needs_corrections' | 'cancelled'
export type ValidationVerdict = 'validated' | 'needs_corrections'
export type PrereviewStatus = 'none' | 'pending' | 'done' | 'failed'

export interface Profile {
  id: string
  role: Role
  first_name: string | null
  last_name: string | null
  email: string | null
  created_at: string
  updated_at: string
}

export interface LawyerProfile {
  id: string
  bar_number: string | null
  bar_state: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface ValidationDocument {
  name: string
  kind: 'declaration' | 'official_form' | 'other'
  /** Texto íntegro del documento (las declaraciones se validan como texto). */
  content: string
}

export interface ReviewFinding {
  severity: 'critical' | 'moderate' | 'suggestion'
  category: string
  location: string
  description: string
  recommendation: string
}

export interface StoredReview {
  score: number
  ready_to_file: boolean
  summary: string
  findings: ReviewFinding[]
  strengths: string[]
  playbook_name: string | null
  reviewer_model: string | null
  reviewed_at: string
}

/**
 * Validación AUTOCONTENIDA: todo lo necesario para revisar viaja en el paquete
 * de integración y vive aquí. Sin FKs a sistemas externos.
 */
export interface LegalValidation {
  id: string
  external_case_id: string
  source: string
  case_number: string | null
  service_slug: string | null
  service_name: string | null
  client_label: string | null
  documents: ValidationDocument[]
  review: StoredReview | null
  prereview_status: PrereviewStatus
  semaforo: Semaforo | null
  ai_score: number | null
  status: ValidationStatus
  enqueued_at: string
  locked_by: string | null
  locked_at: string | null
  lock_expires_at: string | null
  reviewed_by: string | null
  verdict: ValidationVerdict | null
  verdict_notes: string | null
  verdict_findings: ReviewFinding[] | null
  verdict_at: string | null
  review_seconds: number | null
  callback_url: string | null
  return_to: string | null
  webhook_delivered_at: string | null
  webhook_attempts: number
  created_at: string
  updated_at: string
}

export interface ReviewerPayout {
  id: string
  validation_id: string
  reviewer_id: string
  amount: number
  verdict: ValidationVerdict
  status: 'pending' | 'paid'
  paid_at: string | null
  paid_method: string | null
  paid_by: string | null
  created_at: string
}

export interface ValidationSettings {
  id: true
  tariff_per_review: number
  pay_corrections: boolean
  batch_size: number
  auto_trigger_ai: boolean
  green_min_score: number
  amber_min_score: number
  lock_ttl_minutes: number
  premium_price: number
  normal_price: number
  updated_at: string
  updated_by: string | null
}
