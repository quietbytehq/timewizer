# Builds an UNSIGNED Microsoft Store package (.msix) from the Timewizer exe that `npm run release`
# (tauri build) already produced. Microsoft signs it during Store certification.
# Runs on Windows with the Windows 10/11 SDK (present on GitHub's windows-latest runners).
#   powershell -File packaging/msix/build-msix.ps1 [-Exe path\to\Timewizer.exe] [-Out msix-out]
# It does not touch the MSI/NSIS installers or anything in ./release.
param(
  [string]$Exe = '',
  [string]$Out = 'msix-out'
)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$Out = Join-Path $root $Out

# 1. Version: the app's own version plus ".0" (the Store needs four parts ending in 0).
$conf = Get-Content (Join-Path $root 'src-tauri\tauri.conf.json') -Raw | ConvertFrom-Json
$ver = $conf.version
if ($ver -notmatch '^\d+\.\d+\.\d+$') { throw "Unexpected app version '$ver' (expected x.y.z)." }
$pkgVer = "$ver.0"

# 2. The exe built by tauri (cargo names it timewizer.exe; some setups name it after productName).
if (-not $Exe) {
  foreach ($c in @('src-tauri\target\release\Timewizer.exe', 'src-tauri\target\release\timewizer.exe')) {
    $p = Join-Path $root $c
    if (Test-Path $p) { $Exe = $p; break }
  }
}
if (-not $Exe -or -not (Test-Path $Exe)) { throw 'Timewizer exe not found; run `npm run release` first.' }

# 3. Windows SDK tools.
$kits = Join-Path ${env:ProgramFiles(x86)} 'Windows Kits\10\bin'
$bin = Get-ChildItem $kits -Directory -Filter '10.*' | Sort-Object Name -Descending |
  ForEach-Object { Join-Path $_.FullName 'x64' } | Where-Object { Test-Path (Join-Path $_ 'makeappx.exe') } | Select-Object -First 1
if (-not $bin) { throw "makeappx.exe not found under $kits (install the Windows 10/11 SDK)." }
$makeappx = Join-Path $bin 'makeappx.exe'
$makepri = Join-Path $bin 'makepri.exe'

# 4. Package layout.
$layout = Join-Path $Out 'layout'
if (Test-Path $Out) { Remove-Item -Recurse -Force $Out }
New-Item -ItemType Directory -Force (Join-Path $layout 'Assets') | Out-Null
Copy-Item $Exe (Join-Path $layout 'Timewizer.exe')
Copy-Item (Join-Path $root 'LICENSE') (Join-Path $layout 'LICENSE.txt')
$manifest = (Get-Content (Join-Path $PSScriptRoot 'AppxManifest.template.xml') -Raw).Replace('{{VERSION}}', $pkgVer)
[IO.File]::WriteAllText((Join-Path $layout 'AppxManifest.xml'), $manifest, (New-Object Text.UTF8Encoding $false))

# 5. Tile images, drawn from the app icon (transparent background, logo centred).
Add-Type -AssemblyName System.Drawing
$icon = [Drawing.Image]::FromFile((Join-Path $root 'src-tauri\icons\icon.png'))
function Draw([string]$file, [int]$w, [int]$h, [double]$frac) {
  $bmp = New-Object Drawing.Bitmap $w, $h, ([Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [Drawing.Graphics]::FromImage($bmp)
  $g.Clear([Drawing.Color]::Transparent)
  $g.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.SmoothingMode = [Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.PixelOffsetMode = [Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $s = [int][Math]::Round([Math]::Min($w, $h) * $frac)
  $g.DrawImage($icon, [int](($w - $s) / 2), [int](($h - $s) / 2), $s, $s)
  $g.Dispose()
  $bmp.Save((Join-Path $layout "Assets\$file"), [Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
}
# name, width, height (at scale 100), logo size as a fraction of the shorter side
$tiles = @(
  @('StoreLogo', 50, 50, 1.0),
  @('Square44x44Logo', 44, 44, 1.0),
  @('Square71x71Logo', 71, 71, 0.8),
  @('Square150x150Logo', 150, 150, 0.66),
  @('Square310x310Logo', 310, 310, 0.66),
  @('Wide310x150Logo', 310, 150, 0.8)
)
foreach ($t in $tiles) {
  foreach ($scale in 100, 200) {
    $k = $scale / 100
    Draw "$($t[0]).scale-$scale.png" ([int]($t[1] * $k)) ([int]($t[2] * $k)) $t[3]
  }
}
# Taskbar / Start list icons without a plate.
foreach ($size in 16, 24, 32, 48, 256) {
  Draw "Square44x44Logo.targetsize-$size.png" $size $size 1.0
  Draw "Square44x44Logo.targetsize-${size}_altform-unplated.png" $size $size 1.0
}
$icon.Dispose()

# 6. resources.pri, so the scale/targetsize variants above are found by the plain names in the manifest.
$cfg = Join-Path $Out 'priconfig.xml'
& $makepri createconfig /cf $cfg /dq en-US /pv 10.0.0 /o
if ($LASTEXITCODE) { throw "makepri createconfig failed ($LASTEXITCODE)" }
& $makepri new /pr $layout /cf $cfg /mn (Join-Path $layout 'AppxManifest.xml') /of (Join-Path $layout 'resources.pri') /o
if ($LASTEXITCODE) { throw "makepri new failed ($LASTEXITCODE)" }

# 7. Pack (makeappx checks the manifest against the schema). Unsigned on purpose.
$msix = Join-Path $Out "Timewizer_${ver}_x64.msix"
& $makeappx pack /d $layout /p $msix /o
if ($LASTEXITCODE) { throw "makeappx pack failed ($LASTEXITCODE)" }
$size = [Math]::Round((Get-Item $msix).Length / 1MB, 1)
Write-Host "Built $msix ($size MB), package version $pkgVer, unsigned."
