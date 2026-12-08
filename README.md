# 하루담 1.6.0 — PC·안드로이드 웹앱(PWA)

일기 · 가계부 · 일정 · 남은 시간 · 메모·알바를 한 달력에 담는 개인 기록 앱입니다.

- **구글 계정 로그인**으로 PC와 휴대폰을 같은 ID로 동기화 (Supabase)
- **구글 캘린더 양방향 연동** (하루담 일정 ↔ 구글 캘린더)
- 기기에 먼저 저장(오프라인 사용 가능), 앱 설치형 웹앱(PWA)

설치·설정 순서는 **`설치가이드.md`** 를 보세요.

## 폴더 구성
| 경로 | 내용 |
|---|---|
| `index.html`, `css/`, `js/`, `icons/`, `sw.js`, `manifest.webmanifest` | 앱 (GitHub Pages에 그대로 올림) |
| `cloud-config.json` | 서버 주소·공개 키 설정 (설치 가이드 6단계) |
| `supabase/schema.sql` | 데이터베이스 (SQL Editor에서 실행) |
| `supabase/functions/harudam-google/index.ts` | 구글 캘린더 토큰 서버 함수 |

제작사 D&I Science · 제작자 inSun-K
