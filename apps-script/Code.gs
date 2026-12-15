/**
 * 스크린 파크골프 상담 접수 + 관리자 API — Google Apps Script 웹앱
 *
 * - 홈페이지 상담 폼이 보낸 신청을 저장하고, 새 신청마다 알림 메일을 보냅니다.
 * - 관리자 페이지(admin.html)가 비밀번호로 로그인해 신청 목록 조회·상태 변경·메모·삭제를 합니다.
 * - 저장소는 스크립트가 처음 실행될 때 자동으로 만드는 구글 시트입니다. 직접 열어 볼 필요는 없습니다.
 *
 * 배포 방법은 같은 폴더의 README.md를 보세요.
 * 관리자 비밀번호는 이 파일이 아니라 [프로젝트 설정 → 스크립트 속성]의 ADMIN_PASSWORD에 넣습니다.
 */

// ── 설정 ─────────────────────────────────────────
const NOTIFY_EMAIL = 'screenparkgolf70@gmail.com'; // 새 신청 알림 받을 주소(쉼표로 여러 개)
const ADMIN_URL = 'https://hostbank7.github.io/screen-parkgolf/admin.html';
const SHEET_NAME = '상담접수';
const STATUSES = ['신규', '연락완료', '견적발송', '계약', '보류'];
// ────────────────────────────────────────────────

const HEADERS = ['ID', '접수일시', '이름', '연락처', '희망지역', '공간유형', '문의내용', '경로', '페이지', '처리상태', '메모', '수정일시'];
const KEYS = ['id', 'time', 'name', 'tel', 'region', 'type', 'msg', 'source', 'page', 'status', 'memo', 'updated'];
const MAX_LEN = 2000;
const SESSION_SEC = 6 * 60 * 60;   // 로그인 유지 6시간
const MAX_FAILS = 10;              // 10분 동안 비밀번호 10회 틀리면 잠금

function doPost(e) {
  let d;
  try {
    d = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return json_({ ok: false, error: 'bad_request' });
  }
  try {
    switch (d.action || 'submit') {
      case 'submit': return json_(submit_(d));
      case 'login': return json_(login_(d));
      case 'list': return json_(auth_(d) || list_());
      case 'update': return json_(auth_(d) || update_(d));
      case 'delete': return json_(auth_(d) || remove_(d));
      case 'logout': CacheService.getScriptCache().remove('s_' + d.token); return json_({ ok: true });
      default: return json_({ ok: false, error: 'unknown_action' });
    }
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: 'server' });
  }
}

function doGet() {
  return json_({ ok: true, service: 'screen-parkgolf-inquiry' });
}

// 편집기에서 한 번 실행: 저장용 시트를 만들고 권한을 승인합니다.
function setup() {
  const sh = sheet_();
  console.log('저장 시트: ' + sh.getParent().getUrl());
  if (!PropertiesService.getScriptProperties().getProperty('ADMIN_PASSWORD')) {
    console.warn('관리자 비밀번호가 없습니다. 프로젝트 설정 → 스크립트 속성에 ADMIN_PASSWORD를 추가하세요.');
  }
}

// 편집기에서 실행: 알림 메일이 오는지 시험합니다.
function testMail() {
  MailApp.sendEmail(NOTIFY_EMAIL, '[스크린 파크골프] 알림 메일 시험', '이 메일이 보이면 새 상담 알림이 정상적으로 옵니다.\n\n관리자 페이지: ' + ADMIN_URL);
}

// ── 상담 접수 ────────────────────────────────────
function submit_(d) {
  if (d.website) return { ok: true }; // 스팸 봇(숨은 칸을 채움)은 저장하지 않음
  const name = clean_(d['이름']);
  const tel = clean_(d['연락처']);
  if (!name || tel.replace(/\D/g, '').length < 9) return { ok: false, error: 'invalid' };

  const now = new Date();
  const row = [
    Utilities.getUuid(), now, name, tel,
    clean_(d['희망지역']), clean_(d['공간유형']), clean_(d['문의내용']),
    clean_(d['경로']), clean_(d['페이지']), '신규', '', now
  ];
  withLock_(function () { sheet_().appendRow(row); });

  if (NOTIFY_EMAIL) {
    try {
      const lines = [
        '이름: ' + name,
        '연락처: ' + tel,
        '희망지역: ' + (row[4] || '-'),
        '공간유형: ' + (row[5] || '-'),
        '문의내용:\n' + (row[6] || '-'),
        '',
        '경로: ' + (row[7] || '-'),
        '접수: ' + Utilities.formatDate(now, 'Asia/Seoul', 'yyyy-MM-dd HH:mm'),
        '',
        '관리자 페이지에서 확인: ' + ADMIN_URL
      ];
      MailApp.sendEmail({ to: NOTIFY_EMAIL, subject: '[스크린 파크골프] 새 상담 신청 — ' + name + ' (' + tel + ')', body: lines.join('\n') });
    } catch (mailErr) {
      console.error('알림 메일 실패: ' + mailErr); // 메일이 실패해도 접수는 성공
    }
  }
  return { ok: true };
}

// ── 관리자 ──────────────────────────────────────
function login_(d) {
  const pw = PropertiesService.getScriptProperties().getProperty('ADMIN_PASSWORD');
  if (!pw) return { ok: false, error: 'no_password' };

  const cache = CacheService.getScriptCache();
  const fails = Number(cache.get('fails') || 0);
  if (fails >= MAX_FAILS) return { ok: false, error: 'locked' };

  if (String(d.password || '') !== pw) {
    cache.put('fails', String(fails + 1), 600);
    Utilities.sleep(800);
    return { ok: false, error: 'wrong_password' };
  }
  cache.remove('fails');
  const token = Utilities.getUuid() + Utilities.getUuid();
  cache.put('s_' + token, '1', SESSION_SEC);
  return { ok: true, token: token, statuses: STATUSES };
}

function auth_(d) {
  if (!d.token || !CacheService.getScriptCache().get('s_' + d.token)) return { ok: false, error: 'auth' };
  return null;
}

function list_() {
  const sh = sheet_();
  const n = sh.getLastRow() - 1;
  if (n < 1) return { ok: true, rows: [], statuses: STATUSES };
  const vals = sh.getRange(2, 1, n, HEADERS.length).getValues();
  const rows = vals.filter(function (r) { return r[0]; }).map(function (r) {
    const o = {};
    KEYS.forEach(function (k, i) {
      const v = r[i];
      o[k] = v instanceof Date ? v.toISOString() : String(v == null ? '' : v);
    });
    return o;
  }).reverse();
  return { ok: true, rows: rows, statuses: STATUSES };
}

function update_(d) {
  return withLock_(function () {
    const sh = sheet_();
    const r = rowOf_(sh, d.id);
    if (!r) return { ok: false, error: 'not_found' };
    if (d.status != null) {
      if (STATUSES.indexOf(d.status) < 0) return { ok: false, error: 'bad_status' };
      sh.getRange(r, 10).setValue(d.status);
    }
    if (d.memo != null) sh.getRange(r, 11).setValue(clean_(d.memo));
    sh.getRange(r, 12).setValue(new Date());
    return { ok: true };
  });
}

function remove_(d) {
  return withLock_(function () {
    const sh = sheet_();
    const r = rowOf_(sh, d.id);
    if (!r) return { ok: false, error: 'not_found' };
    sh.deleteRow(r);
    return { ok: true };
  });
}

// ── 내부 도구 ────────────────────────────────────
function sheet_() {
  const props = PropertiesService.getScriptProperties();
  let ss = null;
  const id = props.getProperty('SPREADSHEET_ID');
  if (id) {
    try { ss = SpreadsheetApp.openById(id); } catch (e) { ss = null; }
  }
  if (!ss) {
    ss = SpreadsheetApp.getActiveSpreadsheet() || SpreadsheetApp.create('스크린 파크골프 상담접수 (관리자 페이지 저장소)');
    props.setProperty('SPREADSHEET_ID', ss.getId());
  }
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.appendRow(HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold').setBackground('#0d3a2b').setFontColor('#f7f3ea');
    sh.getRange('B:B').setNumberFormat('yyyy-mm-dd hh:mm');
    sh.getRange('L:L').setNumberFormat('yyyy-mm-dd hh:mm');
    sh.getRange('D:D').setNumberFormat('@');
  }
  return sh;
}

function rowOf_(sh, id) {
  if (!id) return 0;
  const n = sh.getLastRow() - 1;
  if (n < 1) return 0;
  const ids = sh.getRange(2, 1, n, 1).getValues();
  for (let i = 0; i < ids.length; i++) if (ids[i][0] === id) return i + 2;
  return 0;
}

function withLock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try { return fn(); } finally { lock.releaseLock(); }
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
