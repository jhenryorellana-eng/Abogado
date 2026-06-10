# Añade las env vars de integración con el SaaS Abogados al .env.local de henryflow.
# Lee INTEGRATION_API_KEY / INTEGRATION_WEBHOOK_SECRET del .env.local de abogados-app.
$ErrorActionPreference = 'Stop'

$hfEnv = 'E:\Usalatino primer\henryflow\.env.local'
$appEnv = 'E:\Plataforma abogado\abogados-app\.env.local'

$hf = Get-Content $hfEnv -Raw
if ($hf -match 'ABOGADOS_API_URL') {
  Write-Output 'Ya existen las vars ABOGADOS_* en henryflow — sin cambios.'
  exit 0
}

$app = Get-Content $appEnv -Raw
$apiKey = ''
$whSecret = ''
if ($app -match 'INTEGRATION_API_KEY=(\S+)') { $apiKey = $Matches[1] }
if ($app -match 'INTEGRATION_WEBHOOK_SECRET=(\S+)') { $whSecret = $Matches[1] }
if (-not $apiKey -or -not $whSecret) { throw 'No se encontraron los secretos en abogados-app/.env.local' }

$block = @"


# --- Integración con el SaaS de Abogados (abogados.usalatinoprime.com) ---
# En dev local el SaaS corre en localhost:3000 (cambiar al dominio en prod)
ABOGADOS_API_URL=http://localhost:3000
ABOGADOS_API_KEY=$apiKey
ABOGADOS_WEBHOOK_SECRET=$whSecret
"@

Add-Content -Path $hfEnv -Value $block
Write-Output 'OK — vars ABOGADOS_* añadidas a henryflow/.env.local'
