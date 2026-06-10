# Genera .env.local copiando ANTHROPIC/RESEND desde henryflow y creando secretos nuevos.
# Uso único de setup; no commitear .env.local (ya está en .gitignore de Next).
$ErrorActionPreference = 'Stop'

$envHF = Get-Content 'E:\Usalatino primer\henryflow\.env.local' -Raw
$anthropic = ''
$resend = ''
if ($envHF -match 'ANTHROPIC_API_KEY=(\S+)') { $anthropic = $Matches[1] }
if ($envHF -match 'RESEND_API_KEY=(\S+)') { $resend = $Matches[1] }

function New-Secret([int]$bytes) {
  $buf = New-Object byte[] $bytes
  [System.Security.Cryptography.RandomNumberGenerator]::Fill($buf)
  return ([Convert]::ToBase64String($buf) -replace '[/+=]', '')
}

$apiKey = 'ulpabg_' + (New-Secret 32)
$whSecret = 'whsec_' + (New-Secret 32)
$cronSecret = New-Secret 24

$content = @"
# SaaS Abogados — abogados.usalatinoprime.com
# Supabase propio (proyecto "Abogados" skmxmzwmrtjvslfccgan)
NEXT_PUBLIC_SUPABASE_URL=https://skmxmzwmrtjvslfccgan.supabase.co
# Obtener ambas en Supabase → Settings → API del proyecto "Abogados"
NEXT_PUBLIC_SUPABASE_ANON_KEY=PEGAR_ANON_KEY_AQUI
SUPABASE_SERVICE_ROLE_KEY=PEGAR_SERVICE_ROLE_KEY_AQUI

# Motor de pre-revisión IA (propio del SaaS)
ANTHROPIC_API_KEY=$anthropic

# Email (credenciales de abogados invitados)
RESEND_API_KEY=$resend

# API de integración (los sistemas externos llaman con x-api-key)
INTEGRATION_API_KEY=$apiKey
# Firma HMAC de los webhooks salientes (veredictos)
INTEGRATION_WEBHOOK_SECRET=$whSecret

# Cron de Vercel (release-stale-locks)
CRON_SECRET=$cronSecret
"@

Set-Content -Path 'E:\Plataforma abogado\abogados-app\.env.local' -Value $content -NoNewline
Write-Output "OK .env.local | anthropic=$([bool]$anthropic) resend=$([bool]$resend)"
