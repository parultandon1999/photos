# Removes the Photos Windows 11 Sparse MSIX package registration.
$pkg = Get-AppxPackage -Name "Photos.Desktop.Viewer" -ErrorAction SilentlyContinue
if ($pkg) {
  Remove-AppxPackage -Package $pkg.PackageFullName
  Write-Host "Removed $($pkg.PackageFullName)" -ForegroundColor Green
} else {
  Write-Host "Photos sparse MSIX package is not currently registered."
}
