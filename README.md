# 대원 투데이 (대원국제중학교 전용 HTML 웹앱)

**대원국제중학교(`B10` / `7134130`)** 학생을 위해 만든 **토스 다크모드 + Pretendard + 스프링 애니메이션** 기반 iOS 홈 화면용 HTML 웹앱입니다.

---

## 주요 기능 (100% 실제 대원국제중학교 데이터)

- **실시간 NEIS 연동 (데모 없음):**
  - **5대륙 반 지원:** `1~3학년` · `Asia` / `Africa` / `America` / `Europe` / `Oceania` 반 선택
  - **오늘 수업 여부 & 다음 등교일 미리보기:** 주말·공휴일에도 버튼 한 번으로 다음 등교일의 실제 대원국제중학교 급식(중식·석식)과 시간표를 바로 확인
  - **다가오는 학사일정:** NEIS 공식 학사일정 + D-Day 배지
- **대원국제중 리로스쿨 (`daewonms.riroschool.kr`) 로그인 & 과제 AI:**
  - 설정 탭에서 리로스쿨 아이디(이메일)·비밀번호 입력 및 연동
  - **Gemini API (`3.8 Flash` / `Hydrogen` / `Neon`)**로 과제 초안 자동 작성 + **최종 확인 체크박스 승인 후 복사** (자동 제출 없음)
- **아이폰 홈 화면 추가 최적화 (PWA):**
  - 전용 다크모드 앱 아이콘 (`pwa/icon.svg`), 매니페스트 (`pwa/manifest.json`), 오프라인 서비스워커 (`pwa/sw.js`), iPhone 13 mini 안전영역(노치/홈바) 완벽 대응

---

## 아이폰 13 mini 홈 화면에 추가하는 법 (1분, 평생 무료)

1. `pwa/` 폴더를 아래 무료 정적 호스팅 중 하나에 업로드합니다:
   - **Netlify Drop:** https://app.netlify.com/drop 에 `pwa` 폴더를 그대로 드래그 앤 드롭
   - **Cloudflare Pages** 또는 **GitHub Pages**
2. 발급된 `https://...` 주소를 **아이폰 Safari**로 엽니다.
3. 하단 **공유 버튼 (□↑) → 홈 화면에 추가**를 누르면 `DW` 아이콘으로 풀스크린 앱처럼 실행됩니다!

---

## PC에서 바로 테스트 실행하기 (Node.js 불필요)

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\start-preview.ps1
```
실행 후 브라우저에서 http://localhost:8088/ 로 접속하세요.
