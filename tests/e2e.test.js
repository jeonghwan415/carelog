const { chromium } = require('playwright');
require('fs').mkdirSync(require('path').join(__dirname, 'shots'), { recursive: true });
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1360, height: 860 }, deviceScaleFactor: 2 });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://localhost:3456' });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  p.on('console', m => { if (m.type() === 'error' && !/fonts|ERR_FAILED|401/.test(m.text())) errs.push('CONSOLE ' + m.text()); });
  const log = (...a) => console.log('✔', ...a);
  await p.goto('http://localhost:3456/'); await p.waitForTimeout(500);
  await p.fill('#gateCode', 'test1234'); await p.click('#gateForm button'); await p.waitForTimeout(400); log('접속 코드 통과');
  await p.click('[data-ob=next]');
  await p.screenshot({ path: __dirname + '/shots/01_site.png' });
  await p.click('[data-ob-site=child]'); await p.fill('#obName', '해나래 돌봄센터'); await p.click('[data-ob=next]');
  for (let i = 0; i < 5; i++) await p.click(`[data-ob-agree="${i}"]`);
  await p.screenshot({ path: __dirname + '/shots/02_principles.png' });
  await p.click('[data-ob=next]');
  for (const k of '1234') await p.click(`[data-pin=ob][data-k="${k}"]`);
  const weak = await p.$eval('.ob h2', e => e.textContent); log('쉬운 PIN 거절:', weak.includes('정해'));
  for (const k of '25802580') await p.click(`[data-pin=ob][data-k="${k}"]`);
  await p.waitForTimeout(1500);
  await p.screenshot({ path: __dirname + '/shots/03_tour.png' });
  await p.click('[data-act=tourEnd]'); await p.waitForTimeout(200);
  await p.screenshot({ path: __dirname + '/shots/04_today.png' });
  // record with consent-unknown subject (정민준 = s5)
  await p.click('.nav-btn[data-go=record]');
  await p.click('[data-act=quick] >> nth=0');
  await p.fill('#recText', '민준이 점심 잘 먹고 축구함. 010-2222-3333으로 보호자 연락.');
  await p.click('[data-act=organize]'); await p.waitForTimeout(600);
  const blocked = await p.evaluate(() => D().audit.some(a => a.action === 'AI 전송 차단')); log('동의 미확인 → AI 전송 차단:', blocked);
  await p.click('[data-act=saveDraft][data-i="0"]').catch(() => {});
  await p.fill('#recText', '하준이 오늘 친구랑 다퉈서 울었고 간식은 절반만 먹음. 서윤이는 받아쓰기 100점.');
  await p.waitForTimeout(100);
  await p.screenshot({ path: __dirname + '/shots/05_record.png' });
  await p.click('[data-act=organize]'); await p.waitForTimeout(800);
  const sent = await p.evaluate(() => D().audit.find(a => a.action === 'AI 전송')); log('동의 확인 대상자 → AI 전송(가명):', !!sent, sent && sent.detail);
  await p.screenshot({ path: __dirname + '/shots/06_drafts.png' });
  await p.click('[data-act=saveDraft][data-i="0"]'); await p.click('[data-act=saveDraft][data-i="0"]');
  // subject register
  await p.click('.nav-btn[data-go=subjects]');
  await p.click('[data-act=subjEdit][data-id=""]');
  await p.fill('#sbN', '홍길동'); await p.fill('#sbT', '초5'); await p.click('#sbOk'); await p.waitForTimeout(200);
  const cnt = await p.evaluate(() => D().subjects.length); log('대상자 등록 →', cnt, '명');
  await p.click('.subj-card >> nth=0');
  await p.screenshot({ path: __dirname + '/shots/07_subjects.png' });
  // tasks
  await p.click('.nav-btn[data-go=today]');
  const tasks = await p.$$('[data-task]'); log('할 일 개수:', tasks.length);
  if (tasks.length) { await tasks[0].click(); await p.waitForTimeout(400); }
  // docs export guard
  await p.click('.nav-btn[data-go=docs]'); await p.click('[data-act=genDoc]');
  await p.click('[data-act=dlDoc]'); await p.waitForTimeout(200);
  const disabled = await p.$eval('#exGo', e => e.disabled); log('내보내기 동의 전 버튼 잠김:', disabled);
  await p.screenshot({ path: __dirname + '/shots/08_export_guard.png' });
  await p.click('#exOk'); await p.click('#exGo'); await p.waitForTimeout(300);
  const ex = await p.evaluate(() => D().audit.find(a => a.action === '서류 내려받기')); log('내려받기 목적 기록:', ex && ex.detail);
  // copy protection
  const copied = await p.evaluate(async () => { const ta = document.createElement('textarea'); ta.value = '김하준 보호자 010-1234-5678'; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); return navigator.clipboard.readText(); });
  log('복사 보호 결과:', copied);
  // security
  await p.click('.nav-btn[data-go=security]');
  await p.click('[data-act=toggleRole]'); await p.fill('#rp', '2580'); await p.click('#rpOk'); await p.waitForTimeout(1200);
  await p.click('[data-act=verifyAudit]'); await p.waitForTimeout(800);
  const vt = await p.$eval('.overlay h3', e => e.textContent); log('열람 기록 위변조 검사:', vt.trim());
  await p.screenshot({ path: __dirname + '/shots/09_verify.png' });
  await p.click('.overlay [data-close]');
  await p.screenshot({ path: __dirname + '/shots/10_security.png', fullPage: true });
  // tamper test
  await p.evaluate(() => { D().audit[3].detail = '조작된 내용'; });
  await p.click('[data-act=verifyAudit]'); await p.waitForTimeout(800);
  log('조작 후 검사:', (await p.$eval('.overlay h3', e => e.textContent)).trim());
  await p.click('.overlay [data-close]');
  // facility switch
  await p.click('.nav-btn[data-go=today]');
  await p.click('#facChip'); await p.waitForTimeout(200);
  await p.fill('#nfN', '햇살노인요양원'); await p.selectOption('#nfT', 'facility'); await p.click('#nfOk'); await p.waitForTimeout(400);
  const f1 = await p.evaluate(() => ({ n: Object.keys(APP.data.fac).length, name: facName(D()), site: D().site, subs: D().subjects.map(s => s.tag).join(',') }));
  log('시설 추가·전환:', JSON.stringify(f1));
  await p.screenshot({ path: __dirname + '/shots/12_facility.png' });
  await p.click('#facChip'); await p.waitForTimeout(200);
  await p.click('[data-fac-go]'); await p.waitForTimeout(300);
  const f2 = await p.evaluate(() => ({ name: facName(D()), recs: D().records.length }));
  log('원래 시설로 돌아옴(기록 분리 유지):', JSON.stringify(f2));
  // privacy screen
  await p.evaluate(() => privacyOn()); await p.waitForTimeout(200);
  await p.screenshot({ path: __dirname + '/shots/11_privacy.png' });
  await p.click('#privacy');
  // lock
  await p.keyboard.press('l'); await p.waitForTimeout(500);
  const enc = await p.evaluate(() => localStorage.getItem('carelog.v1'));
  log('저장 데이터에 실명 평문 없음:', !/김하준|하준|이서윤/.test(enc), '/ 길이', enc.length);
  for (const k of '2580') await p.click(`[data-pin=lock][data-k="${k}"]`); await p.waitForTimeout(1500);
  log('잠금 해제:', !!(await p.$('.nav-btn')));
  log('잠금 후에도 시설 2곳 유지:', await p.evaluate(() => Object.keys(APP.data.fac).length));
  // mobile
  const m = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await m.goto('http://localhost:3456/'); await m.waitForTimeout(500);
  log('새 기기에서 접속 코드 다시 요구:', !!(await m.$('#gateCode')));
  console.log(errs.join('\n') || '오류 없음'); await b.close();
})();
