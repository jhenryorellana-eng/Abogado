# UsaLatinoPrime · Revisión Legal — SaaS Abogados

Panel independiente del **abogado revisor** (validación de cumplimiento de expedientes
migratorios) + supervisión de Henry. Deploy: `abogados.usalatinoprime.com`.

- **Stack**: Next.js 16 (App Router) · Supabase propio (proyecto "Abogados" `skmxmzwmrtjvslfccgan`) ·
  Claude Opus (pre-revisión IA propia) · Resend.
- **Independiente**: no consulta la BD de ningún otro sistema. Los expedientes llegan como
  **paquetes autocontenidos** por la API de integración y viven aquí.

## Superficies

| Ruta | Quién | Qué |
|---|---|---|
| `/` | — | Login |
| `/abogado/*` | role `abogado` | Mi día · Cola FIFO · Revisión split-screen · Revisiones · Ganancias · Métricas · Config |
| `/admin/*` | role `admin` (Henry) | Cola global · Revisores + invitar · Pagos · Ajustes |
| `/api/integration/*` | sistemas externos | API REST (ver contrato) |

## Contrato de integración (API REST)

Cualquier sistema (henryflow v1, su refactor, Gyi Legal…) envía expedientes y recibe veredictos.

### Enviar un expediente a validación

```
POST /api/integration/validations
Header: x-api-key: <INTEGRATION_API_KEY>
{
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
}
→ 202 { "validation_id", "status": "queued", "prereview": "pending" }
→ 200 { ..., "deduplicated": true }   // ya había una validación activa para ese caso
```

Si el paquete llega sin `review` y el auto-disparo está activo, este SaaS corre la
pre-revisión IA (Claude + playbook del servicio) y deriva el semáforo 🟢🟠🔴.

### Recibir el veredicto

Webhook `POST callback_url` firmado con HMAC-SHA256 (header `x-abogados-signature`,
secreto `INTEGRATION_WEBHOOK_SECRET`):

```json
{
  "event": "validation.verdict",
  "external_case_id": "...",
  "verdict": "validated",
  "verdict_notes": "...",
  "verdict_findings": [],
  "return_to": "team"
}
```

Alternativa por polling: `GET /api/integration/validations/:external_case_id?source=...`
(mismo header `x-api-key`).

## Desarrollo

```bash
npm run dev        # localhost:3000
npm run build
npm run lint
```

`.env.local` (no commitear): URL + anon key + service role del Supabase propio,
`ANTHROPIC_API_KEY`, `RESEND_API_KEY`, `INTEGRATION_API_KEY`,
`INTEGRATION_WEBHOOK_SECRET`, `CRON_SECRET`.

## Deploy (Vercel)

1. Importar este proyecto en Vercel y cargar las env vars de `.env.local`.
2. El cron `release-stale-locks` (cada 10 min) ya está en `vercel.json` — Vercel lo
   autentica con `CRON_SECRET`.
3. Dominio: agregar `abogados.usalatinoprime.com` en el proyecto de Vercel y crear el
   CNAME en el DNS de `usalatinoprime.com` apuntando a `cname.vercel-dns.com`.
4. Invitar al primer abogado desde `/admin/revisores` (Henry necesita un usuario con
   role `admin` — crear el primero via invitación manual en Supabase o SQL).
