param(
  [Parameter(Mandatory = $true)]
  [string]$ImagePath
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

$fileStream = $null
$decoder = $null
$softwareBitmap = $null

function Emit-Json($obj) {
  $json = $obj | ConvertTo-Json -Depth 10 -Compress
  [Console]::Out.Write($json)
}

try {
  if (-not (Test-Path -LiteralPath $ImagePath)) {
    Emit-Json @{
      ok = $false
      error = "Image file not found: $ImagePath"
    }
    exit 1
  }

  $resolvedPath = (Resolve-Path -LiteralPath $ImagePath).Path

  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
      $_.Name -eq 'AsTask' -and
      $_.GetParameters().Count -eq 1 -and
      $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
    })[0]

  function Await($WinRtTask, $ResultType) {
    $asTask = $asTaskGeneric.MakeGenericMethod($ResultType)
    $netTask = $asTask.Invoke($null, @($WinRtTask))
    $netTask.Wait(-1) | Out-Null
    return $netTask.Result
  }

  $null = [Windows.Storage.StorageFile, Windows.Storage, ContentType=WindowsRuntime]
  $null = [Windows.Storage.FileAccessMode, Windows.Storage, ContentType=WindowsRuntime]
  $null = [Windows.Storage.Streams.IRandomAccessStream, Windows.Storage.Streams, ContentType=WindowsRuntime]
  $null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics.Imaging, ContentType=WindowsRuntime]
  $null = [Windows.Graphics.Imaging.SoftwareBitmap, Windows.Graphics.Imaging, ContentType=WindowsRuntime]
  $null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType=WindowsRuntime]
  $null = [Windows.Media.Ocr.OcrResult, Windows.Foundation, ContentType=WindowsRuntime]

  $file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($resolvedPath)) ([Windows.Storage.StorageFile])
  $fileStream = Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
  $decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($fileStream)) ([Windows.Graphics.Imaging.BitmapDecoder])
  $softwareBitmap = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])

  $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
  if ($null -eq $engine) {
    $langs = [Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages
    if ($langs.Count -gt 0) {
      $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($langs[0])
    }
  }
  if ($null -eq $engine) {
    Emit-Json @{
      ok = $false
      error = "No Windows OCR recognizer language pack is available on this system."
    }
    exit 1
  }

  $ocrResult = Await ($engine.RecognizeAsync($softwareBitmap)) ([Windows.Media.Ocr.OcrResult])

  $lines = New-Object System.Collections.ArrayList
  foreach ($line in $ocrResult.Lines) {
    $words = New-Object System.Collections.ArrayList
    $minX = [double]::PositiveInfinity
    $minY = [double]::PositiveInfinity
    $maxX = [double]::NegativeInfinity
    $maxY = [double]::NegativeInfinity

    foreach ($word in $line.Words) {
      $rect = $word.BoundingRect
      $wx = [Math]::Round([double]$rect.X, 2)
      $wy = [Math]::Round([double]$rect.Y, 2)
      $ww = [Math]::Round([double]$rect.Width, 2)
      $wh = [Math]::Round([double]$rect.Height, 2)

      if ($wx -lt $minX) { $minX = $wx }
      if ($wy -lt $minY) { $minY = $wy }
      if (($wx + $ww) -gt $maxX) { $maxX = $wx + $ww }
      if (($wy + $wh) -gt $maxY) { $maxY = $wy + $wh }

      $null = $words.Add(@{
        text = [string]$word.Text
        x = $wx
        y = $wy
        width = $ww
        height = $wh
      })
    }

    if ($words.Count -eq 0) { continue }

    $null = $lines.Add(@{
      text = [string]$line.Text
      x = [Math]::Round($minX, 2)
      y = [Math]::Round($minY, 2)
      width = [Math]::Round(($maxX - $minX), 2)
      height = [Math]::Round(($maxY - $minY), 2)
      words = @($words)
    })
  }

  Emit-Json @{
    ok = $true
    language = [string]$engine.RecognizerLanguage.LanguageTag
    imageWidth = [int]$softwareBitmap.PixelWidth
    imageHeight = [int]$softwareBitmap.PixelHeight
    lines = @($lines)
  }
}
catch {
  Emit-Json @{
    ok = $false
    error = [string]$_.Exception.Message
  }
  exit 1
}
finally {
  if ($null -ne $softwareBitmap -and ($softwareBitmap -is [System.IDisposable])) {
    $softwareBitmap.Dispose()
  }
  if ($null -ne $fileStream -and ($fileStream -is [System.IDisposable])) {
    $fileStream.Dispose()
  }
}
