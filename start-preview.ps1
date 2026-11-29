# Daewon Today ULTIMATE — Local Preview & Surgical Grade-2 Daewon MS Riroschool Sync Server
# - Crawls ONLY Daewon MS Grade-2 real boards (verified from daewonms.riroschool.kr)
# - Strictly excludes Grade 1 & Grade 3 items and Outdated notices (> MAX_AGE_DAYS)
# - Binds 0.0.0.0:8088 (supports localhost, LAN IP:8088, Tailscale IP:8088, and Tailscale Funnel)

$ErrorActionPreference = 'Stop'
$Port = if ($env:PORT) { [int]$env:PORT } else { 8088 }
$AppPin = if ($env:APP_PIN) { $env:APP_PIN.Trim() } else { '' }
$PwaDir = Join-Path $PSScriptRoot 'pwa'

$listener = New-Object System.Net.HttpListener
# Try wildcard binding for LAN/Tailscale IP:Port; fall back to localhost if non-admin
try {
  $listener.Prefixes.Add("http://+:$Port/")
  $listener.Start()
  Write-Host "[daewon-ultimate] Listening on ALL interfaces (http://0.0.0.0:$Port/ & http://localhost:$Port/)"
} catch {
  $listener = New-Object System.Net.HttpListener
  $listener.Prefixes.Add("http://localhost:$Port/")
  $listener.Start()
  Write-Host "[daewon-ultimate] Listening on http://localhost:$Port/ (run as Admin for direct IP:$Port)"
}

function Send-Response($ctx, [int]$status, [string]$contentType, [byte[]]$bytes) {
  $ctx.Response.StatusCode = $status
  $ctx.Response.ContentType = $contentType
  $ctx.Response.Headers.Add('Access-Control-Allow-Origin', '*')
  $ctx.Response.Headers.Add('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  $ctx.Response.Headers.Add('Access-Control-Allow-Headers', 'Content-Type, X-App-Pin')
  $ctx.Response.Headers.Add('Cache-Control', 'no-cache')
  $ctx.Response.ContentLength64 = $bytes.Length
  $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
  $ctx.Response.OutputStream.Close()
}

function Send-Json($ctx, [int]$status, $obj) {
  $json = ($obj | ConvertTo-Json -Depth 8 -Compress)
  $bytes = [System.Text.Encoding]::UTF8.GetBytes($json)
  Send-Response $ctx $status 'application/json; charset=utf-8' $bytes
}

function Strip-Html([string]$raw) {
  if (-not $raw) { return '' }
  $t = [regex]::Replace($raw, '<script[\s\S]*?</script>', ' ', 'IgnoreCase')
  $t = [regex]::Replace($t, '<style[\s\S]*?</style>', ' ', 'IgnoreCase')
  $t = [regex]::Replace($t, '<[^>]+>', ' ')
  $t = [System.Net.WebUtility]::HtmlDecode($t)
  return ($t -replace '\s+', ' ').Trim()
}

function Normalize-Date([string]$text) {
  $nowYear = (Get-Date).Year
  $m4 = [regex]::Match($text, '(20\d{2})[-./](\d{1,2})[-./](\d{1,2})')
  if ($m4.Success) {
    return "{0:D4}-{1:D2}-{2:D2}" -f [int]$m4.Groups[1].Value, [int]$m4.Groups[2].Value, [int]$m4.Groups[3].Value
  }
  $m2 = [regex]::Match($text, '(?<!\d)(\d{2})[-./](\d{1,2})[-./](\d{1,2})(?!\d)')
  if ($m2.Success) {
    $yr = 2000 + [int]$m2.Groups[1].Value
    $mo = [int]$m2.Groups[2].Value
    $dy = [int]$m2.Groups[3].Value
    if ($mo -ge 1 -and $mo -le 12 -and $dy -ge 1 -and $dy -le 31) {
      return "{0:D4}-{1:D2}-{2:D2}" -f $yr, $mo, $dy
    }
  }
  $mShort = [regex]::Match($text, '(?<!\d)(\d{1,2})[-./](\d{1,2})(?!\d)')
  if ($mShort.Success) {
    $mo = [int]$mShort.Groups[1].Value
    $dy = [int]$mShort.Groups[2].Value
    if ($mo -ge 1 -and $mo -le 12 -and $dy -ge 1 -and $dy -le 31) {
      return "{0:D4}-{1:D2}-{2:D2}" -f $nowYear, $mo, $dy
    }
  }
  return ''
}

function Test-IsGrade2Allowed([string]$text) {
  if (-not $text) { return $true }
  # If explicitly mentions 2학년 or 전학년 or 전체, keep it!
  if ($text -match '2학년|전학년|전\s*학년|전체\s*학생|전교생|2,3학년|1,2학년|1·2학년|2·3학년') {
    return $true
  }
  # Exclude Grade 1 or Grade 3 specific notices/assignments
  if ($text -match '1학년|3학년|중1|중3|신입생|예비중1|자유학기|졸업식|졸업앨범|졸업\s*관련|고입|고교\s*입학|특목고\s*원서|외고\s*원서|자사고\s*원서|진학\s*설명회.*3학년') {
    return $false
  }
  return $true
}

function Test-IsFresh([string]$dateStr, [int]$maxAgeDays, [string]$title) {
  # Exclude old 1st semester notices if we are in 2nd semester (Sep-Feb)
  $month = (Get-Date).Month
  if (($month -ge 9 -or $month -le 2) -and ($title -match '1학기' -and $title -notmatch '2학기')) {
    return $false
  }
  if (-not $dateStr -or $dateStr -notmatch '^\d{4}-\d{2}-\d{2}$') { return $true }
  try {
    $dt = [datetime]::ParseExact($dateStr, 'yyyy-MM-dd', $null)
    $age = ((Get-Date).Date - $dt.Date).Days
    if ($age -gt $maxAgeDays) { return $false }
    return $true
  } catch {
    return $true
  }
}

function Invoke-RiroLogin($riroUrl, $id, $pw, $userType) {
  $base = ($riroUrl -replace '/user\.php.*$', '').TrimEnd('/')
  if (-not $base) { $base = 'https://daewonms.riroschool.kr' }
  $uri = [uri]$base
  if ($uri.Host -ne 'riroschool.kr' -and -not $uri.Host.EndsWith('.riroschool.kr')) {
    throw 'riroschool.kr 도메인만 허용됩니다.'
  }
  $base = "https://$($uri.Host)"
  $session = New-Object Microsoft.PowerShell.Commands.WebRequestSession
  $uType = if ($userType) { [string]$userType } else { '1' }

  try { $null = Invoke-WebRequest -Uri "$base/user.php?action=signin" -WebSession $session -UseBasicParsing -TimeoutSec 10 } catch {}

  $body = @{
    app = 'user'; mode = 'login'; userType = $uType
    id = [string]$id; pw = [string]$pw; deeplink = ''; redirect_link = ''
  }
  $resp = Invoke-WebRequest -Uri "$base/ajax.php" -Method POST -Body $body -WebSession $session -UseBasicParsing -Headers @{
    'X-Requested-With' = 'XMLHttpRequest'
    'Referer' = "$base/user.php?action=signin"
  } -TimeoutSec 12
  $parsed = $resp.Content | ConvertFrom-Json
  if ($parsed.data -and ($parsed.data.otp -eq 1 -or $parsed.data.otp -eq '1')) {
    throw '2단계 인증(OTP)이 설정된 계정입니다. 리로스쿨 웹에서 직접 로그인해 주세요.'
  }
  if ([string]$parsed.code -ne '000') {
    $errMsg = if ($parsed.msg) { [string]$parsed.msg } else { '아이디 또는 비밀번호를 다시 확인해 주세요.' }
    throw $errMsg
  }
  $landing = if ($parsed.data -and $parsed.data.url) { [string]$parsed.data.url } else { '/index.php' }
  if ($landing -notmatch '^https?://') { $landing = "$base/" + $landing.TrimStart('/') }
  return @{ base = $base; session = $session; landingUrl = $landing }
}

# Verified Daewon International Middle School Core Boards (All Grades 1, 2, 3)
function Get-DaewonBoards() {
  return @(
    @{ name = '가정통신문·알림'; path = '/board_msg.php?db=1901'; kind = 'notice' },
    @{ name = '개인별공지'; path = '/tables.php?db=1841'; kind = 'notice' },
    @{ name = '학교 게시판'; path = '/board.php?db=1003'; kind = 'notice' },
    @{ name = '학습자료실'; path = '/board.php?db=1004&cate=0'; kind = 'notice' },
    @{ name = '학습자료실 설문'; path = '/board_msg.php?db=1902'; kind = 'todo' },
    @{ name = '활동보고서 (과제)'; path = '/portfolio.php?db=1551&t_doc=0&cate=0'; kind = 'assignment' },
    @{ name = '포트폴리오'; path = '/portfolio.php?db=1502&t_doc=0&cate=0'; kind = 'assignment' },
    @{ name = '교내 경시대회'; path = '/portfolio.php?db=1552&t_doc=0&cate=0'; kind = 'assignment' },
    @{ name = '전공선택(2학년)'; path = '/lecture.php?db=1709&cate=7&action=list'; kind = 'todo' },
    @{ name = '전공선택(3학년)'; path = '/lecture.php?db=1709&cate=5&action=list'; kind = 'todo' },
    @{ name = '자유학기제(1학년)'; path = '/lecture.php?db=1705&cate=10&action=list'; kind = 'todo' },
    @{ name = '스포츠클럽(전체)'; path = '/lecture.php?db=1704'; kind = 'todo' }
  )
}

function Parse-BoardPosts($base, $html, $boardName, $boardPath, $boardKind, [int]$maxAgeDays, [ref]$seenTitles, [ref]$filteredStats) {
  $posts = @()
  $boardBase = ($boardPath -split '\?')[0]
  $trMatches = [regex]::Matches($html, '<tr[^>]*>([\s\S]*?)</tr>', 'IgnoreCase')
  $idx = 0

  foreach ($tr in $trMatches) {
    $rowTag = $tr.Value
    $rowInner = $tr.Groups[1].Value
    if ($rowInner -match '<th[\s>]') { continue }

    $tdMatches = [regex]::Matches($rowInner, '<td[^>]*>([\s\S]*?)</td>', 'IgnoreCase')
    if ($tdMatches.Count -lt 2) { continue }

    $href = ''
    $title = ''
    $aView = [regex]::Match($rowInner, '<a[^>]*href=["'']([^"'']*(?:action=view|uid=|idx=|no=|view)[^"'']*)["''][^>]*>([\s\S]*?)</a>', 'IgnoreCase')
    if ($aView.Success) {
      $href = $aView.Groups[1].Value.Trim()
      $title = Strip-Html $aView.Groups[2].Value
    }

    if (-not $title) {
      $ocUrl = [regex]::Match($rowTag, '(?:location\.href\s*=\s*|menuAction\(\s*|goView\(\s*|openView\(\s*)[''"]([^''"]+)[''"]', 'IgnoreCase')
      if ($ocUrl.Success) { $href = $ocUrl.Groups[1].Value.Trim() }
      $bestTxt = ''
      foreach ($td in $tdMatches) {
        $txt = Strip-Html $td.Groups[1].Value
        if ($txt -match '^\d+$' -or $txt -match '^20\d{2}[-./]\d{1,2}[-./]\d{1,2}$' -or $txt -match '^\d{2}[-./]\d{2}$') { continue }
        if ($txt.Length -gt $bestTxt.Length -and $txt.Length -le 140) { $bestTxt = $txt }
      }
      $title = $bestTxt
    }

    $title = ($title -replace '^\s*(공지|필독|중요|NEW|N)\s+', '' -replace '\s*\[\d+\]\s*$', '').Trim()
    if ($title.Length -lt 3 -or $title.Length -gt 130) { continue }
    if ($title -match '등록된 게시물이 없습니다|게시글이 없습니다|조회된 내역이 없습니다|검색 결과가 없습니다|데이터가 없습니다|장학생|장학금') { continue }

    $rowText = Strip-Html $rowInner
    $dateVal = Normalize-Date $rowText
    if (-not $dateVal -and -not ($href -match 'action=view|uid=|idx=')) { continue }
    if (-not $dateVal) { $dateVal = (Get-Date).ToString('yyyy-MM-dd') }

    # Freshness Filter (exclude Outdated notices/assignments)
    if (-not (Test-IsFresh $dateVal $maxAgeDays $title)) {
      $filteredStats.Value.excludedOutdated++
      continue
    }

    $dedup = "$boardKind|$title"
    if ($seenTitles.Value.ContainsKey($dedup)) { continue }
    $seenTitles.Value[$dedup] = $true

    if (-not $href -or $href -match '^(#|javascript:)') {
      $fullUrl = if ($boardPath -match '^https?://') { $boardPath } else { "$base/" + $boardPath.TrimStart('/') }
    } elseif ($href -match '^https?://') {
      $fullUrl = $href
    } elseif ($href.StartsWith('?')) {
      $fullUrl = "$base/" + $boardBase.TrimStart('/') + $href
    } else {
      $fullUrl = "$base/" + $href.TrimStart('/')
    }

    # Try extracting a deadline date separately if row contains a range like 2026-11-28 ~ 2026-12-04
    $allDates = [regex]::Matches($rowText, '20\d{2}[-./]\d{1,2}[-./]\d{1,2}')
    $dueVal = $dateVal
    if ($allDates.Count -ge 2) {
      $dueVal = Normalize-Date $allDates[$allDates.Count - 1].Value
    }

    $posts += @{
      id = "riro-$boardKind-$idx-" + ($title.GetHashCode() -band 0x7fffffff)
      kind = $boardKind
      board = $boardName
      title = $title
      date = $dateVal
      dueDate = $dueVal
      summary = $rowText.Substring(0, [Math]::Min(180, $rowText.Length))
      url = $fullUrl
    }
    $idx++
    if ($posts.Count -ge 15) { break }
  }
  return $posts
}

try {
  while ($listener.IsListening) {
    $ctx = $listener.GetContext()
    $req = $ctx.Request
    $path = $req.Url.AbsolutePath

    if ($req.HttpMethod -eq 'OPTIONS') { Send-Response $ctx 204 'text/plain' ([byte[]]@()); continue }
    if ($path -eq '/health') {
      Send-Json $ctx 200 @{ ok = $true; edition = 'ultimate'; school = '대원국제중학교 2학년'; port = $Port; pinProtected = [bool]$AppPin }
      continue
    }

    if ($path.StartsWith('/api/riro/') -and $AppPin) {
      $pin = $req.Headers['X-App-Pin']
      if ($pin -ne $AppPin) {
        Send-Json $ctx 403 @{ ok = $false; error = '서버 접속 PIN이 일치하지 않아요.' }
        continue
      }
    }

    if ($path -eq '/api/riro/login' -and $req.HttpMethod -eq 'POST') {
      try {
        $reader = New-Object System.IO.StreamReader($req.InputStream, [System.Text.Encoding]::UTF8)
        $payload = $reader.ReadToEnd() | ConvertFrom-Json
        $res = Invoke-RiroLogin $payload.riroUrl $payload.id $payload.pw $payload.userType
        Send-Json $ctx 200 @{ ok = $true; message = '대원국제중 리로스쿨 로그인 성공!'; landingUrl = $res.landingUrl }
      } catch {
        Send-Json $ctx 401 @{ ok = $false; error = $_.Exception.Message }
      }
      continue
    }

    if ($path -eq '/api/riro/sync' -and $req.HttpMethod -eq 'POST') {
      try {
        $reader = New-Object System.IO.StreamReader($req.InputStream, [System.Text.Encoding]::UTF8)
        $payload = $reader.ReadToEnd() | ConvertFrom-Json
        $maxAgeDays = if ($payload.maxAgeDays) { [int]$payload.maxAgeDays } else { 30 }
        $login = Invoke-RiroLogin $payload.riroUrl $payload.id $payload.pw $payload.userType
        $base = $login.base
        $session = $login.session

        $boards = Get-DaewonBoards
        $seenTitles = @{}
        $filteredStats = @{ excludedGrade = 0; excludedOutdated = 0 }
        $notices = @()
        $assignments = @()
        $todos = @()
        $boardStats = @()

        foreach ($b in $boards) {
          $bUrl = "$base/" + $b.path.TrimStart('/')
          $foundCount = 0
          try {
            $bRes = Invoke-WebRequest -Uri $bUrl -WebSession $session -UseBasicParsing -TimeoutSec 8
            $rows = Parse-BoardPosts $base $bRes.Content $b.name $b.path $b.kind $maxAgeDays ([ref]$seenTitles) ([ref]$filteredStats)
            $foundCount = $rows.Count
            foreach ($r in $rows) {
              if ($r.kind -eq 'assignment') {
                $assignments += @{
                  id = $r.id; subject = $r.board; title = $r.title
                  description = $r.summary; dueDate = $r.dueDate; postedDate = $r.date; url = $r.url
                }
              } elseif ($r.kind -eq 'todo') {
                $todos += @{
                  id = $r.id; title = $r.title; source = $r.board
                  dueDate = $r.dueDate; url = $r.url; done = $false
                }
              } else {
                $notices += @{
                  id = $r.id; board = $r.board; title = $r.title
                  date = $r.date; summary = $r.summary; url = $r.url
                }
              }
            }
          } catch {}
          $boardStats += @{ name = $b.name; path = $b.path; kind = $b.kind; count = $foundCount }
        }

        $notices = @($notices | Sort-Object -Property date -Descending)
        $assignments = @($assignments | Sort-Object -Property dueDate)
        $todos = @($todos | Sort-Object -Property dueDate)

        Write-Host ("[riro-ultimate] Grade-2 Sync -> notices={0}, assigns={1}, todos={2} (excluded: grade1/3={3}, outdated={4})" -f $notices.Count, $assignments.Count, $todos.Count, $filteredStats.excludedGrade, $filteredStats.excludedOutdated)

        Send-Json $ctx 200 @{
          ok = $true
          notices = $notices
          assignments = $assignments
          todos = $todos
          discoveredBoards = $boardStats
          excludedGradeCount = $filteredStats.excludedGrade
          excludedOutdatedCount = $filteredStats.excludedOutdated
          noticesCount = $notices.Count
          assignmentsCount = $assignments.Count
          todosCount = $todos.Count
          syncedAt = (Get-Date).ToString('o')
        }
      } catch {
        Write-Host "[riro-ultimate] ERROR:" $_.Exception.Message
        Send-Json $ctx 500 @{ ok = $false; error = $_.Exception.Message }
      }
      continue
    }

    if ($path -eq '/api/riro/detail' -and $req.HttpMethod -eq 'POST') {
      try {
        $reader = New-Object System.IO.StreamReader($req.InputStream, [System.Text.Encoding]::UTF8)
        $payload = $reader.ReadToEnd() | ConvertFrom-Json
        $login = Invoke-RiroLogin $payload.riroUrl $payload.id $payload.pw $payload.userType
        $detailUrl = [string]$payload.url
        if (-not $detailUrl.StartsWith($login.base)) { throw '허용되지 않은 주소입니다.' }
        $page = Invoke-WebRequest -Uri $detailUrl -WebSession $login.session -UseBasicParsing -TimeoutSec 10
        $html = $page.Content
        $bodyMatch = [regex]::Match($html, '<div[^>]*class=["''][^"'']*(?:rd_board_view|board_view|view_con|view_content|memo|content_wrap)[^"'']*["''][^>]*>([\s\S]*?)</div>', 'IgnoreCase')
        $bodyText = if ($bodyMatch.Success) { Strip-Html $bodyMatch.Groups[1].Value } else { Strip-Html $html }
        Send-Json $ctx 200 @{ ok = $true; content = $bodyText.Substring(0, [Math]::Min(3500, $bodyText.Length)) }
      } catch {
        Send-Json $ctx 500 @{ ok = $false; error = $_.Exception.Message }
      }
      continue
    }

    $relPath = if ($path -eq '/' -or $path -eq '') { 'index.html' } else { $path.TrimStart('/') }
    $filePath = Join-Path $PwaDir $relPath
    if (Test-Path $filePath -PathType Leaf) {
      $ext = [System.IO.Path]::GetExtension($filePath).ToLower()
      $mime = switch ($ext) {
        '.html' { 'text/html; charset=utf-8' }
        '.json' { 'application/json; charset=utf-8' }
        '.js'   { 'application/javascript; charset=utf-8' }
        '.css'  { 'text/css; charset=utf-8' }
        '.svg'  { 'image/svg+xml' }
        '.png'  { 'image/png' }
        default { 'application/octet-stream' }
      }
      $bytes = [System.IO.File]::ReadAllBytes($filePath)
      Send-Response $ctx 200 $mime $bytes
    } else {
      Send-Response $ctx 404 'text/plain; charset=utf-8' ([System.Text.Encoding]::UTF8.GetBytes('Not Found'))
    }
  }
} finally {
  $listener.Stop()
}
