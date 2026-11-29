# ThinkPad X220 서버 + Tailscale Funnel 표면웹 배포 가이드

Node.js 설치 없이 **리눅스 기본 Python 3**만으로 X220에서 24시간 초경량(메모리 ~15MB) 실행하고, **Tailscale Funnel**로 무료 HTTPS 표면웹 주소(`https://<x220>.<tailnet>.ts.net`)를 열어 iPhone 13 mini 홈 화면에 바로 추가할 수 있습니다.

---

## 1단계. Tailscale 관리 콘솔에서 HTTPS + Funnel 켜기 (1회)
1. https://login.tailscale.com/admin/dns 접속
2. **MagicDNS** 활성화
3. **HTTPS Certificates** 활성화
4. **Access Controls**에서 본인 X220 기기에 `funnel` 허용 (처음 `tailscale funnel` 실행 시 터미널에 뜨는 링크를 눌러 원클릭으로 켤 수도 있습니다!)

---

## 2단계. 프로젝트 폴더를 X220 서버로 복사
현재 Windows PC에서 PowerShell로 X220에 바로 복사할 수 있습니다 (`사용자명`과 `X220_IP`만 변경):

```powershell
scp -r "C:\Users\jxhyun\.gemini\antigravity\scratch\riro-today" 사용자명@X220_IP:~/riro-today
```

---

## 3단계. X220에서 원클릭 설치 실행
X220에 SSH 접속 후 아래 명령 한 줄만 실행하세요:

```bash
cd ~/riro-today
chmod +x x220-server/setup-x220.sh
APP_PIN=1234 bash x220-server/setup-x220.sh
```
> **보안 팁:** 표면웹에 공개되므로 `APP_PIN=원하는숫자`를 설정해 두는 걸 추천합니다! (설정했다면 아이폰 앱의 **설정 → 서버 접속 PIN**에 같은 숫자를 한 번만 입력하면 됩니다. X220 서버 자체도 `riroschool.kr` 이외의 도메인 요청은 원천 차단합니다.)

설치가 끝나면 터미널에 아래와 같은 **표면웹 HTTPS 주소**가 출력됩니다:
```text
https://x220.tailXXXXX.ts.net/
```

---

## 4단계. iPhone 13 mini 홈 화면에 추가
1. 아이폰 Safari에서 위 `https://x220.tailXXXXX.ts.net/` 주소를 엽니다. (LTE/5G/학교 와이파이 어디서나 Tailscale 앱 없이도 접속 가능!)
2. 하단 **공유 (□↑) → 홈 화면에 추가**를 누릅니다.
3. 앱이 자동으로 자기 자신의 주소(`https://x220.tailXXXXX.ts.net`)를 브릿지로 인식하므로, 설정 탭에서 학년/반·Gemini 키·대원국제중 리로스쿨 로그인만 입력하면 바로 완료됩니다!

---

## 자주 쓰는 관리 명령 (X220)
* 서버 상태 확인: `sudo systemctl status daewon-today`
* 실시간 로그 보기: `journalctl -u daewon-today -f`
* Funnel 공개 중지(비공개 전환): `sudo tailscale funnel --bg off`
* Tailscale 내부망(VPN 접속 기기만)으로 바꾸고 싶을 때: `sudo tailscale serve --bg 8088`
