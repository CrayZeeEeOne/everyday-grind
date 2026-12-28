# Admin helper for the Everyday Grind API (changes the Config tab: games, dates, scoring).
# The API address and the admin key live in .local\admin.json, which git ignores.
#
#   .\apps-script\admin.ps1 -SetKey            asks for the key and saves it
#   .\apps-script\admin.ps1 -File games.json   sends a JSON array of games (see README)
#   .\apps-script\admin.ps1 -Show              prints the games the sheet has now
param([string]$File, [string[]]$Order, [switch]$SetKey, [switch]$Show)

$ErrorActionPreference = 'Stop'
$store = Join-Path $PSScriptRoot '..\.local\admin.json'
New-Item -ItemType Directory -Force (Split-Path $store) | Out-Null
$cfg = if (Test-Path $store) { Get-Content $store -Raw -Encoding UTF8 | ConvertFrom-Json } else { [pscustomobject]@{ url = ''; key = '' } }

if ($SetKey) {
  if (-not $cfg.url) { $cfg.url = (Read-Host 'API address (the Apps Script /exec link)').Trim() }
  if ($cfg.url -notmatch '^https://script\.google\.com/macros/s/[\w-]+/exec$') { $cfg.url = ''; throw 'That is not an API address. It starts with https://script.google.com/macros/s/ and ends with /exec' }
  $cfg.key = (Read-Host 'Admin key').Trim()
  if ($cfg.key -notmatch '^[0-9a-f]{64}$') { throw 'The key is 64 characters of 0-9 and a-f' }
  $cfg | ConvertTo-Json | Set-Content $store -Encoding UTF8
  Write-Host 'Saved to .local\admin.json (not committed).'
  return
}
if (-not $cfg.url) { throw 'No API address. Run: .\apps-script\admin.ps1 -SetKey' }

function Invoke-Api($body) {
  $bytes = [Text.Encoding]::UTF8.GetBytes(($body | ConvertTo-Json -Depth 6 -Compress))
  Invoke-RestMethod -Uri $cfg.url -Method Post -ContentType 'text/plain; charset=utf-8' -Body $bytes
}

if ($Show) {
  $state = Invoke-RestMethod -Uri $cfg.url
  $state.data.games | Select-Object id, name, type, max, best, hintPenalty, unit, active, from, until | Format-Table -AutoSize
  return
}

if (-not $File -and -not $Order) { throw 'Give -File games.json, -Order id1,id2,..., -Show or -SetKey' }
if (-not $cfg.key) { throw 'No admin key. Run: .\apps-script\admin.ps1 -SetKey' }
if ($Order) {
  $Order = @($Order | ForEach-Object { $_ -split ',' } | Where-Object { $_ })   # -File passes a comma list as one string
  $res = Invoke-Api @{ action = 'adminOrder'; adminKey = $cfg.key; order = @($Order) }
  if ($res.ok) { Write-Host 'OK, order saved.' } else { Write-Host "REFUSED: $($res.error)"; exit 1 }
  return
}
$games = Get-Content $File -Raw -Encoding UTF8 | ConvertFrom-Json
$res = Invoke-Api @{ action = 'adminConfig'; adminKey = $cfg.key; games = @($games) }
if ($res.ok) { Write-Host "OK, games in the sheet: $($res.data.games.Count)" } else { Write-Host "REFUSED: $($res.error)"; exit 1 }
