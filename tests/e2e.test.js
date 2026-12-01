// 케어로그 종단 테스트 (Playwright)
// 실행: 서버를 모의 모드로 띄운 뒤  →  node tests/e2e.test.js
//   PORT=3456 MOCK=1 ACCESS_CODE=test1234 node server/server.js &
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const SHOTS = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
const BASE = process.env.BASE_URL || 'http://localhost:3456';
const PIN = '258047', ADMIN = '913574';
let failed = 0;
const check = (name, ok, extra = '') => { console.log(`${ok ? '✔' : '✘'} ${name}${extra ? ' · ' + extra : ''}`); if (!ok) failed++; };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1360, height: 860 } });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  p.on('console', m => { if (m.type() === 'error' && !/fonts|ERR_FAILED|401/.test(m.text())) errs.push('CONSOLE ' + m.text()); });
  await p.route('**/fonts.g*/**', r => r.abort());
  const pinPad = async (kind, digits) => { for (const k of digits) await p.click(`[data-pin=${kind}][data-k="${k}"]`); };

  // 접속 코드
  await p.goto(BASE + '/'); await p.waitForTimeout(500);
  await p.fill('#gateCode', 'test1234'); await p.click('#gateForm button'); await p.waitForTimeout(400);
  check('접속 코드 통과', !!(await p.$('[data-ob=next]')));

  // 시작하기
  await p.click('[data-ob=next]');
  await p.click('[data-ob-site=child]'); await p.fill('#obName', '해나래 돌봄센터'); await p.click('[data-ob=next]');
  const nAgree = await p.$$eval('[data-ob-agree]', a => a.length);
  for (let i = 0; i < nAgree; i++) await p.click(`[data-ob-agree="${i}"]`);
  await p.click('[data-ob=next]');
  check('PIN 6자리 요구', (await p.$$('#pinDots i')).length === 6);
  await pinPad('ob', '123456');
  check('쉬운 PIN(123456) 거절', (await p.$eval('.ob h2', e => e.textContent)).includes('정해'));
  await pinPad('ob', PIN + PIN);
  await p.waitForSelector('[data-act=tourEnd]', { timeout: 20000 });
  await p.click('[data-act=tourEnd]'); await p.waitForTimeout(200);
  const env = await p.evaluate(() => JSON.parse(localStorage.getItem('carelog.v1')));
  check('암호화 설정', env.iter === 300000 && env.pinLen === 6, `${env.alg}`);

  // 동의 미확인 대상자 → AI 차단
  await p.click('.nav-btn[data-go=record]');
  await p.fill('#recText', '민준이 점심 잘 먹고 축구함. 010-2222-3333으로 보호자 연락.');
  await p.click('[data-act=organize]'); await p.waitForTimeout(600);
  check('동의 미확인 대상자 → AI 전송 차단', await p.evaluate(() => D().audit.some(a => a.action === 'AI 전송 차단')));
  await p.click('[data-act=saveDraft][data-i="0"]').catch(() => { });

  // 해외 전송 동의 → AI 전송
  await p.fill('#recText', '하준이 오늘 친구랑 다퉈서 울었고 간식은 절반만 먹음. 서윤이는 받아쓰기 100점.');
  await p.click('[data-act=organize]'); await p.waitForTimeout(300);
  check('처음 AI 사용 때 해외 전송 동의 창', !!(await p.$('#xfYes')));
  check('동의 전에는 동의 버튼 잠김', await p.$eval('#xfYes', e => e.disabled));
  await p.click('#xfOk'); await p.click('#xfYes'); await p.waitForSelector('[data-act=saveDraft]', { timeout: 15000 }).catch(() => { });
  const sent = await p.evaluate(() => D().audit.find(a => a.action === 'AI 전송'));
  check('동의 후 가명 처리해 AI 전송', !!sent, sent && sent.detail);
  await p.click('[data-act=saveDraft][data-i="0"]'); await p.click('[data-act=saveDraft][data-i="0"]');

  // 가명 처리: 관련인·기관 이름
  const ps = await p.evaluate(() => { const subs = D().subjects; subs[0].rel = ['김영희']; return pseudonymize('하준이 엄마 김영희 씨가 행복초등학교 담임과 통화. 천안시 서북구 불당로 12', subs); });
  check('관련인 이름 가림', ps.text.includes('대상자A의 관련인') && !ps.text.includes('김영희'), ps.text);
  check('기관·주소 가림', !ps.text.includes('행복초등학교') && ps.removed.includes('주소'));

  // 대상자 등록
  await p.click('.nav-btn[data-go=subjects]');
  await p.click('[data-act=subjEdit][data-id=""]');
  await p.fill('#sbN', '홍길동'); await p.fill('#sbT', '초5'); await p.fill('#sbR', '홍판서'); await p.click('#sbOk'); await p.waitForTimeout(200);
  check('대상자 등록', await p.evaluate(() => D().subjects.length === 6 && D().subjects[5].rel[0] === '홍판서'));

  // 할 일
  await p.click('.nav-btn[data-go=today]');
  const tasks = await p.$$('[data-task]');
  check('할 일 카드', tasks.length > 0, `${tasks.length}개`);

  // 내보내기 보호
  await p.click('.nav-btn[data-go=docs]'); await p.click('[data-act=genDoc]');
  await p.click('[data-act=dlDoc]'); await p.waitForTimeout(200);
  check('내보내기 서약 전 버튼 잠김', await p.$eval('#exGo', e => e.disabled));
  await p.click('#exOk'); await p.click('#exGo'); await p.waitForTimeout(300);
  check('내려받기 목적 기록', await p.evaluate(() => D().audit.some(a => a.action === '서류 내려받기' && a.detail.includes('목적'))));

  // 복사 보호
  const copied = await p.evaluate(async () => { const ta = document.createElement('textarea'); ta.value = '김하준 보호자 010-1234-5678'; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); return navigator.clipboard.readText(); });
  check('복사 보호', !copied.includes('김하준') && !copied.includes('010-1234'), copied);

  // 관리자 PIN 분리
  await p.click('.nav-btn[data-go=security]');
  await p.click('[data-act=toggleRole]'); await p.waitForTimeout(200);
  check('관리자 PIN 만들기 창', !!(await p.$('#ap1')));
  await p.fill('#ap0', PIN); await p.fill('#ap1', PIN); await p.fill('#ap2', PIN); await p.click('#apOk'); await p.waitForTimeout(1500);
  check('잠금 PIN과 같은 관리자 PIN 거절', !(await p.evaluate(() => isAdmin())));
  await p.fill('#ap1', ADMIN); await p.fill('#ap2', ADMIN); await p.click('#apOk'); await p.waitForFunction(() => isAdmin(), null, { timeout: 15000 }).catch(() => { });
  check('관리자 PIN 생성·전환', await p.evaluate(() => isAdmin() && !!APP.data.admin));
  await p.click('[data-act=toggleRole]'); await p.waitForTimeout(200);
  await p.click('[data-act=toggleRole]'); await p.waitForTimeout(200);
  await p.fill('#rp', PIN); await p.click('#rpOk'); await p.waitForTimeout(1500);
  check('잠금 PIN으로는 관리자 전환 불가', !(await p.evaluate(() => isAdmin())));
  await p.fill('#rp', ADMIN); await p.click('#rpOk'); await p.waitForFunction(() => isAdmin(), null, { timeout: 15000 }).catch(() => { });
  check('관리자 PIN으로 전환', await p.evaluate(() => isAdmin()));

  // 위변조 검사
  await p.click('[data-act=verifyAudit]'); await p.waitForTimeout(800);
  check('열람 기록 검사 정상', (await p.$eval('.overlay h3', e => e.textContent)).includes('위변조 없음'));
  await p.click('.overlay [data-close]');
  await p.screenshot({ path: path.join(SHOTS, 'security.png'), fullPage: true });
  await p.evaluate(() => { D().audit[3].detail = '조작된 내용'; });
  await p.click('[data-act=verifyAudit]'); await p.waitForTimeout(800);
  check('조작하면 위변조 의심', (await p.$eval('.overlay h3', e => e.textContent)).includes('의심'));
  await p.click('.overlay [data-close]');
  await p.evaluate(() => { D().audit[3].detail = D().audit[3].detail; });

  // 여러 시설
  await p.click('.nav-btn[data-go=today]');
  await p.click('#facChip'); await p.waitForTimeout(200);
  await p.fill('#nfN', '햇살노인요양원'); await p.selectOption('#nfT', 'facility'); await p.click('#nfOk'); await p.waitForTimeout(400);
  check('시설 추가·전환', await p.evaluate(() => Object.keys(APP.data.fac).length === 2 && D().site === 'facility'));
  await p.click('#facChip'); await p.waitForTimeout(200); await p.click('[data-fac-go]'); await p.waitForTimeout(300);
  check('원래 시설 기록 유지', await p.evaluate(() => facName(D()) === '해나래 돌봄센터' && D().records.length > 10));

  // 연결 점검
  await p.click('.nav-btn[data-go=settings]'); await p.click('[data-act=selfTest]'); await p.waitForSelector('#stModal [data-close]', { timeout: 20000 });
  const st = await p.$$eval('#stModal tr', rs => rs.map(r => r.innerText.replace(/\s+/g, ' ').trim()));
  check('연결 점검 실행', st.length >= 5 && st.some(t => t.startsWith('✓ AI 정리')), st.find(t => t.includes('AI 정리')));
  await p.click('#stModal [data-close]');
  // 무료 시연 모드 표시와 빈 시설 AI 차단
  const mode = await p.evaluate(() => SRV.ai && SRV.ai.mode);
  if (mode === 'demo') {
    check('무료 시연 모드 표시', !!(await p.$('text=무료 시연 모드')));
    const blocked = await p.evaluate(() => { const keep = D().demo; D().demo = false; const r = aiProvider(); D().demo = keep; return r; });
    check('시연 모드에서 실제 데이터 시설은 AI 차단', blocked !== 'openrouter');
  }

  // 화면 보호
  await p.evaluate(() => privacyOn()); await p.waitForTimeout(200);
  check('화면 보호', !!(await p.$('#privacy'))); await p.click('#privacy');

  // 잠금 → 다시 열기
  await p.keyboard.press('l'); await p.waitForTimeout(500);
  const raw = await p.evaluate(() => localStorage.getItem('carelog.v1'));
  check('저장 데이터에 실명 평문 없음', !/김하준|하준|이서윤|김영희|홍길동/.test(raw));
  await pinPad('lock', PIN); await p.waitForSelector('.nav-btn', { timeout: 20000 }).catch(() => { });
  check('잠금 해제', !!(await p.$('.nav-btn')));
  check('잠금 풀면 종사자로 시작', !(await p.evaluate(() => isAdmin())));
  check('시설 2곳 유지', await p.evaluate(() => Object.keys(APP.data.fac).length === 2));

  // 새 기기
  const m = await b.newPage({ viewport: { width: 390, height: 844 } });
  await m.goto(BASE + '/'); await m.waitForTimeout(500);
  check('새 기기에서 접속 코드 다시 요구', !!(await m.$('#gateCode')));

  if (errs.length) { console.log(errs.join('\n')); failed += errs.length; }
  console.log(failed ? `실패 ${failed}건` : '모두 통과');
  await b.close();
  process.exit(failed ? 1 : 0);
})();
