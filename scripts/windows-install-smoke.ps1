<#
  Install smoke test for the Windows bundles (docs/TEST_PLAN.md §8).
  Installs the MSI silently, starts the app, checks it stays running, then uninstalls.
  Then does the same with the NSIS installer (/S). Fails on the first problem.
  Usage: pwsh scripts/windows-install-smoke.ps1 -BundleDir apps/desktop/src-tauri/target/release/bundle
#>
param([Parameter(Mandatory = $true)][string]$BundleDir)
$ErrorActionPreference = 'Stop'
$StartupSeconds = 10
$ProductDir = 'K-Word AI'

function Find-AppExe {
  $roots = @($env:ProgramFiles, ${env:ProgramFiles(x86)}, (Join-Path $env:LOCALAPPDATA 'Programs'), $env:LOCALAPPDATA)
  foreach ($root in $roots) {
    if (-not $root) { continue }
    $dir = Join-Path $root $ProductDir
    if (Test-Path $dir) {
      $exe = Get-ChildItem $dir -Filter *.exe | Where-Object { $_.Name -notmatch 'uninstall' } | Select-Object -First 1
      if ($exe) { return $exe.FullName }
    }
  }
  return $null
}

function Test-Launch([string]$exe) {
  Write-Host "launching $exe"
  $proc = Start-Process -FilePath $exe -PassThru
  Start-Sleep -Seconds $StartupSeconds
  if ($proc.HasExited) { throw "app exited within $StartupSeconds s (exit code $($proc.ExitCode))" }
  Write-Host "app running after $StartupSeconds s (pid $($proc.Id))"
  Stop-Process -Id $proc.Id -Force
  Start-Sleep -Seconds 2
}

# --- MSI ---
$msi = Get-ChildItem (Join-Path $BundleDir 'msi') -Filter *.msi | Select-Object -First 1
if (-not $msi) { throw 'no MSI found' }
$log = Join-Path $env:RUNNER_TEMP 'msi-install.log'
$p = Start-Process msiexec.exe -ArgumentList @('/i', "`"$($msi.FullName)`"", '/qn', '/norestart', '/l*v', "`"$log`"") -Wait -PassThru
if ($p.ExitCode -ne 0) { Get-Content $log -Tail 40; throw "MSI install failed ($($p.ExitCode))" }
$exe = Find-AppExe
if (-not $exe) { throw 'installed exe not found after MSI install' }
Test-Launch $exe
$p = Start-Process msiexec.exe -ArgumentList @('/x', "`"$($msi.FullName)`"", '/qn', '/norestart') -Wait -PassThru
if ($p.ExitCode -ne 0) { throw "MSI uninstall failed ($($p.ExitCode))" }
if (Test-Path $exe) { throw 'exe still present after MSI uninstall' }
Write-Host 'MSI: install, launch, uninstall OK'

# --- NSIS ---
$setup = Get-ChildItem (Join-Path $BundleDir 'nsis') -Filter *.exe | Select-Object -First 1
if (-not $setup) { throw 'no NSIS installer found' }
$p = Start-Process $setup.FullName -ArgumentList '/S' -Wait -PassThru
if ($p.ExitCode -ne 0) { throw "NSIS install failed ($($p.ExitCode))" }
$exe = Find-AppExe
if (-not $exe) { throw 'installed exe not found after NSIS install' }
Test-Launch $exe
$uninstaller = Get-ChildItem (Split-Path $exe) -Filter 'uninstall*.exe' | Select-Object -First 1
if (-not $uninstaller) { throw 'NSIS uninstaller not found' }
$p = Start-Process $uninstaller.FullName -ArgumentList '/S' -Wait -PassThru
if ($p.ExitCode -ne 0) { throw "NSIS uninstall failed ($($p.ExitCode))" }
Write-Host 'NSIS: install, launch, uninstall OK'
