# Packs, self-signs, and registers the Windows 11 Sparse MSIX package for Photos.
# Run as Administrator once (required to trust the local self-signed dev certificate).

param(
  [string]$InstallDir = "$env:LOCALAPPDATA\Photos"
)

$ErrorActionPreference = "Stop"
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$workDir = Join-Path $scriptDir "build"
$assetsDir = Join-Path $workDir "Assets"
New-Item -ItemType Directory -Force -Path $assetsDir | Out-Null

# Locate Windows SDK makeappx.exe and signtool.exe
$makeAppx = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin" -Recurse -Filter "makeappx.exe" |
  Where-Object { $_.FullName -like "*\x64\*" } | Select-Object -First 1 -ExpandProperty FullName
$signTool = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin" -Recurse -Filter "signtool.exe" |
  Where-Object { $_.FullName -like "*\x64\*" } | Select-Object -First 1 -ExpandProperty FullName

if (-not $makeAppx -or -not $signTool) {
  throw "Windows 10/11 SDK tools (makeappx.exe / signtool.exe) not found."
}

Copy-Item (Join-Path $scriptDir "AppxManifest.xml") (Join-Path $workDir "AppxManifest.xml") -Force
Copy-Item (Join-Path $scriptDir "..\icons\128x128.png") (Join-Path $assetsDir "Square150x150Logo.png") -Force
Copy-Item (Join-Path $scriptDir "..\icons\32x32.png") (Join-Path $assetsDir "Square44x44Logo.png") -Force

$msixPath = Join-Path $scriptDir "PhotosSparse.msix"
& $makeAppx pack /d $workDir /p $msixPath /nv /o

# Create local self-signed cert for CN=PhotosDesktopLocal if missing
$cert = Get-ChildItem Cert:\CurrentUser\My | Where-Object { $_.Subject -eq "CN=PhotosDesktopLocal" } | Select-Object -First 1
if (-not $cert) {
  $cert = New-SelfSignedCertificate -Type Custom -Subject "CN=PhotosDesktopLocal" `
    -KeyUsage DigitalSignature -FriendlyName "Photos Desktop Sparse MSIX" `
    -CertStoreLocation "Cert:\CurrentUser\My" `
    -TextExtension @("2.5.29.37={text}1.3.6.1.5.5.7.3.3", "2.5.29.19={text}")
}

$cerPath = Join-Path $workDir "PhotosDesktopLocal.cer"
Export-Certificate -Cert $cert -FilePath $cerPath -Force | Out-Null
Import-Certificate -FilePath $cerPath -CertStoreLocation "Cert:\LocalMachine\TrustedPeople" | Out-Null

$pfxPath = Join-Path $workDir "PhotosDesktopLocal.pfx"
$pwd = ConvertTo-SecureString -String "PhotosLocalDev!" -Force -AsPlainText
Export-PfxCertificate -Cert $cert -FilePath $pfxPath -Password $pwd -Force | Out-Null

& $signTool sign /fd SHA256 /a /f $pfxPath /p "PhotosLocalDev!" $msixPath
Add-AppxPackage -Path $msixPath -ExternalLocation $InstallDir

Write-Host "Registered Photos sparse MSIX package pointing to $InstallDir" -ForegroundColor Green
Write-Host "Note: Windows 11 top-level verb requires restarting Explorer (taskkill /f /im explorer.exe && start explorer.exe)."
