# FLUJO.md — Cómo funciona el SaaS de Revisión Legal (UsaLatinoPrime · Abogados)

> Documento generado tras el QA end-to-end del 10-jun-2026 (local + producción).
> Producción: `https://abogado-eta.vercel.app` → dominio oficial pendiente: `abogados.usalatinoprime.com`.

---

## 1. La idea en una frase

Los sistemas de UsaLatinoPrime (henryflow, Gyi Legal, etc.) **envían expedientes migratorios ya preparados** a este SaaS; una **IA los pre-revisa y les pone semáforo** 🟢🟠🔴; un **abogado revisor humano** los valida o devuelve con correcciones; el **veredicto regresa automáticamente** al sistema de origen vía webhook; y el abogado **cobra $90 fijos por revisión** que Henry liquida desde el panel admin.

**Importante (encuadre legal):** el abogado hace *validación de cumplimiento documental* — NO asume representación legal, NO firma la solicitud y NO establece relación abogado-cliente. La UI se lo recuerda en cada pantalla y se lo hace confirmar en cada veredicto.

---

## 2. Arquitectura

```
   CLIENTE FINAL (inmigrante)
        │  contrata el servicio (visa juvenil, asilo, renuncia…)
        ▼
   SISTEMA EXTERNO (henryflow / app USALATINO / Gyi Legal)
        │  prepara los documentos y arma un PAQUETE AUTOCONTENIDO
        │
        │  POST /api/integration/validations   (header x-api-key)
        ▼
┌───────────────────────────── SaaS ABOGADOS ─────────────────────────────┐
│  1. Valida la API key (comparación tiempo-constante) y el payload (zod) │
│  2. Idempotencia: si el caso ya está activo, devuelve el existente      │
│  3. ¿Trae pre-revisión del sistema externo?                             │
│       SÍ → la usa y deriva el semáforo                                  │
│       NO → corre SU PROPIA pre-revisión IA (Claude + playbook legal     │
│            según service_slug) DESPUÉS de responder (after())           │
│  4. Encola el caso (FIFO) — BD propia Supabase "Abogados"               │
│                                                                          │
│  ABOGADO (rol `abogado`)            ADMIN/Henry (rol `admin`)            │
│  · Mi día / Cola / Revisión         · Cola global                        │
│  · Claim atómico (lock 30 min)      · Revisores + invitar                │
│  · Veredicto: validar/correcciones  · Pagos (marcar pagado)              │
│  · Ganancias / Métricas             · Ajustes (tarifa, umbrales, lote)   │
│                                                                          │
│  5. Al emitir veredicto: crea payout $90 + dispara WEBHOOK              │
│  6. Cron Vercel cada 10 min: libera locks vencidos (anti-zombi)         │
└──────────────────────────────────────────────────────────────────────────┘
        │
        │  POST callback_url  (firma HMAC-SHA256 en x-abogados-signature)
        ▼
   SISTEMA EXTERNO recibe el veredicto y se lo muestra al equipo/cliente
   (alternativa: polling GET /api/integration/validations/:external_case_id)
```

**Independencia:** este SaaS NO consulta la BD de ningún otro sistema. Todo lo que
necesita viaja en el paquete. La BD del SaaS es el proyecto Supabase **"Abogados"**
(`skmxmzwmrtjvslfccgan`, us-east-1). El proyecto "AppUsalatino" de Supabase es de otra
app y no participa en este flujo.

---

## 3. Cómo se conecta el cliente (sistema externo → SaaS)

El "cliente" del SaaS es el **sistema externo** (henryflow/USALATINO). El cliente final
(la persona migrante) nunca toca este panel — su experiencia vive en el sistema de origen.

### 3.1 Enviar un expediente

```bash
curl -X POST https://abogado-eta.vercel.app/api/integration/validations \
  -H "x-api-key: $INTEGRATION_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "external_case_id": "uuid-del-caso-en-tu-sistema",
    "source": "henryflow",
    "case_number": "ULP-2026-0042",
    "service_slug": "visa-juvenil",
    "service_name": "Visa Juvenil (SIJS)",
    "client_label": "J. Vásquez",
    "documents": [
      { "name": "Declaración del tutor (EN)", "kind": "declaration", "content": "..." }
    ],
    "review": null,
    "callback_url": "https://tu-sistema.com/api/webhooks/abogados"
  }'
```

Respuestas (verificadas en QA):
- `202` → `{ "validation_id", "status": "queued", "semaforo", "prereview": "pending|done" }`
- `200` con `"deduplicated": true` → ya había una validación activa para ese caso (re-POST seguro)
- `401` → API key inválida · `400` → payload inválido (detalle de campos en `details`)

Notas:
- `service_slug` decide el **playbook legal** de la IA: `visa-juvenil`, `asilo-politico`, `renuncia`.
- Si `review` viene `null` y el ajuste `auto_trigger_ai` está activo, el SaaS corre su
  pre-revisión con Claude (en QA tardó ~1-2 min) y deriva el semáforo con los umbrales
  configurables (verde ≥85, ámbar ≥70 por defecto).
- `callback_url` es opcional. Sin él, el sistema externo consulta por polling.

### 3.2 Recibir el veredicto (webhook)

Cuando el abogado emite veredicto, el SaaS hace `POST callback_url` firmado:

- Header `x-abogados-signature` = HMAC-SHA256(body, `INTEGRATION_WEBHOOK_SECRET`)
- El receptor DEBE recalcular la firma sobre el body crudo y compararla.

Payload real capturado en QA:

```json
{
  "event": "validation.verdict",
  "validation_id": "…",
  "external_case_id": "test-case-flow-102",
  "source": "henryflow",
  "case_number": "ULP-QA-0102",
  "verdict": "needs_corrections",
  "verdict_notes": "Reemplazar el marcador [ENTRY_DATE_PLACEHOLDER]…",
  "verdict_findings": [ { "severity": "critical", "category": "placeholder_unresolved", "location": "parrafo 1", "description": "…", "recommendation": "…" } ],
  "verdict_at": "2026-06-10T21:56:21.849+00:00",
  "review_seconds": 53,
  "return_to": "team",
  "semaforo": "red",
  "ai_score": 55
}
```

- `verdict`: `"validated"` (listo para el cliente) o `"needs_corrections"`.
- `return_to`: `"team"` (lo corrige el equipo ULP) o `"client"` (lo corrige el cliente).
- Entrega *best-effort*: si el webhook falla, el veredicto queda en la BD y se consulta por polling.

### 3.3 Polling (alternativa o respaldo)

```bash
curl "https://abogado-eta.vercel.app/api/integration/validations/uuid-del-caso?source=henryflow" \
  -H "x-api-key: $INTEGRATION_API_KEY"
```

Devuelve el estado completo: `status`, `semaforo`, `ai_score`, `verdict*`, `webhook_delivered_at`…

---

## 4. El flujo del ABOGADO, paso a paso

1. **Login** en `/` con su correo y contraseña (cuenta creada por invitación del admin).
   El proxy lo redirige automáticamente a `/abogado` (si intenta `/admin`, lo regresa).
2. **Mi día** (`/abogado`): cuántos expedientes hay en cola, distribución por semáforo,
   revisados hoy, ganado en el lote, tiempo promedio. Consejo del panel: empezar por los
   verdes, dejar los rojos para momentos de foco.
3. **Tomar caso**: botón **"Revisar siguiente"** (o desde la Cola, con filtro por semáforo).
   - El claim es **atómico y FIFO** (RPC con `FOR UPDATE SKIP LOCKED`): dos abogados no
     pueden tomar el mismo caso.
   - El caso queda **bloqueado 30 min** a su nombre (`lock_ttl_minutes`, configurable).
   - **Solo un caso en curso a la vez**: si intenta tomar otro, recibe el suyo de vuelta (409).
4. **Revisar** (`/abogado/revision/[id]`, split-screen):
   - Izquierda: el/los documentos íntegros, con números de línea y zoom.
   - Derecha: la pre-revisión IA — score, semáforo, resumen, hallazgos críticos/moderados/
     sugerencias con ubicación y recomendación, fortalezas.
   - Checklist guía: datos coinciden · sin placeholders · fechas consistentes.
5. **Veredicto** (dos caminos):
   - ✅ **Validar (cumple estándares)** — atajo `V`: confirma el encuadre legal
     (checkbox obligatorio), nota interna opcional → "Validar y liberar al cliente".
   - ✏️ **Marcar correcciones** — atajo `C`: selecciona los puntos a corregir (los
     críticos de la IA vienen pre-marcados), plantillas rápidas, **resumen obligatorio**
     en lenguaje claro, y a quién regresa (equipo ULP o cliente).
6. **Cobro**: ambos veredictos acreditan **$90** (tarifa y `pay_corrections` configurables).
   El webhook con el veredicto sale automáticamente hacia el sistema de origen.
7. **Seguimiento**: `/abogado/revisiones` (historial), `/abogado/ganancias` (estado de
   cuenta: ganado, pendiente de pago, detalle), `/abogado/metricas`, `/abogado/configuracion`.
8. Si abandona un caso sin terminar, el **cron** lo devuelve a la cola al vencer el lock
   (conserva su lugar FIFO) — nada se queda "zombi".

---

## 5. El flujo del ADMIN (Henry), paso a paso

1. **Login** en `/` → redirige a `/admin`.
2. **Cola global** (`/admin`): todos los expedientes con estado, semáforo, quién lo tiene
   bloqueado y veredictos recientes.
3. **Revisores** (`/admin/revisores`): lista de abogados, activar/desactivar, e **invitar**
   nuevos (envía email vía Resend con credenciales — endpoint `/api/admin/lawyers/invite`).
4. **Pagos** (`/admin/pagos`): payouts pendientes por abogado, selección múltiple, método
   (Zelle/Transferencia/Cheque/Otro) → **"Marcar pagado"**. Verificado en QA: el pendiente
   se recalcula al instante.
5. **Ajustes** (`/admin/ajustes`): tarifa por revisión ($90), pagar correcciones (sí/no),
   tamaño de lote (100), auto-disparo de IA, umbrales del semáforo (85/70), TTL del lock
   (30 min), precios premium/normal ($550/$350).

### Onboarding de un abogado nuevo (checklist)

1. Admin → `/admin/revisores` → "Invitar abogado" (nombre + correo).
2. El sistema crea el usuario con rol `abogado` y le envía sus credenciales por email (Resend).
3. El abogado entra en `/`, inicia sesión y ya ve la cola.
4. (Primer admin: se crea por SQL/script — `scripts/create-users.mjs <email> <password>`.)

---

## 6. Operación e infraestructura

| Pieza | Detalle |
|---|---|
| Hosting | Vercel — proyecto `abogado-eta` (cuenta de Henry) |
| BD/Auth | Supabase "Abogados" `skmxmzwmrtjvslfccgan` (RLS activo en todas las tablas) |
| IA | Anthropic Claude (pre-revisión con playbooks por servicio) |
| Email | Resend (invitaciones a abogados) |
| Cron | `vercel.json` → `GET /api/cron/release-stale-locks` cada 10 min, autenticado con `CRON_SECRET` |
| Env vars | 8 (ver `.env.local` / Vercel → Settings → Environment Variables) |

### Conectar el dominio oficial

1. Vercel → proyecto → Settings → **Domains** → agregar `abogados.usalatinoprime.com`.
2. En el DNS de `usalatinoprime.com`: **CNAME** `abogados` → `cname.vercel-dns.com`.
3. Esperar propagación y probar `https://abogados.usalatinoprime.com`.

### Tablas (BD propia)

- `profiles` (rol `abogado`/`admin`) + `lawyer_profiles` (colegiatura, activo)
- `legal_validations` (el expediente: documentos jsonb, review IA jsonb, semáforo,
  status `queued → in_review → validated|needs_corrections`, lock, veredicto, webhook)
- `reviewer_payouts` ($90 por revisión, `pending → paid`)
- `legal_validation_settings` (singleton de configuración)

---

## 7. Estado del QA (10-jun-2026)

Verificado end-to-end en local y producción: API de integración (202/200-dedup/401/400),
pre-revisión IA real (Claude, playbook SIJS), claim FIFO con lock y candado de un-caso-a-la-vez,
ambos veredictos con sus modales, payouts y marcado de pago, webhooks firmados (HMAC válido
verificado), cron anti-zombi (con y sin auth), gating de roles del proxy en ambas direcciones,
y build de producción limpio.

Hallazgo corregido: hydration mismatch (React #418) por `toLocaleString()` sin locale en
`src/app/abogado/page.tsx` y `src/app/abogado/ganancias/page.tsx` — corregido con locale
explícito `'en-US'`. Pendiente de deploy a producción.

No probado (a propósito): invitación real de abogado (enviaría un email real vía Resend).
