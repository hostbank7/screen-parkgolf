# 스크린 파크골프 창업·도입 대모집

스크린 파크골프 기계 판매·창업 상담용 홈페이지와 상담 관리자 페이지입니다.

- 홈페이지: https://hostbank7.github.io/screen-parkgolf/
- 관리자 페이지: https://hostbank7.github.io/screen-parkgolf/admin.html

## 파일

| 파일 | 내용 |
| --- | --- |
| `index.html` | 홈페이지. 가격·할부 안내, 비용 계산기, 도입 공간, 비전, 상담 신청 폼, FAQ |
| `admin.html` | 상담 관리자 페이지. 비밀번호 로그인 후 신청 확인, 처리상태·메모, 삭제, CSV 내려받기 |
| `config.js` | 상담 접수 서버(Google Apps Script) 주소. 두 페이지가 함께 씀 |
| `apps-script/` | 접수 서버 코드(`Code.gs`)와 설정 방법(`README.md`) |

## 상담 접수 흐름

홈페이지 신청 → Google Apps Script에 저장 → `screenparkgolf70@gmail.com`으로 알림 메일 → 관리자 페이지에서 확인·관리

처음 설정 방법은 [apps-script/README.md](apps-script/README.md)를 보세요. `config.js`가 비어 있으면 홈페이지는 신청 내용을 화면에 보여 주고 복사만 할 수 있습니다(자동 전송 안 됨).

## 홈페이지 설정

`index.html` 아래쪽 스크립트의 `CONFIG`:

- `phone`: 상담 섹션 전화번호
- `email`: 상담 섹션 이메일. 상담을 홈페이지로만 받기 위해 비워 둠
- `biz`: 푸터 사업자 정보

## 알아둘 점

- 총판 공급가와 판매 수수료 같은 내부 정보는 페이지에 넣지 않았습니다.
- 할부 개월 수, 부가세 포함 여부, 금융·대출 심사 조건은 "상담 시 상세 안내"로 표기했습니다.
- 저장소가 공개이므로 관리자 비밀번호는 코드에 넣지 않고 Apps Script의 스크립트 속성에만 둡니다.
