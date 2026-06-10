import { NextRequest, NextResponse } from 'next/server'
import { ensureIntegrationKey } from '@/lib/validation/auth'
import { createServiceClient } from '@/lib/supabase/service'

/**
 * GET /api/integration/validations/:externalCaseId?source=henryflow
 * Estado/veredicto de la validación más reciente de un caso externo
 * (alternativa de polling al webhook).
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ externalCaseId: string }> },
) {
  if (!ensureIntegrationKey(request)) {
    return NextResponse.json({ error: 'API key inválida' }, { status: 401 })
  }

  const { externalCaseId } = await params
  const source = request.nextUrl.searchParams.get('source') || 'henryflow'

  const service = createServiceClient()
  const { data: validation } = await service
    .from('legal_validations')
    .select(`
      id, external_case_id, source, case_number, status, semaforo, ai_score,
      prereview_status, enqueued_at, verdict, verdict_notes, verdict_findings,
      verdict_at, review_seconds, return_to, webhook_delivered_at
    `)
    .eq('source', source)
    .eq('external_case_id', externalCaseId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (!validation) {
    return NextResponse.json({ error: 'Validación no encontrada' }, { status: 404 })
  }
  return NextResponse.json({ validation })
}
