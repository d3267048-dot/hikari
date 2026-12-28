# Small local server for the game: opens it in the browser. Listens only on this computer.
param([int]$Port = 8765, [switch]$NoBrowser)
$ErrorActionPreference = 'Stop'
$root = [IO.Path]::GetFullPath($PSScriptRoot) + [IO.Path]::DirectorySeparatorChar
$url = "http://localhost:$Port/"
$types = @{ '.html'='text/html; charset=utf-8'; '.js'='text/javascript; charset=utf-8'; '.css'='text/css; charset=utf-8'; '.json'='application/json; charset=utf-8'; '.svg'='image/svg+xml'; '.webp'='image/webp'; '.png'='image/png'; '.jpg'='image/jpeg'; '.woff2'='font/woff2'; '.woff'='font/woff'; '.ttf'='font/ttf'; '.wasm'='application/wasm' }
$srv = New-Object Net.HttpListener
$srv.Prefixes.Add($url)
try { $srv.Start() } catch { if (-not $NoBrowser) { Start-Process $url }; exit 0 }
if (-not $NoBrowser) { Start-Process $url }
while ($srv.IsListening) {
  $c = $srv.GetContext(); $r = $c.Response
  try {
    $name = [Uri]::UnescapeDataString($c.Request.Url.AbsolutePath).TrimStart('/')
    if ($name -eq '') { $name = 'index.html' }
    $file = [IO.Path]::GetFullPath((Join-Path $root $name))
    if ($file.StartsWith($root) -and [IO.File]::Exists($file)) {
      $type = $types[[IO.Path]::GetExtension($file).ToLower()]; if (-not $type) { $type = 'application/octet-stream' }
      $b = [IO.File]::ReadAllBytes($file)
      $r.ContentType = $type; $r.Headers['Cache-Control'] = 'no-cache'; $r.ContentLength64 = $b.Length
      if ($c.Request.HttpMethod -ne 'HEAD') { $r.OutputStream.Write($b, 0, $b.Length) }
    } else { $r.StatusCode = 404 }
  } catch { } finally { try { $r.Close() } catch { } }
}
