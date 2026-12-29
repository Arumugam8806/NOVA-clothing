$ErrorActionPreference = 'Stop'
$destination = Join-Path (Get-Location) 'client/public/images/catalog'
New-Item -ItemType Directory -Force -Path $destination | Out-Null
$quotas = @{Men=50; Women=60; Accessories=25; Footwear=20}
$counts = @{Men=0; Women=0; Accessories=0; Footwear=0}
$types = @{}
$seen = @{}
$chosen = [System.Collections.Generic.List[object]]::new()
foreach ($offset in @(0,700,1400,2400,3500,4800,6500,8200,10500,13000,16000,20000,24000,28000)) {
  if ($chosen.Count -ge 155) { break }
  $uri = 'https://datasets-server.huggingface.co/rows?dataset=PestoRosso%2Flamoda-fashion-product-images&config=default&split=train&offset=' + $offset + '&length=100'
  try { $batch = Invoke-RestMethod -Uri $uri -TimeoutSec 60 } catch { Write-Host "Batch $offset failed"; continue }
  foreach ($entry in $batch.rows) {
    $r = $entry.row
    if (!$r.image.src -or !$r.product_display_name -or $seen.ContainsKey([string]$r.id)) { continue }
    $group = if ($r.master_category -eq 'Footwear') { 'Footwear' } elseif ($r.master_category -eq 'Accessories') { 'Accessories' } elseif ($r.master_category -eq 'Apparel' -and $r.gender -in @('Men','Women')) { $r.gender } else { continue }
    if ($counts[$group] -ge $quotas[$group]) { continue }
    $type = [string]$r.article_type
    $typeKey = $group + ':' + $type
    if ($types.ContainsKey($typeKey) -and $types[$typeKey] -ge 10) { continue }
    $types[$typeKey] = 1 + [int]$types[$typeKey]
    $counts[$group]++
    $seen[[string]$r.id] = $true
    $chosen.Add([PSCustomObject]@{id=[int]$r.id;group=$group;type=$type;colour=[string]$r.base_color;name=[string]$r.product_display_name;url=[string]$r.image.src;gender=[string]$r.gender})
  }
  Write-Host "Selected $($chosen.Count)"
}
$results = $chosen | ForEach-Object -Parallel {
  $item = $_
  $file = Join-Path $using:destination ("fashion-" + $item.id + ".jpg")
  $ok = $false
  for ($attempt=0; $attempt -lt 3 -and !$ok; $attempt++) {
    try { Invoke-WebRequest -Uri $item.url -OutFile $file -TimeoutSec 45; $ok = (Get-Item -LiteralPath $file).Length -gt 1000 } catch { Start-Sleep -Milliseconds 500 }
  }
  if ($ok) { [PSCustomObject]@{id=$item.id;group=$item.group;type=$item.type;colour=$item.colour;name=$item.name;gender=$item.gender} }
} -ThrottleLimit 10
@($results) | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath 'server/fashion-catalog.json' -Encoding utf8
Write-Host "Downloaded $(@($results).Count) products"
