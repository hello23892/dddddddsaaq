# 대원 투데이 Ultimate — Vercel + Supabase 표면웹 배포 가이드

이제 집 서버를 켤 필요 없이 **Vercel(무료 HTTPS 표면웹 호스팅 + Python 서버리스 API)**과 **Supabase(무료 이메일 로그인 + 클라우드 동기화)**로 전학년(1·2·3학년) 누구나 어디서나 접속할 수 있습니다!

---

## 1단계. Supabase 설정 (2분, 무료)
1. https://supabase.com/dashboard → **New Project** 생성
2. 왼쪽 **SQL Editor**에 [supabase/schema.sql](file:///C:/Users/jxhyun/.gemini/antigravity/scratch/riro-today/supabase/schema.sql) 내용을 붙여넣고 **Run** 클릭 (사용자별 데이터 테이블 + RLS 보안 정책 자동 생성)
3. **Project Settings → API**에서 아래 2가지를 복사해 둡니다:
   - **Project URL** (`https://xxxxx.supabase.co`)
   - **anon public key** (`eyJhbGci...`)

---

## 2단계. Vercel 표면웹 배포 (1분, 무료)

### 방법 A. Node.js 없이 GitHub 연동 (가장 쉬움)
1. 이 폴더(`riro-today`)를 GitHub 저장소에 올립니다.
2. https://vercel.com/new 에서 해당 저장소를 **Import** → **Deploy** 클릭!
3. 끝! 자동으로 **`https://<프로젝트명>.vercel.app`** 표면웹 HTTPS 주소가 생성됩니다.
   - [vercel.json](file:///C:/Users/jxhyun/.gemini/antigravity/scratch/riro-today/vercel.json)이 정적 PWA(`/pwa/*`)와 Python 서버리스 API(`/api/riro/*`)를 자동으로 연결합니다.

### 방법 B. Vercel CLI 원클릭 배포 (Node.js 설치 시)
```powershell
powershell -ExecutionPolicy Bypass -File .\deploy-vercel.ps1
```

---

## 3단계. 아이폰 홈 화면 추가 & Supabase 로그인
1. 발급된 `https://<앱이름>.vercel.app` 주소를 아이폰 Safari에서 열고 **공유(□↑) → 홈 화면에 추가**
2. **설정 탭**:
   - **학년(1·2·3학년) · 5대륙 반** 선택
   - **화면 테마(다크 / 라이트 / 시스템)** 선택
   - **Supabase 로그인 · 클라우드 동기화**에 Project URL & Anon Key 입력 후 회원가입/로그인
   - **대원국제중 리로스쿨 로그인** 입력 후 공지·과제 동기화 (Outdated 글 자동 제외!)
