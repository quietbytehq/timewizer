# FOR TESTING ONLY, on a Windows PC you control. Installs a COPY of the unsigned Store package by
# signing it with a throwaway self-signed certificate that has the same publisher name.
# Run in an elevated PowerShell:  powershell -ExecutionPolicy Bypass -File test-sideload.ps1 -Msix .\Timewizer_0.2.2_x64.msix
# Never commit the certificate or the signed copy. Remove both afterwards (see the end of this script).
param([Parameter(Mandatory = $true)][string]$Msix)
$ErrorActionPreference = 'Stop'
$publisher = 'CN=68A22DCF-856A-47F9-BCC7-AE6402326712'   # must match the manifest exactly
$signtool = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin\10.*\x64\signtool.exe" | Sort-Object FullName -Descending | Select-Object -First 1
if (-not $signtool) { throw 'signtool.exe not found: install the Windows 10/11 SDK.' }

$copy = Join-Path $env:TEMP ('timewizer-test-' + [IO.Path]::GetFileName($Msix))
Copy-Item $Msix $copy -Force
$cert = New-SelfSignedCertificate -Type Custom -Subject $publisher -KeyUsage DigitalSignature `
  -FriendlyName 'Timewizer MSIX test (delete me)' -CertStoreLocation 'Cert:\CurrentUser\My' `
  -TextExtension @('2.5.29.37={text}1.3.6.1.5.5.7.3.3', '2.5.29.19={text}')
$pfx = Join-Path $env:TEMP 'timewizer-test.pfx'
$pw = ConvertTo-SecureString -String ([guid]::NewGuid().ToString()) -Force -AsPlainText
Export-PfxCertificate -Cert $cert -FilePath $pfx -Password $pw | Out-Null
Import-PfxCertificate -FilePath $pfx -CertStoreLocation 'Cert:\LocalMachine\TrustedPeople' -Password $pw | Out-Null
& $signtool.FullName sign /fd SHA256 /f $pfx /p ([Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($pw))) $copy
if ($LASTEXITCODE) { throw 'signtool failed' }
Add-AppxPackage -Path $copy
Write-Host 'Installed. Start "Timewizer" from the Start menu, then follow docs/MSIX.md "Test checklist".'
Write-Host 'Clean up afterwards:'
Write-Host '  Get-AppxPackage QuietByteHQ.Timewizer | Remove-AppxPackage'
Write-Host "  Remove-Item '$pfx','$copy'"
Write-Host "  Get-ChildItem Cert:\CurrentUser\My, Cert:\LocalMachine\TrustedPeople | Where-Object Subject -eq '$publisher' | Remove-Item"
