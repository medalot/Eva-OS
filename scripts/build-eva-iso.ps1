<#
.SYNOPSIS
  One-click Windows helper to build a full Alpine-kernel bootable Eva OS USB ISO
  using WSL2 (preferred) or Docker Desktop.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\build-eva-iso.ps1 -DualBoot
#>
param(
  [switch]$DualBoot,
  [ValidateSet('x86_64', 'aarch64')]
  [string]$Arch = 'x86_64',
  [string]$WorkDir = (Get-Location).Path
)

$ErrorActionPreference = 'Stop'
$DualFlag = if ($DualBoot) { '--dual-boot' } else { '' }

Write-Host '[eva-build] Preparing full bootable Eva OS ISO build on Windows...' -ForegroundColor Cyan

function Test-CommandExists([string]$Name) {
  return $null -ne (Get-Command $Name -ErrorAction SilentlyContinue)
}

if (Test-CommandExists 'wsl') {
  $wslDistros = (wsl -l -q 2>$null | Where-Object { $_ -and $_.Trim() -ne '' })
  if ($wslDistros) {
    Write-Host '[eva-build] Using WSL2 to run BUILDISO.SH --fetch-kernel --verify-sha256...' -ForegroundColor Green
    $wslArgs = @('--cd', $WorkDir, 'sh', './BUILDISO.SH', '--fetch-kernel', '--verify-sha256', '--arch', $Arch)
    if ($DualBoot) { $wslArgs += '--dual-boot' }
    & wsl @wslArgs
    exit $LASTEXITCODE
  }
}

if (Test-CommandExists 'docker') {
  Write-Host '[eva-build] WSL2 distro not found; using Docker Desktop (alpine:latest)...' -ForegroundColor Green
  $dockerCmd = "apk add --no-cache curl xorriso grub grub-bios grub-efi mtools squashfs-tools && sh ./BUILDISO.SH --fetch-kernel --verify-sha256 --arch $Arch $DualFlag"
  docker run --rm -v "${WorkDir}:/work" -w /work alpine:latest sh -c $dockerCmd
  exit $LASTEXITCODE
}

Write-Host '[eva-build] Neither WSL2 nor Docker Desktop was detected.' -ForegroundColor Yellow
Write-Host 'Install one of the following, then re-run this script:'
Write-Host '  1. WSL2 (recommended): wsl --install -d Ubuntu'
Write-Host '  2. Docker Desktop    : https://www.docker.com/products/docker-desktop/'
exit 1
