import { NextRequest, NextResponse } from 'next/server'
import { after } from 'next/server'
import { z } from 'zod'
import { ensureIntegrationKey } from '@/lib/validation/auth'
import { createServiceClient } from '@/lib/supabase/service'
import { getSettings } from '@/lib/validation/settings'
import { deriveSemaforo } from '@/lib/validation/semaforo'
import { runPrereviewForValidation } from '@/lib/validation/prereview'
import { createLogger } from '@/lib/logger'

const log = createLogger('integration-validations')

// La pre-revisión IA puede correr tras responder (after()) — necesita margen.
export const maxDuration = 300

const FindingSchema = z.object({
  severity: z.enum(['critical', 'moderate', 'suggestion']),
  category: z.string(),
  location: z.string(),
  description: z.string(),
  recommendation: z.string(),
})

const PayloadSchema = z.object({
  external_case_id: z.string().min(1),
  source: z.string().min(1).default('henryflow'),
  case_number: z.string().nullish(),
  service_slug: z.string().nullish(),
  service_name: z.string().nullish(),
  client_label: z.string().nullish(),
  documents: z.array(z.object({
    name: z.string().min(1),
    kind: z.enum(['declaration', 'official_form', 'other']).default('declaration'),
    content: z.string().min(1),
  })).min(1, 'Se requiere al menos un documento a validar'),
  // Pre-revisión opcional: si el sistema externo ya la corrió, viaja en el paquete
  review: z.object({
    score: z.number().int().min(0).max(100),
    ready_to_file: z.boolean(),
    summary: z.string(),
    findings: z.array(FindingSchema),
    strengths: z.array(z.string()),
    playbook_name: z.string().nullish(),
    reviewer_model: z.string().nullish(),
  }).nullish(),
  callback_url: z.string().url().nullish(),
})

/**
 * POST /api/integration/validations  · header x-api-key
 *
 * Recibe el paquete AUTOCONTENIDO de un caso para validación de abogado.
 * Idempotente por (source, external_case_id): si ya hay una validación activa
 * devuelve esa. Si el paquete no trae pre-revisión y auto_trigger_ai está
 * activo, la corre tras responder (after()).
 */
export async function POST(request: NextRequest) {
  if (!ensureIntegrationKey(request)) {
    return NextResponse.json({ error: 'API key inválida' }, { status: 401 })
  }

  let raw: unknown
  try {
    raw = await request.json()
  } catch {
    return NextResponse.json({ error: 'Body JSON inválido' }, { status: 400 })
  }

  const parsed = PayloadSchema.safeParse(raw)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Payload inválido', details: parsed.error.flatten().fieldErrors },
      { status: 400 },
    )
  }
  const p = parsed.data

  const service = createServiceClient()

  // Idempotencia: ¿ya hay una validación activa para este caso externo?
  const { data: existing } = await service
    .from('legal_validations')
    .select('id, status, semaforo, prereview_status')
    .eq('source', p.source)
    .eq('external_case_id', p.external_case_id)
    .in('status', ['queued', 'in_review'])
    .maybeSingle()

  if (existing) {
    return NextResponse.json(
      { validation_id: existing.id, status: existing.status, semaforo: existing.semaforo, deduplicated: true },
      { status: 200 },
    )
  }

  const settings = await getSettings(service)

  let semaforo: string | null = null
  let aiScore: number | null = null
  let storedReview = null
  let prereviewStatus: 'none' | 'pending' | 'done' = 'none'

  if (p.review) {
    semaforo = deriveSemaforo(p.review, settings)
    aiScore = p.review.score
    storedReview = {
      ...p.review,
      playbook_name: p.review.playbook_name ?? null,
      reviewer_model: p.review.reviewer_model ?? null,
      reviewed_at: new Date().toISOString(),
    }
    prereviewStatus = 'done'
  } else if (settings.auto_trigger_ai) {
    prereviewStatus = 'pending'
  }

  const { data: created, error: insertErr } = await service
    .from('legal_validations')
    .insert({
      external_case_id: p.external_case_id,
      source: p.source,
      case_number: p.case_number ?? null,
      service_slug: p.service_slug ?? null,
      service_name: p.service_name ?? null,
      client_label: p.client_label ?? null,
      documents: p.documents,
      review: storedReview,
      prereview_status: prereviewStatus,
      semaforo,
      ai_score: aiScore,
      status: 'queued',
      callback_url: p.callback_url ?? null,
    })
    .select('id')
    .single()

  if (insertErr) {
    if (insertErr.code === '23505') {
      // Carrera con otro POST simultáneo del mismo caso. Devolvemos el id de la
      // validación activa para que el emisor reconcilie sin un GET extra (DOC-70 §10.7).
      const { data: active } = await service
        .from('legal_validations')
        .select('id, status, semaforo')
        .eq('source', p.source)
        .eq('external_case_id', p.external_case_id)
        .in('status', ['queued', 'in_review'])
        .maybeSingle()
      return NextResponse.json(
        {
          error: 'Ya existe una validación activa para este caso',
          validation_id: active?.id ?? null,
          status: active?.status ?? null,
          semaforo: active?.semaforo ?? null,
        },
        { status: 409 },
      )
    }
    log.error('insert failed', insertErr)
    return NextResponse.json({ error: 'No se pudo encolar la validación' }, { status: 500 })
  }

  // Pre-revisión IA propia, tras responder (no bloquea al sistema externo)
  if (prereviewStatus === 'pending') {
    after(async () => {
      await runPrereviewForValidation(created.id)
    })
  }

  log.info('validation received', {
    validationId: created.id,
    source: p.source,
    externalCaseId: p.external_case_id,
    docs: p.documents.length,
    withReview: !!p.review,
  })

  return NextResponse.json(
    { validation_id: created.id, status: 'queued', semaforo, prereview: prereviewStatus },
    { status: 202 },
  )
}
