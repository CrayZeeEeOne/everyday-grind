# Publishes apps-script\Code.gs to the live Apps Script project (same /exec address).
# Needs: Node + clasp (npm i -g @google/clasp), `clasp login`, and .local\clasp\.clasp.json with the scriptId.
# The live project calls its file with a Cyrillic name, so the code is staged under that name:
# otherwise clasp would add a second file and every function would be defined twice.
param([string]$Description = 'update')

$ErrorActionPreference = 'Stop'
$env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
$stage = Join-Path $PSScriptRoot '..\.local\clasp'
$cfg = Get-Content (Join-Path $PSScriptRoot '..\.local\admin.json') -Raw -Encoding UTF8 | ConvertFrom-Json
if ($cfg.url -notmatch '/macros/s/([\w-]+)/exec$') { throw 'No API address in .local\admin.json' }
$deploymentId = $Matches[1]
if (-not (Test-Path (Join-Path $stage '.clasp.json'))) { throw 'Missing .local\clasp\.clasp.json (scriptId)' }

$name = -join [char[]](0x041A, 0x043E, 0x0434)   # the remote file name
Copy-Item (Join-Path $PSScriptRoot 'Code.gs') (Join-Path $stage "$name.gs") -Force
Copy-Item (Join-Path $PSScriptRoot 'appsscript.json') (Join-Path $stage 'appsscript.json') -Force

Push-Location $stage
try {
  clasp push --force
  if ($LASTEXITCODE) { throw 'clasp push failed' }
  clasp create-deployment --deploymentId $deploymentId --description $Description
  if ($LASTEXITCODE) { throw 'clasp deploy failed' }
} finally { Pop-Location }
Write-Host 'Deployed to the same address.'
