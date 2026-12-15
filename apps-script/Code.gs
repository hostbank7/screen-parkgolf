/**
 * 스크린 파크골프 상담 접수 — Google Apps Script 웹앱
 *
 * 랜딩 페이지의 상담 폼이 이 웹앱으로 JSON을 POST하면
 * 연결된 구글 시트의 '상담접수' 탭에 한 줄씩 쌓고, 설정한 경우 알림 메일을 보냅니다.
 * 배포 방법은 같은 폴더의 README.md를 참고하세요.
 */

// ── 설정 ─────────────────────────────────────────
// 새 상담이 들어올 때 알림을 받을 메일 주소. 여러 개는 쉼표로 구분. 비워 두면 메일을 보내지 않습니다.
const NOTIFY_EMAIL = '';
const SHEET_NAME = '상담접수';
const HEADERS = ['접수일시', '이름', '연락처', '희망지역', '공간유형', '문의내용', '경로', '페이지', '처리상태', '메모'];
const MAX_LEN = 2000; // 항목별 최대 글자 수
// ────────────────────────────────────────────────

function doPost(e) {
  try {
    const d = JSON.parse((e && e.postData && e.postData.contents) || '{}');

    // 스팸 봇 차단(사람에게는 보이지 않는 칸이 채워져 있으면 저장하지 않고 성공처럼 응답)
    if (d.website) return json_({ ok: true });

    const name = clean_(d['이름']);
    const tel = clean_(d['연락처']);
    if (!name || tel.replace(/\D/g, '').length < 9) {
      return json_({ ok: false, error: 'invalid' });
    }

    const row = [
      new Date(),
      name,
      tel,
      clean_(d['희망지역']),
      clean_(d['공간유형']),
      clean_(d['문의내용']),
      clean_(d['경로']),
      clean_(d['페이지']),
      '신규',
      ''
    ];

    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      sheet_().appendRow(row);
    } finally {
      lock.releaseLock();
    }

    if (NOTIFY_EMAIL) {
      try {
        MailApp.sendEmail({
          to: NOTIFY_EMAIL,
          subject: '[스크린 파크골프] 새 상담 신청 — ' + name,
          body: HEADERS.slice(1, 8).map(function (h, i) { return h + ': ' + (row[i + 1] || '-'); }).join('\n')
            + '\n\n시트: ' + SpreadsheetApp.getActiveSpreadsheet().getUrl()
        });
      } catch (mailErr) {
        console.error('알림 메일 실패: ' + mailErr); // 메일이 실패해도 접수는 성공으로 처리
      }
    }

    return json_({ ok: true });
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: 'server' });
  }
}

// 브라우저로 웹앱 URL을 열었을 때 동작 확인용
function doGet() {
  return json_({ ok: true, service: 'screen-parkgolf-inquiry' });
}

// 편집기에서 한 번 실행해 시트 생성과 권한 승인을 미리 해 두는 함수
function setup() {
  sheet_();
}

function sheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.appendRow(HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold').setBackground('#0d3a2b').setFontColor('#f7f3ea');
    sh.getRange('A:A').setNumberFormat('yyyy-mm-dd hh:mm');
    sh.getRange('C:C').setNumberFormat('@');
    sh.setColumnWidth(6, 360);
    const status = SpreadsheetApp.newDataValidation().requireValueInList(['신규', '연락완료', '견적발송', '계약', '보류'], true).build();
    sh.getRange('I2:I').setDataValidation(status);
  }
  return sh;
}

// 시트 수식 주입 방지 및 길이 제한
function clean_(v) {
  let s = String(v == null ? '' : v).trim().slice(0, MAX_LEN);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
