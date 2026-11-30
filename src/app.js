/* =========================================================
   케어로그 — app (state, 잠금, 온보딩, 화면)
   ========================================================= */
const APP = {
  data: null, key: null, salt: null, memOnly: !CRYPTO_OK, memPin: null,
  view: 'today', caps: {}, drafts: [], recText: '', recSubj: null, aiBusy: false,
  listening: false, unmasked: {}, selSubj: null, subjCat: '전체',
  docType: null, docRange: 'month', docSubj: 'all', docMask: true, docOut: '', docBusy: false,
  todayRange: 'today', lastAct: Date.now(), tour: -1, pinFails: 0, pinWaitUntil: 0,
  docTab: 'make', docDir: '', docView: 'preview', libFilter: 'all', libQ: '', aiProv: ''
};
/* ---------- 서버 버전 연결 (OpenRouter · ElevenLabs) ---------- */
const SRV = { checked: false, on: false, gate: false, authed: false, ai: null, tts: null };
async function checkServer() {
  try {
    const r = await fetch('/api/status', { cache: 'no-store', credentials: 'same-origin' });
    if (!r.ok) throw 0;
    const j = await r.json();
    if (!j || j.server !== true) throw 0;
    Object.assign(SRV, j, { on: true });
  } catch (e) { SRV.on = false; }
  SRV.checked = true;
}
function aiProvider() {
  if (!D() || !D().settings.ai) return null;
  const pref = D().settings.aiPref || 'auto';
  const demoBlocked = SRV.ai && SRV.ai.mode === 'demo' && D().demo === false; // 무료 시연 모드는 가상 데이터 시설에서만
  if ((pref === 'auto' || pref === 'openrouter') && SRV.on && SRV.ai && SRV.authed && !demoBlocked) return 'openrouter';
  if ((pref === 'auto' || pref === 'claude') && APP.caps.sample) return 'claude';
  return null;
}
const PROV_NAME = { openrouter: 'OpenRouter', claude: 'Claude', elevenlabs: 'ElevenLabs' };
async function aiAsk(task, prompt) {
  const p = aiProvider();
  if (p === 'openrouter') {
    const r = await fetch('/api/ai', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ task, prompt }) });
    if (r.status === 401) { SRV.authed = false; throw { code: 'auth' }; }
    if (!r.ok) throw { code: 'http_' + r.status };
    const j = await r.json();
    return { text: j.text || '', provider: SRV.ai.provider === 'mock' ? 'OpenRouter(모의)' : 'OpenRouter' };
  }
  if (p === 'claude') { const r = await APP.caps.sample(prompt, { modelTier: task === 'polish' ? 'default' : 'quick' }); return { text: r.text || '', provider: 'Claude' }; }
  throw { code: 'none' };
}
function voiceProvider() {
  if (!D()) return null;
  const pref = D().settings.voicePref || 'auto';
  if ((pref === 'auto' || pref === 'elevenlabs') && SRV.on && SRV.tts && SRV.authed) return 'elevenlabs';
  if ((pref === 'auto' || pref === 'claude') && APP.caps.tts) return 'claude';
  return null;
}
/* ---------- 해외(국외) 전송 고지·동의 ---------- */
function ensureXfer(kind) {
  if (APP.data && APP.data.xfer && APP.data.xfer.ok) return Promise.resolve(true);
  return new Promise(resolve => {
    const m = modal(`<h3>해외 AI 서비스로 보내도 될까요?</h3>
      <p style="font-size:14px">AI 정리·문장 다듬기·목소리 기능은 <b>해외(미국 등)에 서버가 있는 서비스</b>를 거쳐요. 보내기 전에 실명은 "대상자A"로, 전화·주민번호·주소는 지워요.</p>
      <table class="log" style="margin:8px 0"><thead><tr><th>서비스</th><th>쓰는 곳</th><th>보내는 것</th></tr></thead><tbody>
        <tr><td>OpenRouter와 연결된 AI 모델 회사</td><td>AI 정리·다듬기 (서버 버전)</td><td>가명 처리된 기록 문장</td></tr>
        <tr><td>Anthropic (Claude)</td><td>AI 정리·목소리 (Claude 앱 버전)</td><td>가명 처리된 기록 문장</td></tr>
        <tr><td>ElevenLabs</td><td>보리 목소리 (서버 버전)</td><td>안내 문장, 이름을 가린 인수인계</td></tr></tbody></table>
      <div class="alert-box yellow"><div>가명 처리를 해도 건강·가정사 같은 내용은 그대로 가요. 실제 이용자 기록에 쓰려면 기관이 <b>국외 이전 사항(받는 곳·나라·목적·보관 기간)</b>을 알리고 동의를 받아야 해요. 거부하면 모든 정리를 이 기기 안에서만 해요.</div></div>
      ${SRV.ai && SRV.ai.mode === 'demo' ? '<div class="alert-box red"><div><b>지금은 무료 시연 모드예요</b>무료 AI 모델 회사는 보낸 문장을 기록하거나 학습에 쓸 수 있어요. 가상 데이터만 넣어 주세요. 실제 기록은 운영 모드(학습 금지 유료 모델)에서만 써야 해요.</div></div>' : ''}
      <label style="display:flex;gap:8px;align-items:flex-start;font-size:13.5px;margin:10px 0"><input type="checkbox" id="xfOk" style="margin-top:3px;accent-color:var(--shiba)"><span>위 내용을 확인했고, 기관 절차에 따라 이용자(보호자)에게 알리고 동의를 받았거나 가상 데이터로만 쓰고 있어요.</span></label>
      <div class="btns" style="justify-content:flex-end"><button class="btn sec" id="xfNo">보내지 않을래요</button><button class="btn pri" id="xfYes" disabled>동의하고 사용</button></div>`);
    let done = false; const fin = v => { if (done) return; done = true; m.close(); resolve(v); };
    $('#xfOk', m.el).onchange = e => { $('#xfYes', m.el).disabled = !e.target.checked; };
    $('#xfYes', m.el).onclick = () => { APP.data.xfer = { ok: true, at: new Date().toISOString() }; audit('해외 전송 동의', `${kind} · 가명 처리 문장만`); persist(); fin(true); render(); };
    $('#xfNo', m.el).onclick = () => { audit('해외 전송 거부', kind); D().settings.ai = false; persist(); fin(false); toast('해외로 보내지 않고 이 기기 안에서만 정리할게요'); render(); };
    m.el.addEventListener('click', e => { if (e.target === m.el) fin(false); });
  });
}
let curAudio = null;
async function voiceSpeak(text) {
  text = String(text).replace(/\*/g, '').slice(0, 590);
  const p = voiceProvider();
  if (p && !(await ensureXfer('목소리'))) return;
  if (p === 'elevenlabs') {
    try {
      const r = await fetch('/api/tts', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) });
      if (r.status === 204) { toast('모의 모드라 소리 없이 넘어갔어요'); return; }
      if (!r.ok) throw 0;
      const url = URL.createObjectURL(await r.blob());
      if (curAudio) curAudio.pause();
      curAudio = new Audio(url); curAudio.onended = () => URL.revokeObjectURL(url);
      await curAudio.play(); return;
    } catch (e) { if (!APP.caps.tts) { toast('음성을 재생하지 못했어요'); return; } }
  }
  if (APP.caps.tts) APP.caps.tts.speak(text, { voice: 'airy' }).catch(() => { });
}
function showGateLater() { toast('접속이 만료됐어요. 이번엔 기기 안 규칙으로 정리했어요'); }
function showGate(msg) {
  const root = $('#gate'); root.className = 'full'; root.classList.remove('hidden');
  root.innerHTML = `<div class="ob lockbox">${shiba('normal', 84)}<h2 class="jua">케어로그 접속 코드</h2>
    <p style="color:var(--ink3);font-size:13.5px;margin:4px 0 14px">기관에서 받은 접속 코드를 넣어 주세요. 코드가 있어야 AI와 음성 기능이 열려요.</p>
    <form id="gateForm"><input class="inp" id="gateCode" type="password" autocomplete="off" placeholder="접속 코드" style="text-align:center">
    ${msg ? `<p style="color:var(--red);font-size:13px;margin:8px 0 0">${esc(msg)}</p>` : ''}
    <button class="btn pri" style="width:100%;margin-top:12px">들어가기</button></form>
    <button class="btn sec sm" style="margin-top:12px" data-act="gateSkip">AI·음성 없이 쓰기</button></div>`;
  $('#gateForm').addEventListener('submit', async e => {
    e.preventDefault();
    try {
      const r = await fetch('/api/login', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: $('#gateCode').value }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { showGate(j.error || '접속 코드가 맞지 않아요'); $('#gateCode').classList.add('shake'); return; }
      SRV.authed = true; startLocal();
    } catch (err) { showGate('서버에 연결하지 못했어요'); }
  });
  setTimeout(() => { const c = $('#gateCode'); if (c) c.focus(); }, 30);
}
const D = () => (APP.data && APP.data.fac ? APP.data.fac[APP.data.cur] : null);
/* ---------- 여러 시설: 저장소 = { v:2, cur, fac:{ id: 시설 데이터 } } ---------- */
function wrapRoot(fd, name) { const id = 'f' + uid(); fd.id = id; fd.settings.orgName = name || fd.settings.orgName || ''; return { v: 2, cur: id, fac: { [id]: fd } }; }
function migrateRoot(o) { if (o && o.fac) return o; return wrapRoot(o, o.settings && o.settings.orgName); }
function facName(f) { return (f.settings && f.settings.orgName) || SITES[f.site].name; }
function buildEmpty(site) { const d = buildSeed(site); d.subjects = []; d.records = []; d.handovers = []; d.nextNo = 1; d.nextSubj = 0; d.demo = false; return d; }
const site = () => SITES[D().site];
const subjOf = id => D().subjects.find(s => s.id === id);
const isAdmin = () => D().settings.role === 'admin';
const isUnmasked = id => (APP.unmasked[id] || 0) > Date.now();
function dispName(s) { return s ? (isUnmasked(s.id) ? s.name : maskName(s.name)) : '미지정'; }
function whoText(s, t) { const n = dispName(s); return t.includes(n) ? t : `${n} · ${t}`; }
function localTs(iso) { const d = new Date(iso); return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`; }
function dispText(t, forceMask) {
  const subs = D().subjects.slice().sort((a, b) => b.code.length - a.code.length);
  let out = pseudonymize(t, subs).text;
  subs.forEach(s => { out = out.split(s.code).join(forceMask || !isUnmasked(s.id) ? maskName(s.name) : s.name); });
  return out;
}

/* ---------- Claude 기능 연결 ---------- */
function loadCaps() {
  if (!window.claude || typeof claude.use !== 'function') return;
  ['dictation', 'sample', 'tts', 'downloads'].forEach(n => {
    claude.use(n).then(v => {
      APP.caps[n] = v || null;
      if (n === 'dictation' && v) {
        v.onPartial(({ text }) => { const ta = $('#recText'); if (ta) { ta.dataset.partial = text; ta.value = APP.recText + (APP.recText ? ' ' : '') + text; } });
        v.onFinal(({ text }) => { APP.recText = (APP.recText ? APP.recText + ' ' : '') + text; const ta = $('#recText'); if (ta) ta.value = APP.recText; updatePreview(); });
        v.onState(({ state }) => { APP.listening = state === 'listening'; const m = $('#micBtn'); if (m) m.classList.toggle('live', APP.listening); const t = $('#micT'); if (t) t.textContent = APP.listening ? '듣고 있어요… 다시 누르면 멈춰요' : '눌러서 말하기'; });
      }
      if (APP.data && n !== 'downloads') render();
    }).catch(() => { APP.caps[n] = null; });
  });
}

/* ---------- 저장 / 감사 기록 ---------- */
let saveTimer = null;
function persist() {
  if (!APP.data || APP.memOnly || !APP.key) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => { try { lsSet(STORE_KEY, await sealData(APP.key, APP.salt, APP.data, APP.pinLen || PIN_LEN)); } catch (e) { console.warn('save failed', e); } }, 150);
}
/* 열람 기록은 해시 사슬로 묶어 위변조를 확인할 수 있게 한다 */
let auditQ = Promise.resolve();
async function sha256(t) { const b = await crypto.subtle.digest('SHA-256', enc.encode(t)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
const auditLine = e => [e.prev, e.t, e.who, e.action, e.detail].join('|');
function audit(action, detail = '') {
  const data = D();
  const e = { t: new Date().toISOString(), who: isAdmin() ? '관리자' : '종사자', action, detail };
  data.audit.unshift(e);
  if (data.audit.length > 500) data.audit.length = 500;
  if (CRYPTO_OK) auditQ = auditQ.then(async () => { const prev = data.audit[data.audit.indexOf(e) + 1]; e.prev = prev ? (prev.h || '') : 'GENESIS'; e.h = await sha256(auditLine(e)); persist(); }).catch(() => { });
  persist();
}
async function verifyAudit() {
  await auditQ;
  const list = D().audit.slice().reverse();
  let ok = 0;
  for (let i = 0; i < list.length; i++) {
    const e = list[i]; if (!e.h) continue;
    if (i > 0 && list[i - 1].h && e.prev !== list[i - 1].h) return { ok: false, at: e };
    if (await sha256(auditLine(e)) !== e.h) return { ok: false, at: e };
    ok++;
  }
  return { ok: true, n: ok };
}

/* ---------- 공통 UI ---------- */
function toast(msg) { $$('.toast').forEach(t => t.remove()); const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 2600); }
function modal(html) {
  const ov = document.createElement('div'); ov.className = 'overlay';
  ov.innerHTML = `<div class="modal" role="dialog" aria-modal="true">${html}</div>`;
  document.body.appendChild(ov);
  const close = () => ov.remove();
  ov.addEventListener('click', e => { if (e.target === ov) close(); });
  $$('[data-close]', ov).forEach(b => b.addEventListener('click', close));
  const f = $('input,select,textarea', ov); if (f) setTimeout(() => f.focus(), 30);
  return { el: ov, close };
}
function speak(text) { if (!D() || !D().settings.logiVoice) return; voiceSpeak(text); }
async function saveFile(filename, text) {
  const dl = APP.caps.downloads;
  if (dl) { try { await dl.save({ filename, data: text }); toast('파일을 저장했어요'); return true; } catch (e) { if (e && e.code === 'declined') { toast('저장을 취소했어요'); return false; } } }
  try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/plain;charset=utf-8' })); a.download = filename; document.body.appendChild(a); a.click(); a.remove(); toast('파일을 내려받았어요'); return true; }
  catch (e) { try { await navigator.clipboard.writeText(text); toast('내려받기가 막혀서 클립보드에 복사했어요'); } catch (_) { toast('내려받기를 할 수 없어요'); } return false; }
}

/* ---------- 보리 ---------- */
const TIPS = {
  today: '오늘 챙길 것이 카드에 모여 있어요. 숫자를 누르면 해당 화면으로 가요.',
  record: '대상자를 고르고 말하거나 적어 주세요. 이름은 가리고 정리할게요!',
  subjects: '이름은 가려져 있어요. 실명이 꼭 필요하면 사유를 적고 30초만 볼 수 있어요.',
  handover: '퇴근 전에 브리핑을 만들면 다음 선생님이 꼭 알아야 할 5가지를 받아요.',
  docs: '양식과 기간을 고르면 초안을 만들어요. 문장 끝의 [#번호]가 원본 기록이에요.',
  signals: '이건 판단이 아니라 "한 번 봐 주세요"라는 확인 요청이에요. 대상자에게는 보이지 않아요.',
  security: '데이터는 이 기기에 암호화돼 있어요. 누가 언제 무엇을 봤는지 모두 남아요.',
  settings: '글씨를 키우거나, 저를 숨기거나, 둘러보기를 다시 할 수 있어요.'
};
const TOUR = [
  ['today', '.flow', '케어로그는 네 단계로 움직여요. ① 기록 → ② 확인 → ③ 인수인계 → ④ 서류. 숫자를 누르면 그 단계로 가요.'],
  ['today', '.status-dots', '위의 점은 연결 상태예요. 초록이면 켜짐! 누르면 데이터가 어디로 가는지 그림으로 보여드려요.'],
  ['record', '#recText', '여기에 말하거나 적어 주세요. 여러 명 이야기를 한 번에 해도 제가 이름을 보고 나눠요.'],
  ['record', '#aiPreview', 'AI에 실제로 보내는 내용이에요. 이름은 "대상자A"로, 전화번호·주소는 지워서 보내요.'],
  ['handover', 'NAV', '퇴근 전 브리핑을 만들면, 다음 선생님은 읽고 "확인"만 누르면 돼요.'],
  ['docs', '.doc-tabs', '서류 초안을 만들고 서류함에 모아 둬요. 문장마다 [#번호] 근거가 붙고, AI가 더한 줄은 따로 표시돼요.'],
  ['signals', 'NAV', '변화가 보이면 "한 번 봐 주세요"라고 알려드려요. 판단은 선생님이 해요.'],
  ['security', 'NAV', '잠금, 암호화, 열람 기록, 파기를 여기서 확인해요. 재판에서 보여주기 딱 좋아요!'],
  ['today', '#heroRecord', '준비 끝! 오늘 첫 기록을 남겨 볼까요? 다시 보고 싶으면 위의 ? 버튼을 눌러요.']
];
function logiSay(msg, mood = 'normal', btns = '') {
  const L = $('#logi'); if (!L) return;
  if (!D() || (!D().settings.logi && APP.tour < 0)) { L.classList.add('hidden'); return; }
  L.classList.remove('hidden');
  $('#logiDog').innerHTML = shiba(mood, 84);
  const b = $('#logiBubble');
  b.classList.remove('hidden');
  b.innerHTML = `<button class="x" data-act="logiClose" aria-label="말풍선 닫기">×</button><div class="name jua">보리</div><div>${esc(msg)}</div>${btns ? `<div class="bt">${btns}</div>` : ''}`;
}
function spotOn(sel, view) {
  spotOff();
  let el = null;
  if (sel === 'NAV') { el = [...$$(`.nav-btn[data-go="${view}"], .tabbar [data-go="${view}"]`)].find(x => x.offsetParent); }
  else el = [...$$(sel)].find(x => x.offsetParent);
  if (!el) return;
  el.scrollIntoView({ block: 'center', behavior: 'instant' });
  const r = el.getBoundingClientRect(), p = 6;
  const s = document.createElement('div'); s.id = 'spot';
  Object.assign(s.style, { left: (r.left - p) + 'px', top: (r.top - p) + 'px', width: (r.width + p * 2) + 'px', height: (r.height + p * 2) + 'px' });
  document.body.appendChild(s);
}
function spotOff() { const s = $('#spot'); if (s) s.remove(); }
window.addEventListener('resize', () => { if (APP.tour >= 0) { const t = TOUR[APP.tour]; spotOn(t[1], t[0]); } });
function tourGo(i) {
  APP.tour = i;
  if (i < 0 || i >= TOUR.length) { APP.tour = -1; spotOff(); logiSay('궁금하면 언제든 저를 눌러 주세요!', 'happy'); return; }
  const [view, sel, msg] = TOUR[i];
  go(view, true);
  setTimeout(() => spotOn(sel, view), 30);
  const last = i === TOUR.length - 1;
  logiSay(`${i + 1} / ${TOUR.length} · ${msg}`, last ? 'happy' : 'normal',
    `${i > 0 ? '<button class="btn sm sec" data-act="tourPrev">이전</button>' : '<button class="btn sm sec" data-act="tourEnd">건너뛰기</button>'}`
    + (last ? '<button class="btn sm pri" data-act="tourRecord">기록하러 가기</button>' : '<button class="btn sm pri" data-act="tourNext">다음 →</button>'));
}

/* ---------- 온보딩 ---------- */
const PRINCIPLES = [
  'AI는 판단하지 않아요. 정리한 초안은 제가 확인한 뒤에만 저장돼요.',
  'AI에는 실명 대신 "대상자A" 같은 코드만 보내고, 전화번호·주민번호·주소는 지워서 보내요. AI·목소리 서비스는 해외에 있어서 처음 쓸 때 따로 동의를 받아요. 개인정보 동의가 확인되지 않은 대상자 기록은 AI로 보내지 않아요.',
  '민감정보(건강, 가정사, 학대 의심 등)는 서비스에 필요한 만큼만 적어요.',
  '화면 캡처, 개인 메신저·메일·개인 클라우드로 기록을 옮기지 않아요. 내려받기는 목적을 남기고 기관 안에서만 써요.',
  '실명 보기, 내려받기, AI 전송은 모두 열람 기록에 남고(고치면 검사로 드러남), 기록은 서비스 제공 목적으로만 써요 (종사자 평가에 쓰지 않음).'
];
const OB = { step: 0, site: 'welfare', agree: [false, false, false, false, false], pin1: '', pin2: '' };
function showOnboarding() {
  const root = $('#gate'); root.className = 'full'; root.classList.remove('hidden');
  const st = OB.step;
  const steps = `<div class="steps">${[0, 1, 2, 3].map(i => `<i class="${i <= st ? 'on' : ''}"></i>`).join('')}</div>`;
  let body = '';
  if (st === 0) {
    body = `<div class="hello">${shiba('happy', 96)}<div><div class="jua" style="color:var(--shiba-d);font-size:15px">케어로그 가이드</div><h2 class="jua">안녕하세요, 저는 보리예요!</h2></div></div>
      <p>말로 남기면 제가 정리하고, 선생님이 확인한 기록만 <b>인수인계 · 서류 · 주의 신호</b>에 다시 써요.</p>
      <div class="alert-box yellow"><div><b>시연용 가상 데이터</b>이 프로토타입의 이름과 기록은 모두 지어낸 것이에요. 실제 이용자 정보는 넣지 마세요.</div></div>
      <div class="btns" style="justify-content:flex-end;margin-top:18px"><button class="btn pri" data-ob="next">시작할게요</button></div>`;
  } else if (st === 1) {
    body = `<h2 class="jua">어느 현장에서 일하세요?</h2><p class="hint" style="color:var(--ink3)">현장에 맞춰 기록 항목과 서류 양식이 바뀌어요.</p>
      <div class="site-opts">${Object.entries(SITES).map(([k, s]) => `<button class="site-opt ${OB.site === k ? 'on' : ''}" data-ob-site="${k}"><span class="em" style="background:${s.color}">${s.name[0]}</span><span><b>${s.name}</b><br><span style="font-size:13px;color:var(--ink3)">${s.docs.map(d => d[1].replace(/ \(.+\)/, '')).join(' · ')}</span></span></button>`).join('')}</div>
      <div class="field"><label>시설 이름 (선택)</label><input class="inp" id="obName" maxlength="40" placeholder="예) 행복종합사회복지관" value="${esc(OB.name || '')}"><span class="hint" style="color:var(--ink3);font-size:12px">여러 시설을 쓰면 나중에 "오늘" 화면에서 바꿀 수 있어요.</span></div>
      <div class="btns" style="justify-content:space-between"><button class="btn sec" data-ob="prev">이전</button><button class="btn pri" data-ob="next">다음</button></div>`;
  } else if (st === 2) {
    const P = PRINCIPLES;
    body = `<h2 class="jua">약속 네 가지만 확인해 주세요</h2>
      <div class="principles">${P.map((p, i) => `<label><input type="checkbox" data-ob-agree="${i}" ${OB.agree[i] ? 'checked' : ''}><span>${esc(p)}</span></label>`).join('')}</div>
      <div class="btns" style="justify-content:space-between"><button class="btn sec" data-ob="prev">이전</button><button class="btn pri" data-ob="next" ${OB.agree.every(Boolean) ? '' : 'disabled'}>모두 확인했어요</button></div>`;
  } else if (st === 3) {
    const cur = OB.pin1.length < PIN_LEN ? OB.pin1 : OB.pin2;
    body = `<div style="text-align:center">${shiba(OB.pin1.length < PIN_LEN ? 'normal' : 'think', 72)}
      <h2 class="jua">${OB.pin1.length < PIN_LEN ? `잠금 PIN ${PIN_LEN}자리를 정해 주세요` : '한 번 더 눌러 주세요'}</h2>
      <p style="color:var(--ink3);font-size:13px;margin:4px 0 0">이 PIN으로 데이터를 암호화해요. ${CRYPTO_OK ? '(AES-256)' : '(이 브라우저는 암호화를 지원하지 않아 저장하지 않아요)'}<br>생일, 123456, 같은 숫자 반복은 받지 않아요. PIN이 길수록 기기를 잃어버려도 안전해요.</p>
      <div class="pin-dots" id="pinDots">${dots(PIN_LEN, cur.length)}</div>
      ${pinPad('ob')}
      <div class="btns" style="justify-content:center;margin-top:14px"><button class="btn sec sm" data-ob="prev">이전</button></div></div>`;
  }
  root.innerHTML = `<div class="ob">${steps}${body}</div>`;
}
function pinPad(kind) {
  return `<div class="pin-pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, '⌫'].map(k => k === '' ? '<span></span>' : `<button data-pin="${kind}" data-k="${k}" aria-label="${k === '⌫' ? '지우기' : k}">${k}</button>`).join('')}</div>`;
}
const dots = (n, on) => Array.from({ length: n }, (_, i) => `<i class="${i < on ? 'on' : ''}"></i>`).join('');
async function obPin(k) {
  const target = OB.pin1.length < PIN_LEN ? 'pin1' : 'pin2';
  if (k === '⌫') OB[target] = OB[target].slice(0, -1); else if (OB[target].length < PIN_LEN) OB[target] += k;
  if (target === 'pin1' && OB.pin1.length === PIN_LEN && weakPin(OB.pin1)) { OB.pin1 = ''; showOnboarding(); $('#pinDots').classList.add('shake'); toast('너무 쉬운 번호예요. 다른 번호로 정해 주세요'); return; }
  showOnboarding();
  if (OB.pin2.length === PIN_LEN) {
    if (OB.pin1 !== OB.pin2) { OB.pin2 = ''; showOnboarding(); $('#pinDots').classList.add('shake'); toast('두 번 누른 PIN이 달라요. 다시 눌러 주세요'); return; }
    await finishOnboarding(OB.pin1);
  }
}
async function finishOnboarding(pin) {
  APP.pinLen = PIN_LEN;
  APP.data = wrapRoot(buildSeed(OB.site), (OB.name || '').trim());
  makeHandover('이전 근무자', true);
  if (CRYPTO_OK) {
    APP.salt = crypto.getRandomValues(new Uint8Array(16));
    APP.key = await deriveKey(pin, APP.salt);
    if (!lsSet('carelog.probe', '1')) APP.memOnly = true; else lsDel('carelog.probe');
  } else { APP.memOnly = true; APP.memPin = pin; }
  if (APP.memOnly) APP.memPin = pin;
  audit('시작', `${SITES[OB.site].name} · 원칙 4개 동의 · PIN 설정`);
  persist();
  enterApp(true);
}

/* ---------- 잠금 ---------- */
let lockPin = '';
function storedPinLen() { if (APP.memOnly) return (APP.memPin || '').length || PIN_LEN; try { return JSON.parse(lsGet(STORE_KEY)).pinLen || 4; } catch (e) { return PIN_LEN; } }
function showLock(msg) {
  const root = $('#gate'); root.className = 'full'; root.classList.remove('hidden');
  const wait = APP.pinWaitUntil > Date.now();
  root.innerHTML = `<div class="ob lockbox">${shiba(msg ? 'sleep' : 'normal', 88)}
    <h2 class="jua" style="margin-top:4px">케어로그가 잠겨 있어요</h2>
    <p style="color:var(--ink3);font-size:13.5px;margin:4px 0 0">${esc(msg || 'PIN 4자리를 눌러 열어 주세요.')}</p>
    <div class="pin-dots" id="pinDots">${dots(storedPinLen(), lockPin.length)}</div>
    ${wait ? `<p style="color:var(--red);font-weight:700">PIN을 5번 틀려서 30초 동안 기다려야 해요.</p>` : pinPad('lock')}
    <button class="btn sec sm" style="margin-top:16px" data-act="forgotPin">PIN을 잊었어요</button></div>`;
  if (wait) setTimeout(() => { if (!APP.data) showLock(msg); }, APP.pinWaitUntil - Date.now() + 50);
}
async function lockPinKey(k) {
  if (APP.pinWaitUntil > Date.now()) return;
  const need = storedPinLen();
  if (k === '⌫') lockPin = lockPin.slice(0, -1); else if (lockPin.length < need) lockPin += k;
  $$('#pinDots i').forEach((d, i) => d.classList.toggle('on', i < lockPin.length));
  if (lockPin.length < need) return;
  const pin = lockPin; lockPin = '';
  try {
    if (APP.memOnly) { if (pin !== APP.memPin) throw new Error('bad'); APP.data = APP._memData; }
    else { const o = await openData(pin, lsGet(STORE_KEY)); APP.salt = o.salt; APP.data = migrateRoot(o.data); APP.pinLen = o.pinLen; APP.key = o.oldKdf ? await deriveKey(pin, o.salt) : o.key; APP.needPinUpgrade = o.pinLen < PIN_LEN; }
    APP.pinFails = 0; audit('잠금 해제', ''); enterApp(false);
    if (APP.needPinUpgrade) setTimeout(() => { logiSay(`지금 PIN은 ${APP.pinLen}자리예요. 기기를 잃어버렸을 때를 대비해 ${PIN_LEN}자리로 바꿔 주세요.`, 'alert', '<button class="btn sm pri" data-act="pinChange">지금 바꾸기</button>'); }, 600);
  } catch (e) {
    APP.pinFails++;
    if (APP.pinFails >= 5) { APP.pinWaitUntil = Date.now() + 30000; APP.pinFails = 0; }
    showLock(`PIN이 맞지 않아요. (${APP.pinFails}/5)`); const pd = $('#pinDots'); if (pd) pd.classList.add('shake');
  }
}
function lockNow(reason) {
  if (!APP.data) return;
  audit('잠금', reason || '직접 잠금');
  if (APP.memOnly) APP._memData = APP.data;
  persist();
  setTimeout(() => {
    APP.data = null; APP.key = null; APP.drafts = []; APP.recText = ''; APP.unmasked = {}; APP.docOut = '';
    $('#appRoot').innerHTML = ''; $('#logi').classList.add('hidden'); ['#wm', '#privacy', '#spot', '#aiq'].forEach(k => { const x = $(k); if (x) x.remove(); });
    showLock(reason ? '자리를 비우셔서 제가 잠가 두었어요. PIN으로 열어 주세요.' : '');
  }, 200);
}
setInterval(() => { if (APP.data && Date.now() - APP.lastAct > D().settings.lockMin * 60000) lockNow('자동 잠금'); }, 10000);
['mousemove', 'keydown', 'touchstart', 'click', 'scroll'].forEach(ev => window.addEventListener(ev, () => { APP.lastAct = Date.now(); }, { passive: true }));

/* ---------- 인수인계 생성 ---------- */
const PRI = { '높음': 0, '보통': 1, '낮음': 2 };
function handoverCandidates() {
  const from = daysAgo(1);
  return D().records.filter(r => r.confirmed && r.date >= from)
    .sort((a, b) => (b.urgent - a.urgent) || (PRI[a.priority] - PRI[b.priority]) || (b.date + b.time).localeCompare(a.date + a.time))
    .slice(0, 5);
}
function makeHandover(by, seed) {
  const items = handoverCandidates().map(r => r.id);
  const h = { id: uid(), date: today(), at: seed ? '08:50' : nowHM(), by, items, readAt: null, note: '' };
  D().handovers.unshift(h);
  return h;
}

/* ---------- 주의 신호 계산 ---------- */
function computeSignals() {
  const R = D().rules, from = daysAgo(R.days - 1), out = [];
  D().subjects.forEach(s => {
    const recs = D().records.filter(r => r.subjectId === s.id && r.confirmed && r.date >= from);
    const reasons = [];
    const emo = recs.filter(r => r.cats.includes('정서') && NEG.some(k => r.raw.includes(k)));
    if (emo.length >= R.emotion) reasons.push({ k: '정서', t: `${R.days}일 동안 힘든 감정 기록 ${emo.length}번`, nos: emo.map(r => r.no) });
    const abs = recs.filter(r => r.raw.includes('결석') || r.raw.includes('미등원'));
    if (abs.length >= R.absence) reasons.push({ k: '출결', t: `${R.days}일 동안 결석 ${abs.length}번`, nos: abs.map(r => r.no) });
    const meal = recs.filter(r => MEAL_LOW.some(k => r.raw.includes(k)));
    if (meal.length >= R.meal) reasons.push({ k: '급식', t: `${R.days}일 동안 식사량 감소 ${meal.length}번`, nos: meal.map(r => r.no) });
    const safe = recs.filter(r => r.urgent || r.cats.includes('안전') || r.raw.includes('투약 누락'));
    if (safe.length) reasons.push({ k: '안전', t: `안전·투약 관련 기록 ${safe.length}번`, nos: safe.map(r => r.no) });
    if (reasons.length) {
      const last = Math.max(...reasons.flatMap(x => x.nos));
      const id = `${s.id}:${reasons.map(x => x.k).join('+')}:${last}`;
      out.push({ id, s, reasons, ack: D().acks[id] || null });
    }
  });
  return out.sort((a, b) => !!a.ack - !!b.ack);
}

/* ---------- 앱 진입 & 렌더 ---------- */
function enterApp(first) {
  $('#gate').classList.add('hidden'); $('#gate').innerHTML = '';
  document.body.classList.toggle('big', !!D().settings.bigText);
  if (!D().docs) D().docs = [];
  if (!first) Object.values(APP.data.fac).forEach(f => { f.settings.role = 'staff'; }); // 잠금을 풀면 항상 종사자로 시작
  // 보관기간 지난 기록 자동 파기
  const cut = daysAgo(D().settings.retention);
  const before = D().records.length;
  D().records = D().records.filter(r => r.date >= cut);
  if (D().records.length < before) audit('자동 파기', `보관기간이 지난 기록 ${before - D().records.length}건`);
  APP.lastAct = Date.now();
  render();
  if (first) setTimeout(() => tourGo(0), 300);
  else { const unread = D().handovers.filter(h => !h.readAt).length; logiSay(unread ? `다시 오셨네요! 읽지 않은 인수인계가 ${unread}건 있어요.` : '다시 오셨네요! 오늘도 같이 해요.', 'happy'); }
}
const NAV = [['today', '오늘', 'home'], ['record', '기록하기', 'mic'], ['subjects', '대상자', 'users'], ['handover', '인수인계', 'swap'], ['docs', '서류', 'doc'], ['signals', '주의 신호', 'bell'], ['security', '보안센터', 'shield'], ['settings', '설정', 'gear']];
function counts() {
  return {
    record: APP.drafts.length,
    handover: D().handovers.filter(h => !h.readAt).length,
    signals: computeSignals().filter(s => !s.ack).length
  };
}
function go(view, silent) {
  APP.view = view; render(); window.scrollTo(0, 0);
  if (!silent && APP.tour < 0 && D().settings.logi) logiSay(TIPS[view], view === 'signals' ? 'alert' : 'normal');
}
function render() {
  if (!D()) return;
  const c = counts(), S = site();
  const navBtn = ([k, label, ic]) => `<button class="nav-btn ${APP.view === k ? 'on' : ''}" data-go="${k}">${icon(ic)}<span>${label}</span>${c[k] ? `<span class="cnt">${c[k]}</span>` : ''}</button>`;
  const title = NAV.find(n => n[0] === APP.view)[1];
  $('#appRoot').innerHTML = `<div class="app">
    <aside class="side">
      <div class="brand">${shiba('happy', 42)}<div><div class="name jua">케어로그</div><button class="fac-mini" data-act="facPick" title="시설 바꾸기">${esc(facName(D()))} ▾</button></div></div>
      ${NAV.map(navBtn).join('')}
      <div class="side-foot">${icon('lock', 'style="width:14px;height:14px;vertical-align:-2px"')} <b>${APP.memOnly ? '세션에만 보관' : '이 기기에 암호화 저장'}</b><br>${D().settings.lockMin}분 동안 쓰지 않으면 잠겨요</div>
    </aside>
    <div class="main">
      <header class="top"><h1 class="jua">${title}</h1><span class="grow"></span>
        <span class="chip demo hide-m">가상 데이터</span>
        ${SRV.ai && SRV.ai.mode === 'demo' ? '<span class="chip hide-m" style="background:var(--blue-l);color:var(--blue);border-color:#C6D8F3" title="무료 AI 모델 사용 중. 가상 데이터만 넣어 주세요">무료 시연 모드</span>' : ''}
        <span class="chip role hide-m">${isAdmin() ? '관리자' : '종사자'}</span>
        ${statusDots()}
        <button class="icon-btn" data-go="settings" aria-label="설정">${icon('gear')}</button>
        <button class="icon-btn" data-act="help" aria-label="도움말">${icon('help')}</button>
        <button class="icon-btn" data-act="lock">${icon('lock')}<span class="hide-m">잠그기</span></button>
      </header>
      <section class="content" id="content">${VIEWS[APP.view]()}</section>
    </div></div>
    <nav class="tabbar">${NAV.filter(n => ['today', 'record', 'subjects', 'handover', 'docs', 'signals', 'security'].includes(n[0])).map(([k, l, ic]) => `<button class="${APP.view === k ? 'on' : ''}" data-go="${k}">${icon(ic)}${l}${c[k] ? `<span class="cnt">${c[k]}</span>` : ''}</button>`).join('')}</nav>`;
  if (APP.view === 'record') updatePreview();
  if (APP.tour >= 0) { const t = TOUR[APP.tour]; if (t[0] === APP.view) setTimeout(() => spotOn(t[1], t[0]), 30); else { APP.tour = -1; spotOff(); } }
  aiQueue(); watermark();
}

/* ---------- 내보내기 보호 ---------- */
function exportGuard(what, masked, run) {
  const m = modal(`<h3>${esc(what)}</h3>
    <div class="alert-box ${masked ? 'blue' : 'red'}"><div><b>${masked ? '가린 이름으로 내보내요' : '실명이 들어 있어요'}</b>내보낸 파일은 기관 업무에만 쓰고, 개인 메신저·메일·개인 클라우드로 보내지 마세요. 파일 맨 위에 내려받은 사람·시각·목적과 유출 금지 문구가 붙어요.</div></div>
    <div class="field"><label>사용 목적</label><select class="inp" id="exP"><option>기관 서류 제출</option><option>사례 회의</option><option>외부 기관 연계 (공문)</option><option>감사·점검 대응</option><option>기타 기관 업무</option></select></div>
    <label style="display:flex;gap:8px;align-items:flex-start;font-size:13.5px;margin-bottom:12px"><input type="checkbox" id="exOk" style="margin-top:3px;accent-color:var(--shiba)"><span>기관 밖 개인 공간으로 옮기지 않고, 목적을 마치면 지우겠습니다.</span></label>
    <div class="btns" style="justify-content:flex-end"><button class="btn sec" data-close>취소</button><button class="btn pri" id="exGo" disabled>내보내기</button></div>`);
  $('#exOk', m.el).onchange = e => { $('#exGo', m.el).disabled = !e.target.checked; };
  $('#exGo', m.el).onclick = () => { const p = $('#exP', m.el).value; audit(what, `${masked ? '가린 이름' : '실명'} · 목적: ${p}`); m.close(); run(p); };
}
function stampDoc(text, purpose, masked) {
  return `※ ${D().settings.orgName || '기관'} 내부 문서 · 민감한 개인정보 포함 · 외부 전송·복제 금지
※ 내려받은 사람: ${isAdmin() ? '관리자' : '종사자'} · ${localTs(new Date().toISOString())} · 목적: ${purpose} · 이름: ${masked ? '가림' : '실명'}

${text}`;
}
async function restoreBackup(file) {
  if (!file) return;
  try {
    const raw = await file.text(); const o = JSON.parse(raw);
    if (!o.salt || !o.iv || !o.ct) throw 0;
    const m = modal(`<h3>백업 복원</h3><p style="font-size:14px">지금 이 기기의 데이터를 백업 파일로 <b>바꿔요</b>. 복원 뒤에는 백업을 만들 때의 PIN으로 열어야 해요.</p><div class="btns" style="justify-content:flex-end"><button class="btn sec" data-close>취소</button><button class="btn pri" id="rsOk">복원하고 잠그기</button></div>`);
    $('#rsOk', m.el).onclick = () => { audit('백업 복원', file.name.slice(0, 40)); lsSet(STORE_KEY, raw); m.close(); APP.key = null; APP.data = null; $('#appRoot').innerHTML = ''; $('#logi').classList.add('hidden'); showLock('백업을 복원했어요. 백업을 만들 때의 PIN을 눌러 주세요.'); };
  } catch (e) { toast('케어로그 백업 파일이 아니에요'); }
}
/* 화면 보호 · 워터마크 · 복사 보호 */
function privacyOn() {
  if (!D() || !D().settings.privacyScreen || $('#privacy')) return;
  const p = document.createElement('div'); p.id = 'privacy';
  p.innerHTML = `<div class="lockbox" style="text-align:center">${shiba('sleep', 80)}<div class="jua" style="font-size:20px;margin-top:6px">화면을 가려 두었어요</div><div class="hint">개인정보 보호를 위해 다른 창으로 가면 가려요. 눌러서 돌아오세요.</div></div>`;
  p.addEventListener('click', () => p.remove());
  document.body.appendChild(p);
}
document.addEventListener('visibilitychange', () => { if (document.hidden) privacyOn(); });
window.addEventListener('blur', () => setTimeout(() => { if (!document.hasFocus()) privacyOn(); }, 400));
function watermark() {
  let w = $('#wm');
  if (!D() || !D().settings.watermark) { if (w) w.remove(); return; }
  if (!w) { w = document.createElement('div'); w.id = 'wm'; document.body.appendChild(w); }
  const txt = `${D().settings.orgName || '케어로그'} · ${isAdmin() ? '관리자' : '종사자'} · ${localTs(new Date().toISOString())} · 외부 유출 금지`;
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='420' height='220'><text x='10' y='120' transform='rotate(-18 210 110)' font-size='14' font-family='sans-serif' fill='rgba(120,80,40,0.05)'>${txt.replace(/[<>&'"]/g, '')}</text></svg>`;
  w.style.backgroundImage = `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
}
setInterval(() => { if (D()) watermark(); }, 60000);
document.addEventListener('copy', e => {
  if (!D()) return;
  const el = document.activeElement; let t = '';
  if (el && /TEXTAREA|INPUT/.test(el.tagName) && el.selectionStart !== el.selectionEnd) t = el.value.slice(el.selectionStart, el.selectionEnd);
  else t = String(window.getSelection() || '');
  if (!t) return;
  let o = t, hit = false;
  D().subjects.forEach(s => { [s.name, givenName(s.name), ...(s.rel || [])].forEach(n => { if (n.length >= 2 && o.includes(n)) { o = o.split(n).join(maskName(s.name)); hit = true; } }); });
  const p = pseudonymize(o, []); if (p.removed.length) { o = p.text; hit = true; }
  if (hit) { e.preventDefault(); e.clipboardData.setData('text/plain', o); toast('복사한 내용에서 이름과 번호를 가렸어요'); audit('복사 보호', '이름·번호 가림'); }
});

/* ---------- 시설 바꾸기 ---------- */
function facModal() {
  const root = APP.data, adm = isAdmin();
  const list = Object.values(root.fac);
  const m = modal(`<h3>${icon('home', 'style="width:20px;height:20px;vertical-align:-4px"')} 시설 바꾸기</h3>
    <p class="hint">시설마다 대상자·기록·인수인계·열람 기록이 따로 보관되고, 모두 같은 PIN으로 암호화돼요.</p>
    <div class="fac-list">${list.map(f => `<div class="fac-item ${f.id === root.cur ? 'on' : ''}">
      <span class="em" style="background:${SITES[f.site].color}">${esc(facName(f)[0])}</span>
      <div style="flex:1;min-width:0"><b>${esc(facName(f))}</b><div class="hint">${SITES[f.site].name} · ${f.subjects.length}명 · 기록 ${f.records.length}건${f.demo === false ? '' : ' · 가상 데이터'}</div></div>
      ${f.id === root.cur ? '<span class="chip safe">지금 시설</span>' : `<button class="btn sm pri" data-fac-go="${f.id}">이 시설로</button>${adm ? `<button class="btn sm dng" data-fac-del="${f.id}" title="시설 삭제">${icon('trash')}</button>` : ''}`}
    </div>`).join('')}</div>
    <details style="margin-top:14px" ${list.length === 1 ? 'open' : ''}><summary style="cursor:pointer;font-weight:700">+ 새 시설 추가</summary>
      <div class="field" style="margin-top:10px"><label>시설 이름</label><input class="inp" id="nfN" maxlength="40" placeholder="예) 햇살노인요양원"></div>
      <div class="field"><label>시설 유형</label><select class="inp" id="nfT">${Object.entries(SITES).map(([k, v]) => `<option value="${k}">${v.name}</option>`).join('')}</select></div>
      <label style="display:flex;gap:8px;align-items:center;font-size:13.5px;margin-bottom:10px"><input type="checkbox" id="nfDemo" checked style="accent-color:var(--shiba)">시연용 가상 데이터로 채우기</label>
      <button class="btn sec" id="nfOk" ${adm ? '' : 'disabled'}>${icon('plus')}시설 추가</button>${adm ? '' : '<span class="hint" style="margin-left:8px">시설 추가·삭제는 관리자만 할 수 있어요</span>'}
    </details>
    <div class="btns" style="justify-content:flex-end;margin-top:14px"><button class="btn sec" data-close>닫기</button></div>`);
  $$('[data-fac-go]', m.el).forEach(b => b.onclick = () => { m.close(); switchFacility(b.dataset.facGo); });
  $$('[data-fac-del]', m.el).forEach(b => b.onclick = () => {
    const f = root.fac[b.dataset.facDel];
    const c = modal(`<h3 style="color:var(--red)">시설 삭제</h3><p style="font-size:14px">"${esc(facName(f))}"의 대상자 ${f.subjects.length}명, 기록 ${f.records.length}건이 <b>모두 파기</b>되고 되돌릴 수 없어요. 계속하려면 시설 이름을 적어 주세요.</p><div class="field"><input class="inp" id="fdN" placeholder="${esc(facName(f))}"></div><div class="btns" style="justify-content:flex-end"><button class="btn sec" data-close>취소</button><button class="btn dng" id="fdOk">삭제</button></div>`);
    $('#fdOk', c.el).onclick = () => { if ($('#fdN', c.el).value.trim() !== facName(f)) { $('#fdN', c.el).classList.add('shake'); return; } delete root.fac[f.id]; audit('시설 삭제', `${facName(f)} · 기록 ${f.records.length}건 파기`); persist(); c.close(); m.close(); facModal(); };
  });
  const ok = $('#nfOk', m.el); if (ok) ok.onclick = () => {
    const name = $('#nfN', m.el).value.trim(), type = $('#nfT', m.el).value;
    if (!name) { $('#nfN', m.el).classList.add('shake'); toast('시설 이름을 넣어 주세요'); return; }
    if (Object.values(root.fac).some(f => facName(f) === name)) { toast('같은 이름의 시설이 있어요'); return; }
    const fd = $('#nfDemo', m.el).checked ? buildSeed(type) : buildEmpty(type);
    if (fd.demo !== false) makeHandoverFor(fd);
    fd.id = 'f' + uid(); fd.settings.orgName = name;
    Object.assign(fd.settings, { lockMin: D().settings.lockMin, aiPref: D().settings.aiPref, voicePref: D().settings.voicePref, bigText: D().settings.bigText, logi: D().settings.logi });
    root.fac[fd.id] = fd;
    audit('시설 추가', `${name} (${SITES[type].name})`);
    persist(); m.close(); switchFacility(fd.id);
  };
}
function makeHandoverFor(fd) { const keep = APP.data.cur; const tmp = 'tmp' + uid(); APP.data.fac[tmp] = fd; APP.data.cur = tmp; makeHandover('이전 근무자', true); delete APP.data.fac[tmp]; APP.data.cur = keep; }
function switchFacility(id) {
  const root = APP.data; if (!root.fac[id] || id === root.cur) return;
  if (APP.drafts.length && !confirmDrafts()) return;
  const from = facName(D());
  audit('시설 전환', `→ ${facName(root.fac[id])}`);
  const wasAdmin = isAdmin();
  root.cur = id;
  if (!D().docs) D().docs = [];
  Object.values(root.fac).forEach(f => { f.settings.role = 'staff'; }); D().settings.role = wasAdmin ? 'admin' : 'staff';
  audit('시설 전환', `${from} → 이 시설`);
  Object.assign(APP, { drafts: [], recText: '', recSubj: null, selSubj: null, unmasked: {}, docType: null, docOut: '', docSubj: 'all', subjCat: '전체', libQ: '' });
  document.body.classList.toggle('big', !!D().settings.bigText);
  persist(); go('today', true);
  logiSay(`${facName(D())}(으)로 왔어요! ${D().subjects.length ? `${site().who} ${D().subjects.length}명의 기록을 보여드릴게요.` : '아직 대상자가 없어요. "대상자"에서 먼저 등록해 주세요.'}`, 'happy');
}
function confirmDrafts() { toast(`저장하지 않은 정리 기록 ${APP.drafts.length}건이 있어요. 먼저 저장하거나 버려 주세요`); go('record'); return false; }

/* ---------- 연결 점검 (AI·목소리·받아쓰기가 실제로 되는지 한 번에 확인) ---------- */
async function selfTest() {
  const rows = [];
  const add = (name, ok, note) => rows.push({ name, ok, note });
  const show = done => {
    const html = `<h3>${done ? '연결 점검 결과' : '점검하는 중…'}</h3><p class="hint">시험에는 실제 이름이 없는 문장("대상자A가 점심을 잘 먹음")만 써요.</p>
      <table class="log" style="margin-top:8px"><tbody>${rows.map(r => `<tr><td style="width:24px;font-weight:800;color:${r.ok === true ? 'var(--green)' : r.ok === false ? 'var(--red)' : 'var(--ink3)'}">${r.ok === true ? '✓' : r.ok === false ? '✕' : '–'}</td><td style="font-weight:700;white-space:nowrap">${esc(r.name)}</td><td>${esc(r.note)}</td></tr>`).join('')}</tbody></table>
      ${done ? `<p class="hint" style="margin-top:10px">✕나 – 가 있으면 이 화면을 캡처해서 알려 주세요.</p><div class="btns" style="justify-content:flex-end"><button class="btn pri" data-close>닫기</button></div>` : ''}`;
    let ov = $('#stModal'); if (!ov) { const m = modal(''); m.el.id = 'stModal'; ov = m.el; }
    $('.modal', ov).innerHTML = html; $$('[data-close]', ov).forEach(b => b.onclick = () => ov.remove());
  };
  show(false);
  add('암호화 저장', !APP.memOnly && CRYPTO_OK, APP.memOnly ? '이 환경은 저장을 막아 세션에만 보관' : 'AES-256 · ' + (APP.pinLen || PIN_LEN) + '자리 PIN'); show(false);
  add('케어로그 서버', SRV.on ? SRV.authed : null, SRV.on ? (SRV.authed ? `연결됨 · ${SRV.ai ? (SRV.ai.mode === 'demo' ? '무료 시연 모드' : '운영 모드') : 'AI 키 없음'}` : '접속 코드 필요') : '서버 없이 실행 중 (Claude 앱·GitHub 사이트)'); show(false);
  add('받아쓰기', APP.caps.dictation ? true : null, APP.caps.dictation ? '사용 가능 · 기록하기의 마이크로 확인하세요' : 'Chrome이나 Claude 데스크톱 앱에서 켜져요'); show(false);
  const ap = aiProvider();
  if (!ap) add('AI 정리', null, D().settings.ai ? '쓸 수 있는 AI가 없어 기기 안 규칙으로 정리해요' : 'AI 정리가 꺼져 있어요 (보안센터)');
  else if (!(await ensureXfer('연결 점검'))) add('AI 정리', null, '해외 전송에 동의하지 않아 건너뜀');
  else {
    const t0 = Date.now();
    try { const r = await aiAsk('organize', '다음 문장을 한 줄로 요약해. 문장: 대상자A가 점심을 잘 먹음'); add('AI 정리', !!(r.text || '').trim(), `${r.provider} · ${((Date.now() - t0) / 1000).toFixed(1)}초 · "${(r.text || '').trim().slice(0, 40)}"`); audit('연결 점검', `AI ${r.provider} 정상`); }
    catch (e) { add('AI 정리', false, e && e.code === 'http_429' ? '무료 모델이 붐벼요. 잠시 뒤 다시 해 보세요' : '실패: ' + ((e && (e.code || e.message)) || '알 수 없음')); }
  }
  show(false);
  const vp = voiceProvider();
  if (!vp) add('보리 목소리', null, '쓸 수 있는 목소리가 없어요 (화면 글자로 안내)');
  else { try { await voiceSpeak('안녕하세요, 보리예요. 목소리 점검 중이에요.'); add('보리 목소리', true, `${PROV_NAME[vp]} · 소리가 들렸으면 정상이에요`); } catch (e) { add('보리 목소리', false, '재생 실패'); } }
  add('내려받기', APP.caps.downloads ? true : null, APP.caps.downloads ? '사용 가능' : '이 환경에서는 복사로 대신해요');
  show(true);
}

/* ---------- 연결 상태 ---------- */
function statusDots() {
  const ai = aiProvider(), v = voiceProvider();
  const dot = (on, label, title) => `<span class="sd ${on ? 'on' : ''}" title="${esc(title)}"><i></i>${label}</span>`;
  return `<button class="status-dots" data-act="conn" aria-label="연결 상태 보기">
    ${dot(!!ai, 'AI', ai ? PROV_NAME[ai] + '로 정리' : '기기 안 규칙으로 정리')}
    ${dot(!!v, '음성', v ? PROV_NAME[v] + ' 목소리' : '음성 꺼짐')}
    ${dot(!APP.memOnly, '암호화', APP.memOnly ? '세션에만 보관' : 'AES-256 기기 저장')}</button>`;
}
function aiQueue() {
  let q = $('#aiq');
  const busy = APP.aiBusy || APP.docBusy;
  if (!busy) { if (q) q.remove(); return; }
  if (!q) { q = document.createElement('div'); q.id = 'aiq'; document.body.appendChild(q); }
  const p = aiProvider();
  q.innerHTML = `<span class="spinner" style="border-color:rgba(232,131,58,.25);border-top-color:var(--shiba)"></span> AI 처리 중 · ${p ? esc(PROV_NAME[p]) : '기기 안 규칙'} · 이름은 가린 채로 보내요`;
}
function connModal() {
  const ai = aiProvider(), v = voiceProvider();
  const box = (t, d, on) => `<div class="flow-box ${on ? 'on' : ''}"><b>${t}</b><span>${d}</span></div>`;
  const arrow = l => `<div class="flow-arrow">↓ <span>${l}</span></div>`;
  modal(`<h3>데이터는 이렇게 움직여요</h3>
    <div class="flowmap">
      ${box('선생님 기기', `기록은 PIN으로 암호화해 이 기기에만 저장 (${APP.memOnly ? '지금은 세션에만' : 'AES-256'})`, true)}
      ${arrow('보내기 전에 실명 → 대상자A, 전화·주민번호·주소 삭제')}
      ${SRV.on ? box('케어로그 서버', '접속 코드로 잠김 · 개인정보 패턴 한 번 더 삭제 · 아무것도 저장하지 않음 · API 키 보관', SRV.authed) + arrow('가명 처리된 문장만 전달') : ''}
      ${box('AI 정리: ' + (ai ? PROV_NAME[ai] : '사용 안 함'), ai === 'openrouter' ? (SRV.ai.mode === 'demo' ? `무료 시연 모드 · 모델 ${esc(SRV.ai.model || '')} · 무료 제공사는 입력을 기록·학습할 수 있어 가상 데이터 전용` : `운영 모드 · 모델 ${esc(SRV.ai.model || '')} · 학습에 쓰는 제공자는 제외(data_collection: deny)`) : ai === 'claude' ? 'Claude 아티팩트 기능으로 정리' : '기기 안 규칙 분류기만 사용 (밖으로 나가지 않음)', !!ai)}
      ${box('목소리: ' + (v ? PROV_NAME[v] : '사용 안 함'), v === 'elevenlabs' ? '안내 문장과 이름을 가린 인수인계만 읽음 · 개인정보 패턴이 있으면 서버가 거절' : v === 'claude' ? 'Claude 음성 기능' : '화면 글자로만 안내', !!v)}
    </div>
    <div class="btns" style="justify-content:flex-end;margin-top:14px"><button class="btn sec" data-close>닫기</button><button class="btn pri" data-close data-go="settings">연결 설정</button></div>`);
}

/* ---------- 화면들 ---------- */
const VIEWS = {};
function recRow(r, opts = {}) {
  const s = subjOf(r.subjectId);
  return `<div class="row"><div class="no">#${r.no}</div><div class="body">
    <div>${(() => { const t = dispText(r.summary), n = dispName(s); return t.includes(n) ? esc(t).replace(esc(n), `<span class="who">${esc(n)}</span>`) : `<span class="who">${esc(n)}</span> · ${esc(t)}`; })()}</div>
    <div class="meta">${kDate(r.date)} ${esc(r.time)} · ${esc(r.by)}${r.ai ? ' · AI 정리' : ''}
      ${r.cats.map(c => `<span class="tag" style="background:${CATS[c]}1A;color:${CATS[c]}">${c}</span>`).join('')}
      <span class="tag pri-${r.priority}">${r.priority}</span>${r.urgent ? '<span class="tag" style="background:var(--red);color:#fff">관리자 확인</span>' : ''}</div>
    ${opts.follow && r.followup ? `<div class="meta">→ ${esc(r.followup)}</div>` : ''}
  </div></div>`;
}

VIEWS.today = () => {
  const c = counts(), t = today();
  const todayRecs = D().records.filter(r => r.date === t);
  const from = APP.todayRange === 'today' ? t : daysAgo(6);
  const rangeRecs = D().records.filter(r => r.date >= from);
  const sig = computeSignals().filter(s => !s.ack);
  const hour = new Date().getHours();
  const hi = hour < 12 ? '좋은 아침이에요' : hour < 18 ? '오후도 힘내요' : '오늘 하루 수고 많으셨어요';
  return `
  <div class="card hero" style="display:flex;gap:16px;align-items:center;background:linear-gradient(120deg,#FFF 0%,#FFF1E0 100%)">
    ${shiba('happy', 72)}
    <div style="flex:1"><div class="jua" style="font-size:20px">${hi}, 선생님!</div>
      <div class="hint" style="font-size:13.5px">${kDate(t)} · ${D().subjects.length}명 담당 · 단축키 <span class="kbd">N</span> 새 기록</div>
      <button class="fac-chip" data-act="facPick" id="facChip">${icon('home', 'style="width:15px;height:15px"')}<b>${esc(facName(D()))}</b><span>${esc(site().name)}</span>${Object.keys(APP.data.fac).length > 1 ? `<em>${Object.keys(APP.data.fac).length}곳</em>` : ''}<span class="sw">시설 바꾸기 ▾</span></button></div>
    <button class="btn pri" id="heroRecord" data-go="record">${icon('mic')}기록하기</button>
  </div>
  ${isAdmin() && !APP.memOnly && (!APP.data.lastBackup || dayDiff(APP.data.lastBackup, today()) >= 7) ? `<div class="alert-box yellow" style="margin-top:12px"><div><b>백업한 지 ${APP.data.lastBackup ? dayDiff(APP.data.lastBackup, today()) + '일' : '한 번도 안'} 됐어요</b>브라우저 데이터를 지우면 기록이 사라져요. 보안센터에서 암호화 백업을 해 두세요. <button class="btn sm sec" data-go="security" style="margin-left:6px">보안센터로</button></div></div>` : ''}
  <div class="flow">
    ${[['record', '①', '기록', `오늘 ${todayRecs.length}건`], ['record', '②', '확인', `대기 ${c.record}건`], ['handover', '③', '인수인계', `안 읽음 ${c.handover}건`], ['docs', '④', '서류', `서류함 ${(D().docs || []).filter(d => !d.deleted).length}건`]].map(([g, n, t, d], i) => `${i ? '<span class="flow-sep">→</span>' : ''}<button class="flow-step" data-go="${g}"><span class="fn">${n}</span><span><b>${t}</b><small>${d}</small></span></button>`).join('')}
  </div>
  <div class="grid g4" style="margin-top:16px">
    <div class="card stat" data-go="record"><span class="lbl"><i class="dot" style="background:var(--shiba)"></i>오늘 기록</span><span class="num">${todayRecs.length}<small>건</small></span><span class="hint">확인 완료된 기록</span></div>
    <div class="card stat" data-go="record"><span class="lbl"><i class="dot" style="background:var(--yellow)"></i>확인 대기</span><span class="num">${c.record}<small>건</small></span><span class="hint">AI 정리 후 확인 전</span></div>
    <div class="card stat" data-go="handover"><span class="lbl"><i class="dot" style="background:var(--blue)"></i>읽지 않은 인수인계</span><span class="num">${c.handover}<small>건</small></span><span class="hint">읽고 확인을 눌러 주세요</span></div>
    <div class="card stat" data-go="signals"><span class="lbl"><i class="dot" style="background:var(--red)"></i>주의 신호</span><span class="num" style="color:${sig.length ? 'var(--red)' : 'inherit'}">${sig.length}<small>명</small></span><span class="hint">확인 요청 (판단 아님)</span></div>
  </div>
  <div class="sec-title"><h2>분류별 기록</h2><span class="grow"></span>
    <div class="seg"><button class="${APP.todayRange === 'today' ? 'on' : ''}" data-act="todayRange" data-v="today">오늘</button><button class="${APP.todayRange === 'week' ? 'on' : ''}" data-act="todayRange" data-v="week">최근 7일</button></div></div>
  <div class="cat-grid">${Object.keys(CATS).filter(k => k !== '기타').map(k => {
    const rs = rangeRecs.filter(r => r.cats.includes(k));
    const last = rs[rs.length - 1];
    return `<div class="cat-card" data-act="catJump" data-cat="${k}"><div class="hd"><i class="dot" style="background:${CATS[k]}"></i>${k}<span class="n">${rs.length}</span></div><div class="ln">${last ? esc(whoText(subjOf(last.subjectId), dispText(last.summary))) : '없음'}</div></div>`;
  }).join('')}</div>
  <div class="grid g3" style="margin-top:16px">
    ${tasksCard()}
    <div class="card"><h3>최근 기록</h3><div class="rows">${D().records.slice(-5).reverse().map(r => recRow(r)).join('') || '<div class="empty">아직 기록이 없어요</div>'}</div></div>
    <div class="card"><h3>주의 신호</h3><p class="hint">기관이 정한 기준에 닿은 대상자예요.</p>
      ${sig.length ? sig.slice(0, 4).map(x => `<div class="row" data-go="signals" style="cursor:pointer"><div class="avatar" style="background:${x.s.color};width:34px;height:34px;font-size:13px">${esc(dispName(x.s)[0])}</div><div class="body"><div class="who">${esc(dispName(x.s))}</div><div class="meta">${x.reasons.map(r => esc(r.t)).join(' · ')}</div></div></div>`).join('') : '<div class="empty">확인할 신호가 없어요</div>'}
    </div>
  </div>`;
};

function openTasks() { const from = daysAgo(6); return D().records.filter(r => r.followup && !r.done && r.date >= from).sort((a, b) => (PRI[a.priority] - PRI[b.priority]) || b.no - a.no); }
function tasksCard() {
  const t = openTasks();
  return `<div class="card"><h3>할 일 <span class="tag pri-보통">${t.length}</span></h3><p class="hint">기록의 "다음에 할 일"이 여기 모여요.</p>
    <div class="rows">${t.slice(0, 6).map(r => `<label class="row task" style="cursor:pointer"><input type="checkbox" data-task="${r.id}" style="margin-top:4px;accent-color:var(--green);width:18px;height:18px"><div class="body"><div style="font-size:14px">${esc(r.followup)}</div><div class="meta">${esc(dispName(subjOf(r.subjectId)))} · #${r.no} · <span class="tag pri-${r.priority}">${r.priority}</span></div></div></label>`).join('') || '<div class="empty">밀린 할 일이 없어요</div>'}</div></div>`;
}
const QUICK = {
  child: ['식사 잘 함', '간식 절반 남김', '숙제 완료', '프로그램 적극 참여', '친구와 갈등', '기분이 좋아 보임', '결석', '보호자 연락함'],
  welfare: ['전화 상담', '가정방문', '서비스 연계 안내', '식사 거름', '기분이 우울하다고 함', '건강 상태 양호', '복약 확인', '가족과 통화'],
  facility: ['식사 양호', '식사 절반', '투약 완료', '컨디션 양호', '기침', '낙상 위험', '프로그램 참여', '가족 면회']
};
const EXAMPLES = {
  child: ['하준이 오늘 친구랑 다퉈서 울었고 간식은 절반만 먹음. 서윤이는 받아쓰기 100점 받아서 신남.', '도윤이 오늘도 결석, 보호자 010-1234-5678 통화 안 됨.', '지아 숙제 다 하고 독서 프로그램 적극 참여함.'],
  welfare: ['영숙 어르신 전화 상담, 요즘 잠을 못 주무신다고 하심. 준호 씨는 면접 일정 잡힘.', '미란 씨 서울시 마포구 월드컵로 123 이사 예정이라 연계 기관 변경 필요.', '태식 씨 혈압약 복용 잘 하고 계심.'],
  facility: ['순자 어르신 아침 절반 드시고 기침하심. 덕수 어르신은 산책 중 넘어지실 뻔함.', '말순 어르신 저녁 약 복용 완료, 컨디션 양호.', '영길 어르신 프로그램 참여 거부, 짜증 내심.']
};
VIEWS.record = () => {
  const dict = APP.caps.dictation, ai = aiProvider();
  return `<div class="rec-wrap">
  <div class="card">
    <h3>1. 누구에 대한 기록인가요?</h3><p class="hint">한 번에 여러 명 이야기를 해도 이름을 보고 나눠 드려요.</p>
    <div class="subj-pick" style="margin:10px 0 12px"><button class="${!APP.recSubj ? 'on' : ''}" data-act="recSubj" data-id="">자동으로 찾기</button>${D().subjects.map(s => `<button class="${APP.recSubj === s.id ? 'on' : ''}" data-act="recSubj" data-id="${s.id}" title="${s.consent === 'yes' ? '개인정보 동의 확인' : '동의 미확인: AI로 보내지 않아요'}">${esc(dispName(s))}${s.consent === 'yes' ? '' : ' <span class="nc">동의 미확인</span>'}</button>`).join('')}</div>
    <div class="notice">${icon('shield', 'style="width:16px;height:16px;flex:none;color:var(--green)"')}<span>관찰한 사실을 짧게 적어 주세요. 주민번호·주소·병명 같은 민감정보는 서비스에 꼭 필요할 때만 적어요. 기록은 이 기기에 암호화돼 저장돼요.</span></div>
    <h3>2. 말하거나 적어 주세요</h3>
    <div class="mic-row" style="margin-top:10px">
      <button class="mic ${APP.listening ? 'live' : ''}" id="micBtn" data-act="mic" ${dict ? '' : 'disabled style="opacity:.4;cursor:not-allowed"'} aria-label="말로 기록하기">${icon('mic')}</button>
      <div><div class="t" id="micT">${dict ? (APP.listening ? '듣고 있어요… 다시 누르면 멈춰요' : '눌러서 말하기') : '이 화면에서는 글자로 적어 주세요'}</div>
      <div class="s">${dict ? '음성은 글자로 바뀐 뒤 저장하지 않아요' : '음성 입력은 Chrome이나 Claude 데스크톱 앱에서 열면 켜져요'}</div></div>
    </div>
    <textarea class="inp" id="recText" placeholder="예) 하준이 오늘 친구랑 다퉈서 울었고 간식은 절반만 먹음">${esc(APP.recText)}</textarea>
    <div class="examples"><span class="hint" style="align-self:center">빠른 문구:</span>${QUICK[D().site].map(q => `<button data-act="quick" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>
    <div class="examples"><span class="hint" style="align-self:center">예시:</span>${EXAMPLES[D().site].map((e, i) => `<button data-act="example" data-i="${i}">${esc(e.slice(0, 22))}…</button>`).join('')}</div>
    <div class="sec-title" style="margin:18px 0 8px"><h2 style="font-size:14px">${icon('shield', 'style="width:16px;height:16px;color:var(--green)"')} AI에 보낼 내용 미리보기</h2><span class="grow"></span><span class="chip ${ai ? 'safe' : ''}">${ai ? esc(PROV_NAME[ai]) + ' AI 정리' : '기기 안 규칙 정리'}</span></div>
    <div class="preview" id="aiPreview">아직 입력이 없어요</div>
    <div id="removedNote"></div>
    <div class="btns" style="margin-top:14px;justify-content:flex-end">
      <button class="btn sec" data-act="clearRec">지우기</button>
      <button class="btn pri" data-act="organize" ${APP.aiBusy ? 'disabled' : ''}>${APP.aiBusy ? '<span class="spinner"></span>정리하는 중' : icon('spark') + '보리야, 정리해줘'}</button>
    </div>
  </div>
  <div class="card">
    <h3>3. 확인하고 저장하기 <span class="tag pri-보통" style="margin-left:4px">${APP.drafts.length}건 대기</span></h3>
    <p class="hint">확인을 눌러야만 저장돼요. 고칠 곳이 있으면 바로 고쳐 주세요.</p>
    <div style="margin-top:12px">${APP.drafts.length ? APP.drafts.map(draftCard).join('') : `<div class="empty">${shiba('normal', 64)}<br>정리된 기록이 여기에 나타나요</div>`}</div>
  </div></div>`;
};
function draftCard(d, i) {
  const S = site();
  return `<div class="draft ${d.urgent ? 'urgent' : ''}" data-i="${i}">
    <div class="dh"><select class="inp" style="width:auto;padding:6px 10px" data-draft="subjectId" data-i="${i}"><option value="">대상자 선택</option>${D().subjects.map(s => `<option value="${s.id}" ${d.subjectId === s.id ? 'selected' : ''}>${esc(dispName(s))}</option>`).join('')}</select>
      <select class="inp" style="width:auto;padding:6px 10px" data-draft="priority" data-i="${i}">${['높음', '보통', '낮음'].map(p => `<option ${d.priority === p ? 'selected' : ''}>${p}</option>`).join('')}</select>
      <span class="hint">${d.ai ? esc(d.prov || 'AI') + ' 정리' : '기기 안 규칙 정리'}</span></div>
    ${d.urgent ? `<div class="alert-box red">${icon('bell', 'style="width:20px;height:20px;flex:none"')}<div><b>${S.head}님 즉시 확인이 필요한 표현이 있어요</b>앱은 판단하지 않아요. 아동·노인 학대가 의심되면 신고의무자로서 기관 절차에 따라 112 또는 관할 기관에 신고해야 해요. 이 기록은 관리자 확인 표시로 저장돼요.</div></div>` : ''}
    <div class="cat-toggles">${Object.keys(CATS).map(c => `<button class="${d.cats.includes(c) ? 'on' : ''}" style="${d.cats.includes(c) ? `background:${CATS[c]};border-color:${CATS[c]}` : ''}" data-act="draftCat" data-i="${i}" data-c="${c}">${c}</button>`).join('')}</div>
    <textarea class="inp" data-draft="summary" data-i="${i}">${esc(dispText(d.summary))}</textarea>
    <input class="inp" style="margin-top:8px" data-draft="followup" data-i="${i}" placeholder="다음에 할 일 (선택)" value="${esc(d.followup || '')}">
    <details style="margin-top:8px;font-size:12.5px;color:var(--ink3)"><summary>원문 보기</summary><div class="preview" style="margin-top:6px">${esc(dispText(d.raw))}</div></details>
    <div class="btns" style="margin-top:10px;justify-content:flex-end"><button class="btn sm dng" data-act="dropDraft" data-i="${i}">버리기</button><button class="btn sm ok" data-act="saveDraft" data-i="${i}">${icon('check')}확인하고 저장</button></div>
  </div>`;
}
function updatePreview() {
  const box = $('#aiPreview'); if (!box) return;
  const txt = ($('#recText') || {}).value || '';
  if (!txt.trim()) { box.textContent = '아직 입력이 없어요'; $('#removedNote').innerHTML = ''; return; }
  const p = pseudonymize(txt, D().subjects);
  box.innerHTML = esc(p.text).replace(/(대상자(?:[A-Z]|\d{2,3}))/g, '<mark>$1</mark>').replace(/(\[[^\]]+ 삭제\])/g, '<mark>$1</mark>');
  const urgent = URGENT.some(k => txt.includes(k));
  $('#removedNote').innerHTML = (p.removed.length ? `<div class="alert-box blue">${icon('shield', 'style="width:18px;height:18px;flex:none"')}<div>${esc(p.removed.join(', '))}을(를) 찾아서 가렸어요. 별명·학교·드문 병명처럼 누군지 알 수 있는 말이 더 있으면 직접 빼 주세요.</div></div>` : '')
    + (urgent ? `<div class="alert-box red">${icon('bell', 'style="width:18px;height:18px;flex:none"')}<div><b>긴급 표현 감지</b>AI 결과와 상관없이 관리자 확인 표시가 붙어요.</div></div>` : '');
}

async function organize() {
  const raw = ($('#recText').value || '').trim();
  if (!raw) { logiSay('먼저 한마디 남겨 주세요! 예시 버튼을 눌러 봐도 좋아요.', 'think'); return; }
  const subs = D().subjects;
  const p = pseudonymize(raw, subs);
  APP.aiBusy = true; APP.recText = raw; render();
  logiSay('이름은 가리고 정리하는 중이에요…', 'think');
  let drafts = null;
  let prov = aiProvider();
  const mentioned = D().subjects.filter(sb => raw.includes(sb.name) || raw.includes(givenName(sb.name)) || APP.recSubj === sb.id);
  const noConsent = mentioned.filter(sb => sb.consent !== 'yes');
  if (prov && noConsent.length) { prov = null; audit('AI 전송 차단', `동의 미확인 대상자 ${noConsent.map(x => x.code).join(', ')} → 기기 안 규칙으로 정리`); toast('동의가 확인되지 않은 대상자가 있어 AI로 보내지 않고 기기 안에서 정리했어요'); }
  if (prov && !(await ensureXfer('AI 정리'))) prov = null;
  if (prov) {
    try {
      audit('AI 전송', `${PROV_NAME[prov]} · 가명 처리된 ${p.text.length}자 (실명 0개${p.removed.length ? ', 삭제: ' + p.removed.join('/') : ''})`);
      const prompt = `너는 사회복지 현장 기록을 정리하는 보조 도구다. 진단·판단·추측·낙인 표현을 쓰지 말고 관찰한 사실만 짧게 정리한다.
대상자 코드: ${subs.map(s => `${s.code}(${s.tag})`).join(', ')}${APP.recSubj ? `\n선택된 대상자: ${subjOf(APP.recSubj).code}` : ''}
분류는 다음 중에서만 고른다: ${Object.keys(CATS).join(', ')}
중요도: 높음(안전·건강 위험, 투약 문제, 결석 반복) / 보통(정서·행동·건강 변화) / 낮음(일상).
아래 기록을 대상자별로 나누어 JSON만 출력한다. 다른 글은 쓰지 않는다.
형식: {"entries":[{"subject":"대상자A","categories":["정서"],"priority":"보통","summary":"대상자 코드를 주어로 한 관찰 사실 1~2문장","followup":"다음 근무자가 할 일 1문장 또는 빈 문자열"}]}
기록: """${p.text}"""`;
      const res = await aiAsk('organize', prompt); APP.aiProv = res.provider;
      const m = (res.text || '').match(/\{[\s\S]*\}/);
      const j = JSON.parse(m[0]);
      drafts = (j.entries || []).map(e => {
        const sb = subs.find(s => s.code === String(e.subject || '').trim());
        const cats = (e.categories || []).filter(c => CATS[c]).slice(0, 3);
        // 긴급 판단은 AI가 아니라 기기 안 키워드 규칙으로만
        return { subjectId: sb ? sb.id : (APP.recSubj || ''), cats: cats.length ? cats : ['기타'], priority: PRI[e.priority] !== undefined ? e.priority : '보통', summary: String(e.summary || '').slice(0, 300), followup: String(e.followup || '').slice(0, 200), raw, ai: true, prov: res.provider };
      });
      if (!drafts.length) drafts = null;
    } catch (e) {
      if (e && e.code === 'not_granted') { D().settings.ai = false; persist(); }
      if (e && e.code === 'auth') showGateLater();
      if (e && e.code === 'http_429') toast('무료 AI 모델이 붐벼서 이번엔 기기 안 규칙으로 정리했어요');
      else if (e && /^http_5/.test(e.code || '')) toast('AI 서버가 응답하지 않아 기기 안 규칙으로 정리했어요');
      drafts = null;
    }
  }
  if (!drafts) {
    const groups = APP.recSubj ? { [APP.recSubj]: [raw] } : splitBySubject(raw, subs);
    drafts = Object.entries(groups).map(([sid, sents]) => {
      const t = sents.join(' ');
      const r = ruleClassify(t);
      return { subjectId: sid === '_' ? '' : sid, cats: r.cats, priority: r.priority, summary: pseudonymize(t, subs).text, followup: r.followup, raw: t, ai: false };
    });
  }
  drafts.forEach(d => {
    const src = d.ai ? raw : d.raw;
    d.urgent = URGENT.some(k => src.includes(k));
    if (d.urgent) d.priority = '높음';
    d.id = uid();
  });
  APP.drafts.push(...drafts);
  APP.recText = ''; APP.aiBusy = false;
  render();
  const urg = drafts.some(d => d.urgent);
  logiSay(urg ? `${site().head}님께 바로 확인을 부탁드려야 하는 기록이 있어요. 내용을 꼭 확인해 주세요.` : `${drafts.length}건으로 나눠 정리했어요! 맞는지 보고 "확인하고 저장"을 눌러 주세요.`, urg ? 'alert' : 'happy');
}

const CONSENT = { yes: ['동의 확인', 'var(--green-l)', 'var(--green)'], unknown: ['동의 미확인', 'var(--yellow-l)', '#8A6A00'], no: ['동의 거부', 'var(--red-l)', 'var(--red)'] };
const consentTag = s => { const c = CONSENT[s.consent || 'unknown']; return `<span class="tag" style="background:${c[1]};color:${c[2]}">${c[0]}</span>`; };
VIEWS.subjects = () => {
  const sel = APP.selSubj ? subjOf(APP.selSubj) : null;
  const list = `<div class="sec-title" style="margin-top:0"><h2>${esc(site().who)} ${D().subjects.length}명</h2><span class="hint">동의가 확인되지 않은 대상자 기록은 AI로 보내지 않아요</span><span class="grow"></span><button class="btn sm pri" data-act="subjEdit" data-id="">${icon('plus')}대상자 등록</button></div><div class="subj-grid">${D().subjects.map(s => {
    const rs = D().records.filter(r => r.subjectId === s.id);
    const last = rs[rs.length - 1];
    return `<div class="subj-card ${APP.selSubj === s.id ? 'on' : ''}" data-act="selSubj" data-id="${s.id}"><div class="avatar" style="background:${s.color}">${esc(dispName(s)[0])}</div><div><div style="font-weight:700">${esc(dispName(s))} <span class="hint">${esc(s.tag)}</span></div><div class="hint">기록 ${rs.length}건${last ? ' · 최근 ' + kDate(last.date) : ''}</div><div style="margin-top:3px">${consentTag(s)}</div></div></div>`;
  }).join('')}</div>`;
  if (!sel) return list + `<div class="empty" style="margin-top:20px">대상자를 누르면 기록 흐름을 볼 수 있어요</div>`;
  const rs = D().records.filter(r => r.subjectId === sel.id && (APP.subjCat === '전체' || r.cats.includes(APP.subjCat))).slice().reverse();
  const un = isUnmasked(sel.id);
  return list + `<div class="card" style="margin-top:16px">
    <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap"><div class="avatar" style="background:${sel.color}">${esc(dispName(sel)[0])}</div>
      <div style="flex:1"><div class="jua" style="font-size:20px">${esc(dispName(sel))} ${consentTag(sel)}</div><div class="hint">${esc(sel.tag)} · AI 전송 코드 ${esc(sel.code)}${sel.consentAt ? ' · 동의일 ' + esc(sel.consentAt) : ''}</div></div>
      <button class="btn sm sec" data-act="subjEdit" data-id="${sel.id}">정보·동의 수정</button>
      ${un ? `<span class="chip" style="background:var(--red-l);color:var(--red)">${icon('eye', 'style="width:13px;height:13px"')} 실명 표시 중 (30초)</span>` : `<button class="btn sm sec" data-act="unmask" data-id="${sel.id}">${icon('eye')}실명 보기</button>`}
      <button class="btn sm pri" data-act="recFor" data-id="${sel.id}">${icon('plus')}기록 추가</button></div>
    <div class="cat-toggles" style="margin:14px 0">${['전체', ...Object.keys(CATS)].map(c => `<button class="${APP.subjCat === c ? 'on' : ''}" style="${APP.subjCat === c ? `background:${CATS[c] || 'var(--ink)'};border-color:${CATS[c] || 'var(--ink)'}` : ''}" data-act="subjCat" data-c="${c}">${c}</button>`).join('')}</div>
    <div class="timeline">${rs.map(r => `<div class="tl-item"><div class="tl-date">${kDate(r.date)} ${esc(r.time)} · #${r.no} · ${esc(r.by)}</div>
      <div style="margin:2px 0 4px">${esc(dispText(r.summary))}</div>
      <div class="meta" style="font-size:12px;color:var(--ink3);display:flex;gap:6px;flex-wrap:wrap">${r.cats.map(c => `<span class="tag" style="background:${CATS[c]}1A;color:${CATS[c]}">${c}</span>`).join('')}<span class="tag pri-${r.priority}">${r.priority}</span>${r.followup ? '→ ' + esc(r.followup) : ''}</div></div>`).join('') || '<div class="empty">이 분류의 기록이 없어요</div>'}</div></div>`;
};

VIEWS.handover = () => {
  const cur = D().handovers[0];
  const cands = handoverCandidates();
  const itemHtml = (rid, i) => { const r = D().records.find(x => x.id === rid); if (!r) return ''; const s = subjOf(r.subjectId);
    return `<div class="ho-item ${r.urgent || r.priority === '높음' ? 'urgent' : ''}"><div class="rank">${i + 1}</div><div style="flex:1"><div>${esc(whoText(s, dispText(r.summary)))}</div>
      <div class="hint" style="margin-top:3px">${kDate(r.date)} ${esc(r.time)} · #${r.no} · ${r.cats.join(', ')} · <span class="tag pri-${r.priority}">${r.priority}</span></div>${r.followup ? `<div style="margin-top:4px;font-size:13.5px;color:var(--shiba-d);font-weight:600">→ ${esc(r.followup)}</div>` : ''}</div></div>`; };
  return `<div class="grid g2" style="grid-template-columns:1.3fr .7fr">
    <div class="card">${cur ? `
      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><h3 style="flex:1">${kDate(cur.date)} ${esc(cur.at)} 인수인계 <span class="hint">· ${esc(cur.by)} 작성</span></h3>
        ${voiceProvider() ? `<button class="btn sm sec" data-act="readAloud">${icon('sound')}보리가 읽어주기</button>` : ''}</div>
      <p class="hint">중요도 순으로 꼭 알아야 할 ${cur.items.length}가지예요.</p>
      <div style="margin-top:12px">${cur.items.map(itemHtml).join('') || '<div class="empty">넘길 내용이 없어요</div>'}</div>
      ${cur.readAt ? `<div class="readbar">${icon('check', 'style="width:20px;height:20px"')} ${esc(cur.readAt)}에 읽음 확인 완료</div>` : `<button class="btn ok" style="width:100%;margin-top:6px" data-act="readHo">${icon('check')}모두 읽었어요 (확인)</button>`}`
      : '<div class="empty">아직 인수인계가 없어요</div>'}</div>
    <div class="card"><h3>내 근무 마치기</h3><p class="hint">최근 이틀 동안 확인된 기록 중 중요한 ${cands.length}건으로 브리핑을 만들어요.</p>
      <div class="rows" style="margin:10px 0">${cands.map(r => `<div class="row" style="padding:8px 0"><div class="no">#${r.no}</div><div class="body" style="font-size:13px">${(() => { const t = whoText(subjOf(r.subjectId), dispText(r.summary)); return esc(t.length > 40 ? t.slice(0, 40) + '…' : t); })()}</div></div>`).join('') || '<div class="empty">최근 기록이 없어요</div>'}</div>
      <button class="btn pri" style="width:100%" data-act="makeHo" ${cands.length ? '' : 'disabled'}>${icon('swap')}브리핑 만들어 넘기기</button>
      <h3 style="margin-top:22px">지난 인수인계</h3>
      ${D().handovers.slice(1, 6).map(h => `<div class="row" style="padding:8px 0;font-size:13px"><div class="body">${kDate(h.date)} ${esc(h.at)} · ${esc(h.by)} · ${h.items.length}건</div><span class="tag ${h.readAt ? '' : 'pri-높음'}" style="${h.readAt ? 'background:var(--green-l);color:var(--green)' : ''}">${h.readAt ? '읽음' : '안 읽음'}</span></div>`).join('') || '<div class="hint">없음</div>'}
    </div></div>`;
};

VIEWS.docs = () => {
  const S = site();
  if (!APP.docType) APP.docType = S.docs[0][0];
  const lib = D().docs || [];
  const tabs = `<div class="seg doc-tabs" style="margin-bottom:16px"><button class="${APP.docTab === 'make' ? 'on' : ''}" data-act="docTab" data-v="make">${icon('spark', 'style="width:15px;height:15px;vertical-align:-3px"')} 초안 만들기</button><button class="${APP.docTab === 'lib' ? 'on' : ''}" data-act="docTab" data-v="lib">${icon('doc', 'style="width:15px;height:15px;vertical-align:-3px"')} 서류함 ${lib.filter(d => !d.deleted).length}</button></div>`;
  if (APP.docTab === 'lib') return tabs + libView(lib);
  const perSubj = ['counsel', 'case', 'life'].includes(APP.docType);
  const ai = aiProvider();
  return tabs + `<div class="card">
    <div class="field"><label>① 양식</label><div class="seg">${S.docs.map(([k, n]) => `<button class="${APP.docType === k ? 'on' : ''}" data-act="docType" data-v="${k}">${n}</button>`).join('')}</div></div>
    <div style="display:flex;gap:16px;flex-wrap:wrap;align-items:flex-end">
      <div class="field"><label>② 기간</label><div class="seg">${[['week', '최근 7일'], ['month', '최근 30일'], ['all', '전체']].map(([k, n]) => `<button class="${APP.docRange === k ? 'on' : ''}" data-act="docRange" data-v="${k}">${n}</button>`).join('')}</div></div>
      ${perSubj ? `<div class="field"><label>대상자</label><select class="inp" data-act-change="docSubj" style="width:auto"><option value="all">전체</option>${D().subjects.map(s => `<option value="${s.id}" ${APP.docSubj === s.id ? 'selected' : ''}>${esc(dispName(s))}</option>`).join('')}</select></div>` : ''}
      <div class="field"><label>이름</label><label style="display:flex;gap:8px;align-items:center;font-weight:600;color:var(--ink)"><span class="switch"><input type="checkbox" data-act-change="docMask" ${APP.docMask ? 'checked' : ''}><span></span></span>가린 이름으로 만들기</label></div>
    </div>
    <div class="field"><label>③ 서류 방향 (선택)</label><input class="inp" id="docDir" maxlength="80" placeholder="예) 정서 변화와 보호자 연락 위주로, 다음 달 계획까지" value="${esc(APP.docDir)}"><span class="hint">AI로 다듬을 때 이 방향으로 순서와 강조를 정해요. 기록에 없는 내용은 [AI 보충]으로 따로 표시돼요.</span></div>
    <div class="btns"><button class="btn pri" data-act="genDoc">${icon('doc')}초안 만들기</button>${ai ? `<button class="btn sec" data-act="polishDoc" ${APP.docOut && !APP.docBusy ? '' : 'disabled'}>${APP.docBusy ? '<span class="spinner" style="border-color:rgba(0,0,0,.15);border-top-color:var(--shiba)"></span>다듬는 중' : icon('spark') + esc(PROV_NAME[ai]) + '로 문장 다듬기'}</button>` : ''}</div>
  </div>
  ${APP.docOut ? `<div class="sec-title"><h2>④ 초안</h2><div class="seg" style="margin-left:6px"><button class="${APP.docView === 'preview' ? 'on' : ''}" data-act="docView" data-v="preview">미리보기</button><button class="${APP.docView === 'edit' ? 'on' : ''}" data-act="docView" data-v="edit">고치기</button></div><span class="grow"></span><button class="btn sm pri" data-act="saveDoc">${icon('check')}서류함에 저장</button><button class="btn sm sec" data-act="copyDoc">${icon('copy')}복사</button><button class="btn sm sec" data-act="dlDoc">${icon('dl')}.txt</button><button class="btn sm sec" data-act="dlCsv">${icon('dl')}기록 표</button></div>
    ${APP.docView === 'edit' ? `<textarea class="doc-out inp" id="docOut" style="width:100%;min-height:440px;font-family:inherit">${esc(APP.docOut)}</textarea>` : `<div class="doc-out" id="docPrev">${docPreviewHtml(APP.docOut)}</div>`}
    <p class="hint" style="margin-top:8px"><span class="ref">#3</span> 은 원본 기록 번호예요. 누르면 근거 기록이 열려요. <span class="aiadd">AI 보충</span> 줄은 기록에 없는 내용이라 꼭 확인해 주세요.</p>` : `<div class="empty" style="margin-top:24px">${shiba('normal', 64)}<br>양식과 기간을 고르고 "초안 만들기"를 눌러 주세요</div>`}`;
};
function docPreviewHtml(t) {
  return String(t).split('\n').map(line => {
    let h = esc(line).replace(/\[#(\d+)\]/g, '<button class="ref" data-act="refShow" data-no="$1">#$1</button>');
    if (/^\s*\[AI 보충\]/.test(line)) h = `<span class="aiadd-line">${h.replace('[AI 보충]', '<span class="aiadd">AI 보충</span>')}</span>`;
    return h;
  }).join('\n');
}
function libView(lib) {
  const q = APP.libQ.trim(), f = APP.libFilter, wk = daysAgo(6);
  let list = lib.filter(d => f === 'trash' ? d.deleted : !d.deleted);
  if (f === 'star') list = list.filter(d => d.star);
  if (f === 'recent') list = list.filter(d => d.created.slice(0, 10) >= wk);
  if (q) list = list.filter(d => (d.title + d.content).includes(q));
  list = list.slice().sort((a, b) => b.created.localeCompare(a.created));
  const cnt = k => k === 'trash' ? lib.filter(d => d.deleted).length : k === 'star' ? lib.filter(d => !d.deleted && d.star).length : k === 'recent' ? lib.filter(d => !d.deleted && d.created.slice(0, 10) >= wk).length : lib.filter(d => !d.deleted).length;
  return `<div class="card"><div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
      <input class="inp" id="libQ" style="flex:1;min-width:200px" placeholder="제목·내용에서 찾기" value="${esc(APP.libQ)}">
      <div class="seg">${[['all', '전체'], ['recent', '최근 7일'], ['star', '중요'], ['trash', '휴지통']].map(([k, n]) => `<button class="${f === k ? 'on' : ''}" data-act="libFilter" data-v="${k}">${n} ${cnt(k)}</button>`).join('')}</div></div>
    <div class="rows" style="margin-top:10px">${list.map(d => `<div class="row"><div class="body">
      <div style="font-weight:700">${d.star ? '<span style="color:var(--yellow)">★</span> ' : ''}${esc(d.title)} <span class="tag" style="background:${d.masked ? 'var(--green-l);color:var(--green)' : 'var(--red-l);color:var(--red)'}">${d.masked ? '가린 이름' : '실명'}</span>${d.ai ? ` <span class="tag" style="background:var(--yellow-l);color:#8A6A00">${esc(d.ai)} 다듬음</span>` : ''}</div>
      <div class="meta">${esc(localTs(d.created))} · ${esc(d.range)} · 근거 ${(d.content.match(/\[#\d+\]/g) || []).length}개${d.deleted ? ' · 휴지통' : ''}</div></div>
      <div class="btns">${d.deleted ? `<button class="btn sm sec" data-act="libRestore" data-id="${d.id}">되살리기</button>${isAdmin() ? `<button class="btn sm dng" data-act="libPurge" data-id="${d.id}">영구 삭제</button>` : ''}` : `<button class="btn sm sec" data-act="libOpen" data-id="${d.id}">미리보기</button><button class="btn sm sec" data-act="libStar" data-id="${d.id}">${d.star ? '중요 해제' : '★ 중요'}</button><button class="btn sm sec" data-act="libDl" data-id="${d.id}">${icon('dl')}</button><button class="btn sm dng" data-act="libDel" data-id="${d.id}">${icon('trash')}</button>`}</div></div>`).join('') || `<div class="empty">${f === 'trash' ? '휴지통이 비어 있어요' : '저장된 서류가 없어요. 초안을 만들고 "서류함에 저장"을 눌러 주세요'}</div>`}</div>
    <p class="hint" style="margin-top:10px">지운 서류는 휴지통으로 가서 되살릴 수 있어요. 영구 삭제는 관리자만 할 수 있고 열람 기록에 남아요.</p></div>`;
}
function genDoc() {
  const S = site(), t = APP.docType, mask = APP.docMask;
  const from = APP.docRange === 'week' ? daysAgo(6) : APP.docRange === 'month' ? daysAgo(29) : '0000';
  let recs = D().records.filter(r => r.confirmed && r.date >= from);
  const nm = s => s ? (mask ? maskName(s.name) : s.name) : '미지정';
  const tx = r => { const subs = D().subjects; let o = pseudonymize(r.summary, subs).text; subs.forEach(s => { o = o.split(s.code).join(nm(s)); }); return o; };
  const title = S.docs.find(d => d[0] === t)[1].replace(/ \(.+\)/, '');
  const range = APP.docRange === 'all' ? '전체 기간' : `${(recs[0] || {}).date || from} ~ ${today()}`;
  let L = [`${title}`, `기관: ${D().settings.orgName || '(기관 이름)'} · ${S.name}`, `기간: ${range}`, `작성일: ${today()}`, `※ 케어로그 자동 초안입니다. 담당자가 확인하고 고친 뒤 사용하세요. [#번호]는 원본 기록 번호입니다.`, ''];
  if (['counsel', 'case', 'life'].includes(t)) {
    const subs = APP.docSubj === 'all' ? D().subjects : [subjOf(APP.docSubj)];
    subs.forEach(s => {
      const rs = recs.filter(r => r.subjectId === s.id); if (!rs.length) return;
      L.push(`■ ${nm(s)} (${s.tag}) — 기록 ${rs.length}건`);
      Object.keys(CATS).forEach(c => { const cr = rs.filter(r => r.cats[0] === c); if (!cr.length) return; L.push(`  [${c}]`); cr.forEach(r => L.push(`   - ${r.date.slice(5)} ${tx(r)} [#${r.no}]`)); });
      const fu = rs.filter(r => r.followup).slice(-2); if (fu.length) { L.push('  [향후 계획]'); fu.forEach(r => L.push(`   - ${r.followup} [#${r.no}]`)); }
      L.push('');
    });
  } else if (t === 'program') {
    [...new Set(recs.map(r => r.date))].forEach(d => { L.push(`■ ${d} (${kDate(d).slice(-3)})`); recs.filter(r => r.date === d).forEach(r => L.push(`  - ${r.time} ${tx(r).includes(nm(subjOf(r.subjectId))) ? '' : nm(subjOf(r.subjectId)) + ': '}${tx(r)} [#${r.no}]`)); L.push(''); });
  } else if (t === 'incident') {
    const rs = recs.filter(r => r.cats.includes('안전') || r.cats.includes('투약') || r.urgent);
    if (!rs.length) L.push('해당 기간에 안전·투약 관련 기록이 없습니다.');
    rs.forEach((r, i) => { L.push(`${i + 1}. 발생: ${r.date} ${r.time} / 대상: ${nm(subjOf(r.subjectId))}`, `   내용: ${tx(r)} [#${r.no}]`, `   조치·계획: ${r.followup || '(담당자 작성)'}`, ''); });
  } else {
    L.push(`1. 기록 현황: 총 ${recs.length}건, 대상자 ${new Set(recs.map(r => r.subjectId)).size}명`);
    L.push('2. 분류별 건수: ' + Object.keys(CATS).map(c => [c, recs.filter(r => r.cats.includes(c)).length]).filter(x => x[1]).map(x => `${x[0]} ${x[1]}`).join(', '));
    L.push('3. 대상자별 건수: ' + D().subjects.map(s => `${nm(s)} ${recs.filter(r => r.subjectId === s.id).length}`).join(', '));
    const sig = computeSignals();
    L.push(`4. 주의 신호: ${sig.length}명 (확인 완료 ${sig.filter(x => x.ack).length}명)`);
    L.push('5. 주요 사항 (중요도 높음)'); recs.filter(r => r.priority === '높음').forEach(r => L.push(`   - ${r.date.slice(5)} ${tx(r).includes(nm(subjOf(r.subjectId))) ? '' : nm(subjOf(r.subjectId)) + ': '}${tx(r)} [#${r.no}]`));
    L.push(`6. 인수인계: ${D().handovers.length}회, 읽음 확인 ${D().handovers.filter(h => h.readAt).length}회`);
  }
  APP.docOut = L.join('\n'); APP.docAi = ''; APP.docView = 'preview';
  APP.docMeta = { title, range };
  audit('서류 초안 생성', `${title} · ${mask ? '가린 이름' : '실명'}`);
  render();
}
async function polishDoc() {
  if (!aiProvider() || !APP.docOut) return;
  if (!(await ensureXfer('서류 다듬기'))) return;
  syncDoc();
  const subs = D().subjects;
  const masked = pseudonymize(APP.docOut, subs);
  let sendTxt = masked.text; subs.forEach(s => { sendTxt = sendTxt.split(maskName(s.name)).join(s.code); });
  APP.docBusy = true; render(); logiSay('이름은 가리고 문장만 다듬는 중이에요…', 'think');
  audit('AI 전송', `${PROV_NAME[aiProvider()]} · 서류 문장 다듬기 · 가명 처리 ${sendTxt.length}자`);
  try {
    const res = await aiAsk('polish', `다음은 사회복지 기관의 서류 초안이다.
규칙: 1) 기록에 있는 사실과 [#번호]는 그대로 둔다. 2) 공문서에 맞는 간결한 문장으로 다듬는다. 3) 진단·추측·낙인 표현을 쓰지 않는다. 4) 기록에 없는 내용(종합 의견, 향후 계획 제안 등)을 더할 때는 그 줄 맨 앞에 [AI 보충]을 붙인다. 5) 대상자 코드는 그대로 둔다. 6) 다듬은 문서만 출력한다.${APP.docDir ? `\n작성 방향: ${APP.docDir}` : ''}

${sendTxt}`);
    let out = res.text || '';
    subs.forEach(s => { out = out.split(s.code).join(APP.docMask ? maskName(s.name) : s.name); });
    if (out.trim()) { APP.docOut = out.trim(); APP.docAi = res.provider; APP.docView = 'preview'; }
    logiSay('다듬었어요! 노란 "AI 보충" 줄과 [#번호] 근거를 꼭 확인해 주세요.', 'happy');
  } catch (e) { logiSay('지금은 AI를 쓸 수 없어서 초안을 그대로 둘게요.', 'think'); }
  APP.docBusy = false; render();
}
function syncDoc() { const t = $('#docOut'); if (t) APP.docOut = t.value; const d = $('#docDir'); if (d) APP.docDir = d.value; }

VIEWS.signals = () => {
  const sig = computeSignals(), R = D().rules, adm = isAdmin();
  return `<div class="grid g2" style="grid-template-columns:1.3fr .7fr">
    <div>${sig.length ? sig.map(x => `<div class="sig ${x.ack ? 'ack' : ''}">
      <div class="avatar" style="background:${x.s.color}">${esc(dispName(x.s)[0])}</div>
      <div style="flex:1"><div style="font-weight:700">${esc(dispName(x.s))} <span class="hint">${esc(x.s.tag)}</span></div>
        <ul>${x.reasons.map(r => `<li>${esc(r.t)} <span class="hint">(${r.nos.map(n => '#' + n).join(' ')})</span></li>`).join('')}</ul>
        ${x.ack ? `<div class="hint" style="margin-top:6px">${esc(x.ack.at)} 확인 · ${esc(x.ack.note || '메모 없음')}</div>` : `<div class="btns" style="margin-top:10px"><button class="btn sm ok" data-act="ackSig" data-id="${esc(x.id)}">${icon('check')}확인했어요</button><button class="btn sm sec" data-act="recFor" data-id="${x.s.id}" data-pre="상담: ">상담 기록 남기기</button><button class="btn sm sec" data-act="openSubj" data-id="${x.s.id}">기록 흐름 보기</button></div>`}
      </div></div>`).join('') : `<div class="card empty">${shiba('happy', 72)}<br>지금은 확인할 신호가 없어요</div>`}</div>
    <div class="card"><h3>알림 기준</h3><p class="hint">기준은 기관이 정해요. ${adm ? '' : '바꾸려면 관리자로 전환해 주세요.'}</p>
      <div class="rule-row"><span class="grow">살펴보는 기간</span><input class="inp" type="number" min="3" max="30" value="${R.days}" data-rule="days" ${adm ? '' : 'disabled'}><span>일</span></div>
      <div class="rule-row"><span class="grow">힘든 감정 기록</span><input class="inp" type="number" min="1" max="10" value="${R.emotion}" data-rule="emotion" ${adm ? '' : 'disabled'}><span>번 이상</span></div>
      <div class="rule-row"><span class="grow">결석</span><input class="inp" type="number" min="1" max="10" value="${R.absence}" data-rule="absence" ${adm ? '' : 'disabled'}><span>번 이상</span></div>
      <div class="rule-row"><span class="grow">식사량 감소</span><input class="inp" type="number" min="1" max="10" value="${R.meal}" data-rule="meal" ${adm ? '' : 'disabled'}><span>번 이상</span></div>
      <div class="rule-row"><span class="grow">안전·투약 기록</span><span class="hint">1번이라도</span></div>
      <div class="alert-box yellow" style="margin-top:12px"><div><b>주의 신호는 판단이 아니에요</b>담당자에게만 보이는 '한 번 봐 주세요' 요청이고, 대상자 기록이나 서류에는 낙인처럼 남지 않아요.</div></div>
    </div></div>`;
};

function privacyNotice() {
  const st = D().settings, ret = { 90: '3개월', 180: '6개월', 365: '1년', 1095: '3년' }[st.retention] || st.retention + '일';
  const rows = [
    ['수집 항목', '이름(화면에는 가림), 구분(학년·호실 등), 관찰 기록, 상담·건강·투약 등 서비스에 필요한 내용'],
    ['수집하지 않는 것', '주민등록번호, 계좌번호, 상세 주소, 음성 원본(글자로 바꾼 뒤 바로 버림)'],
    ['이용 목적', '돌봄·상담 서비스 제공, 근무자 간 인수인계, 기관 서류 작성. 종사자 평가·외부 홍보에는 쓰지 않음'],
    ['보관 기간', `${ret}. 지나면 자동 파기, 관리자는 즉시 전체 파기 가능`],
    ['해외(국외) 전송', `AI·음성 처리 때만, 실명을 코드로 바꾸고 번호·주소를 지운 문장만 해외 서비스(OpenRouter·AI 모델 회사, Anthropic, ElevenLabs)로 전송. 동의 미확인 대상자는 보내지 않음. 지금 상태: ${APP.data.xfer && APP.data.xfer.ok ? '동의함 (' + localTs(APP.data.xfer.at) + ')' : '동의 전 (기기 안에서만 정리)'}`],
    ['안전 조치', 'AES-256 암호화 저장, PIN·자동 잠금, 가린 이름, 열람 기록(위변조 검사), 화면 보호·워터마크, 내려받기 목적 기록'],
    ['정보주체 권리', '본인(보호자)은 기관에 열람·정정·삭제·처리 정지를 요청할 수 있어요'],
    ['유출이 의심되면', '즉시 잠그고, 기관 개인정보 보호책임자에게 보고한 뒤 기관 절차에 따라 신고·통지해요']
  ];
  return `<div class="card" style="margin-top:16px"><div style="display:flex;align-items:center;gap:8px"><h3 style="flex:1">개인정보 처리 안내</h3><button class="btn sm dng" data-act="breach">${icon('bell')}유출이 의심돼요</button></div>
    <p class="hint">${esc(st.orgName || '우리 기관')}의 케어로그 사용 기준이에요. 이용자·보호자에게 설명할 때 그대로 쓸 수 있어요.</p>
    <table class="log" style="margin-top:8px"><tbody>${rows.map(([k, v]) => `<tr><td style="width:140px;font-weight:700;white-space:nowrap">${k}</td><td>${esc(v)}</td></tr>`).join('')}</tbody></table></div>`;
}
VIEWS.security = () => {
  const st = D().settings, adm = isAdmin(), raw = lsGet(STORE_KEY) || '';
  let ctPeek = ''; try { ctPeek = JSON.parse(raw).ct.slice(0, 96); } catch (e) { }
  const item = (ic, t, d, right, warn) => `<div class="sec-item"><div class="ic" style="${warn ? 'background:var(--yellow-l);color:var(--yellow)' : ''}">${icon(ic)}</div><div class="grow"><div class="t">${t}</div><div class="d">${d}</div></div>${right || ''}</div>`;
  const expired = D().records.filter(r => r.date < daysAgo(st.retention)).length;
  return `<div class="grid g2">
    <div class="card"><h3>보호 장치 상태</h3>
      ${item('lock', '저장 암호화', APP.memOnly ? '이 환경은 저장을 막아서, 창을 닫으면 기록이 사라져요.' : 'AES-256-GCM · PIN에서 만든 키(PBKDF2 30만 회) · 이 기기에만 저장', `<span class="chip ${APP.memOnly ? '' : 'safe'}">${APP.memOnly ? '세션만' : '켜짐'}</span>`, APP.memOnly)}
      ${item('key', 'PIN 잠금 · 자동 잠금', '6자리, 쉬운 번호 금지, 5번 틀리면 30초 대기, 관리자 PIN 분리', `<select class="inp" style="width:auto;padding:6px 10px" data-set="lockMin">${[1, 3, 5, 10].map(m => `<option value="${m}" ${st.lockMin == m ? 'selected' : ''}>${m}분</option>`).join('')}</select>`)}
      ${item('shield', 'AI 가명 처리', '실명은 대상자A 같은 코드로, 전화·주민번호·주소는 지운 뒤 전송', '<span class="chip safe">항상 켜짐</span>')}
      ${(() => { const avail = (SRV.on && SRV.ai && SRV.authed) || APP.caps.sample; const p = aiProvider(); return item('spark', 'AI 정리 사용', avail ? `${p ? PROV_NAME[p] : 'AI'}가 분류·요약 (끄면 기기 안 규칙만 사용)` : '이 환경에서는 기기 안 규칙으로 정리해요', `<label class="switch"><input type="checkbox" data-set="ai" ${st.ai && avail ? 'checked' : ''} ${avail ? '' : 'disabled'}><span></span></label>`); })()}
      ${item('swap', '해외 전송 동의', APP.data.xfer && APP.data.xfer.ok ? `동의함 · ${esc(localTs(APP.data.xfer.at))} · 철회하면 기기 안에서만 정리` : '아직 동의 전 · AI·목소리를 처음 쓸 때 물어봐요', APP.data.xfer && APP.data.xfer.ok ? '<button class="btn sm dng" data-act="xferRevoke">철회</button>' : '<span class="chip">동의 전</span>')}
      ${item('swap', '데이터 흐름', '기기 → 가명 처리 → (서버) → AI·음성. 어디까지 무엇이 가는지 그림으로 확인', `<button class="btn sm sec" data-act="conn">보기</button>`)}
      ${item('eye', '가린 이름', '화면·서류에 김*준 형태로 표시, 실명은 사유를 적고 30초만', '<span class="chip safe">켜짐</span>')}
      ${item('clock', '보관기간', `지난 기록은 자동 파기 (지금 기한 지난 기록 ${expired}건)`, `<select class="inp" style="width:auto;padding:6px 10px" data-set="retention" ${adm ? '' : 'disabled'}>${[[90, '3개월'], [180, '6개월'], [365, '1년'], [1095, '3년']].map(([v, n]) => `<option value="${v}" ${st.retention == v ? 'selected' : ''}>${n}</option>`).join('')}</select>`)}
      ${!APP.memOnly && ctPeek ? `<details style="margin-top:12px"><summary style="cursor:pointer;font-weight:700;font-size:13.5px">실제로 저장된 모습 보기 (암호문)</summary><div class="preview" style="margin-top:8px;font-family:monospace;font-size:11.5px">${esc(ctPeek)}…</div><p class="hint">기기를 잃어버려도 PIN을 모르면 읽을 수 없어요. PIN이 짧으면 오래 걸려도 풀릴 수 있으니 6자리 이상을 쓰세요.</p></details>` : ''}
    </div>
    <div class="card"><h3>역할과 파기</h3>
      ${item('key', 'PIN 바꾸기', '데이터를 새 PIN으로 다시 암호화해요', `<button class="btn sm sec" data-act="pinChange" ${APP.memOnly ? 'disabled' : ''}>바꾸기</button>`)}
      ${item('dl', '암호화 백업', '이 기기 데이터를 암호문 그대로 파일로 저장. 열려면 PIN이 필요하니 파일은 기관 안 보안 저장소에만 두세요', `<button class="btn sm sec" data-act="backup" ${adm && !APP.memOnly ? '' : 'disabled'}>백업</button><label class="btn sm sec" style="${adm && !APP.memOnly ? '' : 'opacity:.45;pointer-events:none'}">복원<input type="file" accept=".carelog,application/json" data-act-change="restore" hidden></label>`)}
      ${item('log', '열람 기록 위변조 검사', '모든 기록이 해시 사슬(SHA-256)로 이어져 있어 고치거나 지우면 드러나요', `<button class="btn sm sec" data-act="verifyAudit">검사</button>`)}
      ${item('eye', '화면 보호·워터마크', '다른 창으로 가면 화면을 가리고, 역할·시각 워터마크를 깔아요 (조심하게 하는 장치)', `<span class="chip ${st.privacyScreen ? 'safe' : ''}">${st.privacyScreen ? '켜짐' : '꺼짐'}</span>`)}
      ${item('users', '지금 역할: ' + (adm ? '관리자' : '종사자'), adm ? '열람 기록 확인, 기준 변경, 파기를 할 수 있어요' : '관리자 기능은 PIN을 다시 입력해야 열려요', `<button class="btn sm sec" data-act="toggleRole">${adm ? '종사자로' : '관리자로'} 전환</button>`)}
      ${item('lock', '지금 잠그기', '자리를 비울 때 눌러 주세요 (단축키 L)', `<button class="btn sm sec" data-act="lock">잠그기</button>`)}
      ${item('trash', '전체 파기', '이 기기의 케어로그 데이터를 모두 지워요. 되돌릴 수 없어요.', `<button class="btn sm dng" data-act="wipe" ${adm ? '' : 'disabled'}>파기</button>`, true)}
    </div></div>
    ${privacyNotice()}
    <div class="card" style="margin-top:16px"><div style="display:flex;align-items:center;gap:8px"><h3 style="flex:1">열람 기록</h3>${adm ? `<button class="btn sm sec" data-act="dlAudit">${icon('dl')}내려받기</button>` : ''}</div>
      <p class="hint">실명 보기, AI 전송, 내려받기, 잠금 해제가 모두 남아요. 기록 하나를 고치거나 빼면 위변조 검사에서 드러나요. 다만 이 기기 안에만 있어서, PIN을 아는 사람이 전체를 새로 만드는 것까지는 막지 못해요 (서버 버전에서 보완 예정).</p>
      ${adm ? `<div style="overflow:auto;max-height:380px;margin-top:8px"><table class="log"><thead><tr><th>시각</th><th>역할</th><th>행동</th><th>내용</th></tr></thead><tbody>${D().audit.slice(0, 80).map(a => `<tr><td style="white-space:nowrap">${esc(localTs(a.t))}</td><td>${esc(a.who)}</td><td><b>${esc(a.action)}</b></td><td>${esc(a.detail)}</td></tr>`).join('')}</tbody></table></div>` : `<div class="alert-box blue" style="margin-top:8px"><div>열람 기록 전체는 관리자만 볼 수 있어요. 지금까지 ${D().audit.length}건이 쌓였어요.</div></div>`}
    </div>`;
};

VIEWS.settings = () => {
  const st = D().settings;
  const sw = (k, t, d) => `<div class="sec-item"><div class="grow"><div class="t">${t}</div><div class="d">${d}</div></div><label class="switch"><input type="checkbox" data-set="${k}" ${st[k] ? 'checked' : ''}><span></span></label></div>`;
  return `<div class="grid g2"><div class="card"><h3>화면과 보리</h3>
    ${sw('bigText', '큰 글씨', '글씨와 버튼을 키워요')}
    ${sw('logi', '보리 보이기', '안내하는 시바견을 화면에 띄워요')}
    ${sw('privacyScreen', '화면 보호', '다른 창으로 가거나 자리를 비우면 화면을 흐리게 가려요')}
    ${sw('watermark', '화면 워터마크', '역할·시각을 옅게 깔아, 화면을 찍어 돌리는 일을 조심하게 해요 (완전히 막지는 못해요)')}
    <div class="field" style="margin-top:12px"><label>기관 이름 (서류·안내문에 표시)</label><input class="inp" data-set-s="orgName" maxlength="40" placeholder="예) 행복종합사회복지관" value="${esc(st.orgName || '')}"></div>
    ${sw('logiVoice', '보리 목소리', voiceProvider() ? `${PROV_NAME[voiceProvider()]} 목소리로 안내를 읽어요` : '이 환경에서는 소리를 쓸 수 없어요')}
    <div class="btns" style="margin-top:14px"><button class="btn sec" data-act="tourStart">${icon('help')}둘러보기 다시 하기</button><button class="btn pri" data-act="selfTest">${icon('check')}연결 점검</button></div></div>
    <div class="card"><h3>시설</h3><p class="hint">지금: ${esc(facName(D()))} (${site().name}) · 등록된 시설 ${Object.keys(APP.data.fac).length}곳. 시설마다 대상자·기록·열람 기록이 따로 보관돼요.</p>
      <div class="btns" style="margin-top:10px"><button class="btn sm pri" data-act="facPick">${icon('home')}시설 바꾸기·추가</button></div>
      <h3 style="margin-top:22px">단축키</h3><div class="hint" style="line-height:2"><span class="kbd">N</span> 새 기록 · <span class="kbd">L</span> 잠그기 · <span class="kbd">?</span> 도움말 · <span class="kbd">Ctrl</span>+<span class="kbd">Enter</span> 정리하기</div>
      <h3 style="margin-top:22px">AI·음성 연결</h3>
      <div class="rule-row"><span class="grow">AI 정리</span><select class="inp" style="width:auto;padding:6px 10px" data-set-s="aiPref">${[['auto', '자동 (OpenRouter → Claude)'], ['openrouter', 'OpenRouter만'], ['claude', 'Claude만']].map(([v, n]) => `<option value="${v}" ${(st.aiPref || 'auto') === v ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
      <div class="rule-row"><span class="grow">보리 목소리</span><select class="inp" style="width:auto;padding:6px 10px" data-set-s="voicePref">${[['auto', '자동 (ElevenLabs → Claude)'], ['elevenlabs', 'ElevenLabs만'], ['claude', 'Claude만']].map(([v, n]) => `<option value="${v}" ${(st.voicePref || 'auto') === v ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
      <div class="hint" style="line-height:1.9;margin-top:8px">
        ${[[SRV.on && SRV.authed && SRV.ai, 'OpenRouter AI (케어로그 서버)'], [SRV.on && SRV.authed && SRV.tts, 'ElevenLabs 목소리 (케어로그 서버)'], [APP.caps.sample, 'Claude AI 정리'], [APP.caps.tts, 'Claude 목소리'], [APP.caps.dictation, '받아쓰기 (음성 기록)'], [APP.caps.downloads, '파일 내려받기']].map(([on, n]) => `<div>${on ? '<b style="color:var(--green)">●</b>' : '<b style="color:var(--ink3)">○</b>'} ${n} ${on ? '' : '<span>(이 환경에서는 대체 방식)</span>'}</div>`).join('')}</div>
      ${!SRV.on ? '<p class="hint">OpenRouter·ElevenLabs는 케어로그 서버 버전(Railway 배포)에서 켜져요.</p>' : ''}
    </div></div>`;
};

/* ---------- 이벤트 ---------- */
const ACT = {
  logiClose: () => { $('#logiBubble').classList.add('hidden'); if (APP.tour >= 0) tourGo(-1); },
  logiTap: () => { if (APP.tour >= 0) return; logiSay(TIPS[APP.view] || '무엇이든 도와드릴게요!', 'happy'); speak(TIPS[APP.view]); },
  tourNext: () => tourGo(APP.tour + 1), tourPrev: () => tourGo(APP.tour - 1), tourEnd: () => tourGo(-1), tourStart: () => tourGo(0),
  tourRecord: () => { tourGo(-1); go('record'); },
  lock: () => lockNow(),
  help: () => { modal(`<div style="display:flex;gap:12px;align-items:center">${shiba('happy', 56)}<h3 class="jua">보리의 도움말</h3></div>
      <ol style="padding-left:18px;line-height:1.9;font-size:14px"><li><b>기록하기</b>에서 말하거나 적고, "보리야 정리해줘"</li><li>정리된 카드를 확인하고 <b>확인하고 저장</b></li><li>퇴근 전 <b>인수인계</b>에서 브리핑 만들기</li><li>월말엔 <b>서류</b>에서 초안 만들기</li></ol>
      <p class="hint">단축키: N 새 기록 · L 잠그기 · ? 도움말</p><div class="btns" style="justify-content:flex-end"><button class="btn sec" data-close>닫기</button><button class="btn pri" data-close data-act="tourStart">둘러보기</button></div>`); },
  forgotPin: () => { const m = modal(`<h3>PIN을 잊으셨나요?</h3><p style="font-size:14px">PIN이 곧 암호화 열쇠라서, 잊으면 이 기기의 기록을 열 수 없어요. 처음부터 다시 시작하려면 이 기기의 케어로그 데이터를 모두 지워야 해요.</p><div class="btns" style="justify-content:flex-end"><button class="btn sec" data-close>취소</button><button class="btn dng" id="resetAll">모두 지우고 다시 시작</button></div>`);
    $('#resetAll', m.el).onclick = () => { lsDel(STORE_KEY); m.close(); APP._memData = null; Object.assign(OB, { step: 0, pin1: '', pin2: '', agree: PRINCIPLES.map(() => false) }); showOnboarding(); }; },
  todayRange: el => { APP.todayRange = el.dataset.v; render(); },
  catJump: el => { const c = el.dataset.cat; const r = [...D().records].reverse().find(x => x.cats.includes(c)); APP.subjCat = c; if (r) APP.selSubj = r.subjectId; go('subjects'); },
  recSubj: el => { APP.recSubj = el.dataset.id || null; APP.recText = $('#recText').value; render(); },
  mic: () => { const d = APP.caps.dictation; if (!d) return; APP.recText = $('#recText').value; if (APP.listening) { d.stop().catch(() => { }); } else { d.start().catch(e => { if (e && e.code === 'not_granted') toast('마이크를 허용하지 않아 글자로 적어 주세요'); }); } },
  example: el => { const t = EXAMPLES[D().site][+el.dataset.i]; APP.recText = t; $('#recText').value = t; updatePreview(); },
  clearRec: () => { APP.recText = ''; $('#recText').value = ''; updatePreview(); },
  organize: () => organize(),
  draftCat: el => { const d = APP.drafts[+el.dataset.i], c = el.dataset.c; syncDrafts(); d.cats = d.cats.includes(c) ? d.cats.filter(x => x !== c) : [...d.cats, c].slice(-3); if (!d.cats.length) d.cats = ['기타']; render(); },
  dropDraft: el => { APP.drafts.splice(+el.dataset.i, 1); render(); toast('버렸어요. 저장되지 않았어요'); },
  saveDraft: el => {
    syncDrafts(); const i = +el.dataset.i, d = APP.drafts[i];
    if (!d.subjectId) { toast('대상자를 골라 주세요'); return; }
    const subs = D().subjects;
    const r = { id: uid(), no: D().nextNo++, subjectId: d.subjectId, date: today(), time: nowHM(), raw: d.raw, summary: pseudonymize(d.summary, subs).text, cats: d.cats, priority: d.priority, urgent: d.urgent, followup: d.followup, confirmed: true, by: '나', ai: d.ai };
    D().records.push(r); APP.drafts.splice(i, 1);
    audit('기록 저장', `#${r.no} ${subjOf(r.subjectId).code} · ${r.cats.join('/')}${r.urgent ? ' · 관리자 확인' : ''}`);
    persist(); render();
    logiSay(r.urgent ? `#${r.no} 저장했어요. ${site().head}님 확인 표시가 붙었어요.` : `#${r.no} 저장 완료! 인수인계와 서류에도 자동으로 들어가요.`, r.urgent ? 'alert' : 'happy');
  },
  selSubj: el => { APP.selSubj = APP.selSubj === el.dataset.id ? null : el.dataset.id; APP.subjCat = '전체'; render(); if (APP.selSubj) audit('대상자 열람', subjOf(APP.selSubj).code + ' (가린 이름)'); },
  openSubj: el => { APP.selSubj = el.dataset.id; APP.subjCat = '전체'; go('subjects'); },
  subjCat: el => { APP.subjCat = el.dataset.c; render(); },
  recFor: el => { APP.recSubj = el.dataset.id; APP.recText = el.dataset.pre || ''; go('record'); setTimeout(() => { const t = $('#recText'); if (t) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); } }, 50); },
  unmask: el => {
    const s = subjOf(el.dataset.id);
    const m = modal(`<h3>실명 보기</h3><p style="font-size:14px">실명은 꼭 필요할 때만 30초 동안 보여요. 사유와 함께 열람 기록에 남아요.</p>
      <div class="field"><label>사유</label><select class="inp" id="umR"><option>보호자 연락</option><option>상담 준비</option><option>서류 작성</option><option>외부 기관 연계</option><option>기타</option></select></div>
      <div class="field"><label>메모 (선택)</label><input class="inp" id="umM" placeholder="예) 보호자 통화 전 확인"></div>
      <div class="btns" style="justify-content:flex-end"><button class="btn sec" data-close>취소</button><button class="btn pri" id="umOk">${icon('eye')}30초 동안 보기</button></div>`);
    $('#umOk', m.el).onclick = () => { APP.unmasked[s.id] = Date.now() + 30000; audit('실명 열람', `${s.code} · ${$('#umR', m.el).value}${$('#umM', m.el).value ? ' · ' + $('#umM', m.el).value : ''}`); m.close(); render(); setTimeout(() => { if (D()) render(); }, 30200); };
  },
  readAloud: () => { const h = D().handovers[0]; if (!h || !voiceProvider()) return; const lines = h.items.map((id, i) => { const r = D().records.find(x => x.id === id); return r ? `${i + 1}번. ${dispText(r.summary, true).replace(/\*/g, '')}. ${r.followup || ''}` : ''; }); audit('인수인계 읽기', `${PROV_NAME[voiceProvider()]} 음성 · 가린 이름`); logiSay('인수인계를 읽어 드릴게요. 이름은 가린 채로 읽어요.', 'happy'); voiceSpeak(['오늘 인수인계입니다.', ...lines].join(' ')); },
  readHo: () => { const h = D().handovers[0]; h.readAt = `${kDate(today())} ${nowHM()}`; audit('인수인계 읽음 확인', `${h.by} 작성 ${h.items.length}건`); persist(); render(); logiSay('확인 완료! 이제 이전 선생님 화면에도 "읽음"으로 보여요.', 'happy'); },
  makeHo: () => { const h = makeHandover('나'); audit('인수인계 작성', `${h.items.length}건`); persist(); render(); logiSay(`브리핑 ${h.items.length}건을 만들었어요. 다음 근무자가 읽으면 읽음 표시가 떠요.`, 'happy'); },
  docType: el => { syncDoc(); APP.docType = el.dataset.v; APP.docOut = ''; render(); },
  docRange: el => { syncDoc(); APP.docRange = el.dataset.v; render(); },
  genDoc: () => { syncDoc(); genDoc(); },
  docTab: el => { syncDoc(); APP.docTab = el.dataset.v; render(); },
  docView: el => { syncDoc(); APP.docView = el.dataset.v; render(); },
  saveDoc: () => { syncDoc(); const m = APP.docMeta || { title: '서류', range: '' }; const d = { id: uid(), title: `${kDate(today())} ${m.title}`, type: APP.docType, range: m.range, content: APP.docOut, masked: APP.docMask, ai: APP.docAi || '', star: false, deleted: false, created: new Date().toISOString() }; D().docs.push(d); audit('서류함 저장', `${d.title} · ${d.masked ? '가린 이름' : '실명'}`); persist(); APP.docTab = 'lib'; render(); logiSay('서류함에 저장했어요! 나중에 언제든 다시 꺼내 볼 수 있어요.', 'happy'); },
  refShow: el => { const r = D().records.find(x => x.no === +el.dataset.no); if (!r) { toast('그 번호의 기록이 없어요 (파기되었을 수 있어요)'); return; } const s = subjOf(r.subjectId); audit('근거 기록 확인', `#${r.no} ${s.code}`); modal(`<h3>근거 기록 #${r.no}</h3><div class="hint">${kDate(r.date)} ${esc(r.time)} · ${esc(r.by)}${r.ai ? ' · AI 정리 후 확인' : ''}</div><div class="preview" style="margin:12px 0;font-size:14px;color:var(--ink)">${esc(whoText(s, dispText(r.summary)))}</div><div class="cat-toggles">${r.cats.map(c => `<span class="tag" style="background:${CATS[c]}1A;color:${CATS[c]}">${c}</span>`).join('')}<span class="tag pri-${r.priority}">${r.priority}</span></div>${r.followup ? `<p style="font-size:13.5px">→ ${esc(r.followup)}</p>` : ''}<div class="btns" style="justify-content:flex-end"><button class="btn sec" data-close>닫기</button></div>`); },
  libFilter: el => { APP.libFilter = el.dataset.v; render(); },
  libOpen: el => { const d = D().docs.find(x => x.id === el.dataset.id); audit('서류 열람', d.title); modal(`<h3>${esc(d.title)}</h3><div class="doc-out" style="max-height:60vh;font-size:13px">${docPreviewHtml(d.content)}</div><div class="btns" style="justify-content:flex-end;margin-top:12px"><button class="btn sec" data-close>닫기</button><button class="btn pri" data-close data-act="libEdit" data-id="${d.id}">초안으로 불러오기</button></div>`).el.querySelector('.modal').style.maxWidth = '760px'; },
  libEdit: el => { const d = D().docs.find(x => x.id === el.dataset.id); APP.docOut = d.content; APP.docMask = d.masked; APP.docType = d.type; APP.docMeta = { title: d.title, range: d.range }; APP.docTab = 'make'; APP.docView = 'edit'; render(); },
  libStar: el => { const d = D().docs.find(x => x.id === el.dataset.id); d.star = !d.star; persist(); render(); },
  libDl: el => { const d = D().docs.find(x => x.id === el.dataset.id); exportGuard(`서류 내려받기 · ${d.title}`, d.masked, purpose => saveFile(`케어로그_${d.title.replace(/[^가-힣A-Za-z0-9]+/g, '_')}.txt`, stampDoc(d.content, purpose, d.masked))); },
  libDel: el => { const d = D().docs.find(x => x.id === el.dataset.id); d.deleted = true; d.deletedAt = new Date().toISOString(); audit('서류 휴지통 이동', d.title); persist(); render(); toast('휴지통으로 옮겼어요. 되살릴 수 있어요'); },
  libRestore: el => { const d = D().docs.find(x => x.id === el.dataset.id); d.deleted = false; audit('서류 되살림', d.title); persist(); render(); },
  libPurge: el => { const d = D().docs.find(x => x.id === el.dataset.id); const m = modal(`<h3 style="color:var(--red)">영구 삭제</h3><p style="font-size:14px">"${esc(d.title)}"을(를) 영구 삭제할까요? 되돌릴 수 없어요.</p><div class="btns" style="justify-content:flex-end"><button class="btn sec" data-close>취소</button><button class="btn dng" id="pgOk">영구 삭제</button></div>`); $('#pgOk', m.el).onclick = () => { D().docs = D().docs.filter(x => x.id !== d.id); audit('서류 영구 삭제', d.title); persist(); m.close(); render(); }; },
  conn: () => connModal(),
  selfTest: () => selfTest(),
  xferRevoke: () => { APP.data.xfer = { ok: false, at: new Date().toISOString() }; audit('해외 전송 동의 철회', ''); persist(); render(); toast('철회했어요. 이제 이 기기 안에서만 정리해요'); },
  facPick: () => facModal(),
  quick: el => { const t = $('#recText'); const q = el.dataset.q; t.value = (t.value.trim() ? t.value.trim() + ', ' : '') + q; APP.recText = t.value; updatePreview(); t.focus(); },
  subjEdit: el => {
    const s = el.dataset.id ? subjOf(el.dataset.id) : null;
    if (s && !isUnmasked(s.id) && !isAdmin()) { toast('이름을 고치려면 먼저 실명 보기를 하거나 관리자로 전환해 주세요'); }
    const m = modal(`<h3>${s ? '대상자 정보 수정' : '대상자 등록'}</h3>
      <p class="hint">필요한 최소 정보만 받아요. 주민번호·주소·연락처는 넣지 않아요.</p>
      <div class="field"><label>이름</label><input class="inp" id="sbN" maxlength="20" value="${s && (isUnmasked(s.id) || isAdmin()) ? esc(s.name) : ''}" placeholder="${s ? esc(dispName(s)) + ' (바꿀 때만 입력)' : '예) 홍길동'}"></div>
      <div class="field"><label>구분 (선택)</label><input class="inp" id="sbT" maxlength="20" value="${s ? esc(s.tag) : ''}" placeholder="예) 초4, 302호, 독거 어르신"></div>
      <div class="field"><label>관련인 이름 (선택)</label><input class="inp" id="sbR" maxlength="60" value="${s && (isUnmasked(s.id) || isAdmin()) ? esc((s.rel || []).join(', ')) : ''}" placeholder="보호자·가족 이름을 쉼표로 (예: 김영희, 김철수)"><span class="hint">기록에 이 이름이 나오면 AI로 보내기 전에 "대상자A의 관련인"으로 바꿔요.</span></div>
      <div class="field"><label>개인정보 수집·이용 동의</label><select class="inp" id="sbC">${Object.entries(CONSENT).map(([k, v]) => `<option value="${k}" ${(s ? s.consent : 'unknown') === k ? 'selected' : ''}>${v[0]}</option>`).join('')}</select><span class="hint">동의 확인 전에는 이 대상자 기록을 AI로 보내지 않아요. 서면 동의서는 기관에 따로 보관해요.</span></div>
      <div class="btns" style="justify-content:space-between">${s && isAdmin() ? '<button class="btn dng" id="sbDel">대상자와 기록 파기</button>' : '<span></span>'}<span class="btns"><button class="btn sec" data-close>취소</button><button class="btn pri" id="sbOk">저장</button></span></div>`);
    $('#sbOk', m.el).onclick = () => {
      const n = $('#sbN', m.el).value.trim(), tg = $('#sbT', m.el).value.trim(), c = $('#sbC', m.el).value;
      const relRaw = $('#sbR', m.el).value.trim(), rel = relRaw ? relRaw.split(/[,，\s]+/).map(x => x.trim()).filter(x => x.length >= 2).slice(0, 6) : null;
      if (/\d{6}\s*-?\s*\d{7}|01\d-?\d{3,4}-?\d{4}/.test(n + tg)) { toast('번호처럼 보이는 정보는 넣을 수 없어요'); return; }
      if (s) { if (n) s.name = n; s.tag = tg; if (rel || isUnmasked(s.id) || isAdmin()) s.rel = rel || []; if (s.consent !== c) { s.consent = c; s.consentAt = c === 'yes' ? today() : ''; } audit('대상자 수정', `${s.code} · ${CONSENT[c][0]}`); }
      else { if (!n) { toast('이름을 넣어 주세요'); return; } const i = D().nextSubj ?? D().subjects.length; D().nextSubj = i + 1; const ns = { id: 's' + uid(), code: codeFor(i), name: n, tag: tg, rel: rel || [], color: COLORS[i % COLORS.length], consent: c, consentAt: c === 'yes' ? today() : '' }; D().subjects.push(ns); audit('대상자 등록', `${ns.code} · ${CONSENT[c][0]}`); APP.selSubj = ns.id; }
      persist(); m.close(); render();
    };
    const del = $('#sbDel', m.el); if (del) del.onclick = () => { const k = D().records.filter(r => r.subjectId === s.id).length; D().records = D().records.filter(r => r.subjectId !== s.id); D().subjects = D().subjects.filter(x => x.id !== s.id); audit('대상자 파기', `${s.code} · 기록 ${k}건 함께 파기`); APP.selSubj = null; persist(); m.close(); render(); toast(`대상자와 기록 ${k}건을 파기했어요`); };
  },
  pinChange: () => {
    const m = modal(`<h3>PIN 바꾸기</h3><div class="field"><label>지금 PIN</label><input class="inp" id="p0" type="password" inputmode="numeric" maxlength="8"></div><div class="field"><label>새 PIN</label><input class="inp" id="p1" type="password" inputmode="numeric" maxlength="${PIN_LEN}" placeholder="숫자 ${PIN_LEN}자리"></div><div class="field"><label>새 PIN 한 번 더</label><input class="inp" id="p2" type="password" inputmode="numeric" maxlength="${PIN_LEN}"></div><div class="btns" style="justify-content:flex-end"><button class="btn sec" data-close>취소</button><button class="btn pri" id="pOk">바꾸기</button></div>`);
    $('#pOk', m.el).onclick = async () => {
      const a = $('#p0', m.el).value, b = $('#p1', m.el).value, c = $('#p2', m.el).value;
      try { await openData(a, lsGet(STORE_KEY)); } catch (e) { toast('지금 PIN이 맞지 않아요'); audit('PIN 변경 실패', ''); return; }
      if (!new RegExp(`^\\d{${PIN_LEN}}$`).test(b) || b !== c) { toast(`새 PIN ${PIN_LEN}자리를 똑같이 두 번 넣어 주세요`); return; }
      if (weakPin(b)) { toast('너무 쉬운 PIN이에요'); return; }
      if (APP.data.admin && await pinHash(b, APP.data.admin.salt) === APP.data.admin.hash) { toast('관리자 PIN과 다른 번호로 정해 주세요'); return; }
      APP.salt = crypto.getRandomValues(new Uint8Array(16)); APP.key = await deriveKey(b, APP.salt); APP.pinLen = PIN_LEN; APP.needPinUpgrade = false;
      audit('PIN 변경', '새 키로 다시 암호화'); persist(); m.close(); toast('PIN을 바꿨어요');
    };
  },
  backup: () => { const raw = lsGet(STORE_KEY); if (!raw) return; APP.data.lastBackup = today(); persist(); audit('암호화 백업', '암호문 그대로 저장'); saveFile(`케어로그_암호화백업_${today()}.carelog`, raw); },
  verifyAudit: async () => { const r = await verifyAudit(); if (r.ok) { modal(`<h3>${icon('check', 'style="width:20px;height:20px;color:var(--green);vertical-align:-4px"')} 위변조 없음</h3><p style="font-size:14px">열람 기록 ${r.n}건이 처음부터 끝까지 해시 사슬로 이어져 있어요. 기록 하나를 고치거나 빼면 여기서 드러나요. (PIN을 아는 사람이 전체를 새로 만드는 경우는 서버 기록과 대조해야 알 수 있어요)</p><div class="btns" style="justify-content:flex-end"><button class="btn pri" data-close>확인</button></div>`); audit('열람 기록 검사', `정상 ${r.n}건`); } else { modal(`<h3 style="color:var(--red)">위변조 의심</h3><p style="font-size:14px">${esc(localTs(r.at.t))} "${esc(r.at.action)}" 기록에서 사슬이 끊겼어요. 기관 개인정보 보호책임자에게 바로 알려 주세요.</p><div class="btns" style="justify-content:flex-end"><button class="btn pri" data-close>확인</button></div>`); } },
  breach: () => { const m = modal(`<h3 style="color:var(--red)">유출이 의심될 때</h3><ol style="font-size:14px;line-height:1.9;padding-left:18px"><li><b>지금 바로 잠가요.</b> (아래 버튼)</li><li>기관 <b>개인정보 보호책임자</b>에게 언제, 무엇이, 어디로 나갔는지 알려요.</li><li>내려받은 파일·복사본이 있으면 위치를 확인해 지워요.</li><li>기관 절차와 관련 법령에 따라 정보주체 통지와 신고 여부를 정해요.</li><li>보안센터의 열람 기록을 내려받아 함께 전달해요.</li></ol><div class="btns" style="justify-content:flex-end"><button class="btn sec" data-close>닫기</button><button class="btn dng" id="brLock">지금 잠그기</button></div>`); audit('유출 의심 안내 열람', ''); $('#brLock', m.el).onclick = () => { m.close(); lockNow('유출 의심으로 잠금'); }; },
  gateSkip: () => { SRV.authed = false; startLocal(); },
  polishDoc: () => polishDoc(),
  copyDoc: () => { syncDoc(); exportGuard('서류 복사', APP.docMask, async purpose => { try { await navigator.clipboard.writeText(stampDoc(APP.docOut, purpose, APP.docMask)); toast('복사했어요 (머리말에 유출 금지 문구 포함)'); } catch (e) { toast('복사할 수 없어요'); } }); },
  dlDoc: () => { syncDoc(); exportGuard('서류 내려받기', APP.docMask, purpose => saveFile(`케어로그_${APP.docType}_${today()}.txt`, stampDoc(APP.docOut, purpose, APP.docMask))); },
  dlCsv: () => { const nm = s => APP.docMask ? maskName(s.name) : s.name; const rows = [['번호', '날짜', '시각', '대상자', '분류', '중요도', '내용', '다음 할 일', '작성']].concat(D().records.map(r => [r.no, r.date, r.time, nm(subjOf(r.subjectId)), r.cats.join('/'), r.priority, (() => { let o = r.summary; D().subjects.forEach(s => { o = o.split(s.code).join(nm(s)); }); return o; })(), r.followup || '', r.by]));
    exportGuard('기록 표 내려받기', APP.docMask, purpose => saveFile(`케어로그_기록_${today()}.csv`, [[`# 케어로그 기록 표 · 내려받은 사람 ${isAdmin() ? '관리자' : '종사자'} · ${localTs(new Date().toISOString())} · 목적 ${purpose} · 외부 전송 금지`]].concat(rows).map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n'))); },
  ackSig: el => { const id = el.dataset.id; const m = modal(`<h3>확인 메모</h3><p class="hint">어떻게 확인했는지 짧게 남겨 주세요. (선택)</p><div class="field"><input class="inp" id="ackN" placeholder="예) 보호자와 통화, 다음 주 상담 예정"></div><div class="btns" style="justify-content:flex-end"><button class="btn sec" data-close>취소</button><button class="btn ok" id="ackOk">${icon('check')}확인했어요</button></div>`);
    $('#ackOk', m.el).onclick = () => { D().acks[id] = { at: `${kDate(today())} ${nowHM()}`, note: $('#ackN', m.el).value.trim() }; audit('주의 신호 확인', id.split(':')[0]); persist(); m.close(); render(); logiSay('확인해 주셔서 고마워요!', 'happy'); }; },
  toggleRole: () => {
    if (isAdmin()) { D().settings.role = 'staff'; audit('역할 전환', '종사자'); persist(); render(); return; }
    const root = APP.data;
    if (!root.admin) {
      const m = modal(`<h3>관리자 PIN 만들기</h3><p class="hint">관리자 기능(파기, 실명 내보내기, 열람 기록 확인)은 <b>잠금 PIN과 다른</b> 관리자 PIN으로만 열려요. 시설장이나 책임자만 알고 있어야 해요.</p>
        <div class="field"><label>잠금 PIN (본인 확인)</label><input class="inp" id="ap0" type="password" inputmode="numeric" maxlength="8"></div>
        <div class="field"><label>새 관리자 PIN (${PIN_LEN}자리)</label><input class="inp" id="ap1" type="password" inputmode="numeric" maxlength="${PIN_LEN}"></div>
        <div class="field"><label>한 번 더</label><input class="inp" id="ap2" type="password" inputmode="numeric" maxlength="${PIN_LEN}"></div>
        <div class="btns" style="justify-content:flex-end"><button class="btn sec" data-close>취소</button><button class="btn pri" id="apOk">만들고 전환</button></div>`);
      $('#apOk', m.el).onclick = async () => {
        const a0 = $('#ap0', m.el).value, a1 = $('#ap1', m.el).value, a2 = $('#ap2', m.el).value;
        let good = false; try { if (APP.memOnly) good = a0 === APP.memPin; else { await openData(a0, lsGet(STORE_KEY)); good = true; } } catch (e) { }
        if (!good) { toast('잠금 PIN이 맞지 않아요'); audit('관리자 PIN 생성 실패', '잠금 PIN 불일치'); return; }
        if (!new RegExp(`^\\d{${PIN_LEN}}$`).test(a1) || a1 !== a2) { toast(`관리자 PIN ${PIN_LEN}자리를 똑같이 두 번 넣어 주세요`); return; }
        if (weakPin(a1) || a1 === a0) { toast('잠금 PIN과 다르고 쉽지 않은 번호로 정해 주세요'); return; }
        const salt = b64(crypto.getRandomValues(new Uint8Array(16)));
        root.admin = { salt, hash: await pinHash(a1, salt), at: new Date().toISOString() };
        D().settings.role = 'admin'; audit('관리자 PIN 생성', '잠금 PIN과 분리'); audit('역할 전환', '관리자'); persist(); m.close(); render();
      };
      return;
    }
    if ((APP.adminWait || 0) > Date.now()) { toast('관리자 PIN을 여러 번 틀려서 잠시 기다려야 해요'); return; }
    const m = modal(`<h3>관리자로 전환</h3><p class="hint">관리자 PIN을 넣어 주세요. (잠금 PIN과 달라요)</p><div class="field"><input class="inp" id="rp" type="password" inputmode="numeric" maxlength="${PIN_LEN}" placeholder="관리자 PIN ${PIN_LEN}자리"></div><div class="btns" style="justify-content:flex-end"><button class="btn sec" data-close>취소</button><button class="btn pri" id="rpOk">전환</button></div>`);
    const ok = async () => {
      const pin = $('#rp', m.el).value;
      if (await pinHash(pin, root.admin.salt) !== root.admin.hash) {
        APP.adminFails = (APP.adminFails || 0) + 1; $('#rp', m.el).classList.add('shake'); audit('관리자 전환 실패', `관리자 PIN 불일치 (${APP.adminFails}/5)`);
        if (APP.adminFails >= 5) { APP.adminFails = 0; APP.adminWait = Date.now() + 60000; m.close(); toast('관리자 PIN을 5번 틀려서 1분 동안 막았어요'); }
        return;
      }
      APP.adminFails = 0; D().settings.role = 'admin'; audit('역할 전환', '관리자'); persist(); m.close(); render();
    };
    $('#rpOk', m.el).onclick = ok; $('#rp', m.el).onkeydown = e => { if (e.key === 'Enter') ok(); };
  },
  wipe: () => { const m = modal(`<h3 style="color:var(--red)">전체 파기</h3><p style="font-size:14px">이 기기의 케어로그 기록, 인수인계, 열람 기록이 <b>모두 지워지고 되돌릴 수 없어요</b>. 계속하려면 아래에 <b>파기</b>라고 적어 주세요.</p><div class="field"><input class="inp" id="wp" placeholder="파기"></div><div class="btns" style="justify-content:flex-end"><button class="btn sec" data-close>취소</button><button class="btn dng" id="wpOk">모두 지우기</button></div>`);
    $('#wpOk', m.el).onclick = () => { if ($('#wp', m.el).value.trim() !== '파기') { $('#wp', m.el).classList.add('shake'); return; } lsDel(STORE_KEY); APP.data = null; APP._memData = null; APP.drafts = []; m.close(); $('#appRoot').innerHTML = ''; $('#logi').classList.add('hidden'); Object.assign(OB, { step: 0, pin1: '', pin2: '', agree: PRINCIPLES.map(() => false) }); showOnboarding(); toast('모두 파기했어요'); }; },
  dlAudit: () => exportGuard('열람 기록 내려받기', true, purpose => saveFile(`케어로그_열람기록_${today()}.csv`, [['시각', '역할', '행동', '내용', '해시']].concat(D().audit.map(a => [a.t, a.who, a.action, a.detail, a.h || ''])).map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n'))),
};
function maskedToCode(t) { let o = String(t); D().subjects.forEach(s => { o = o.split(maskName(s.name)).join(s.code); }); return pseudonymize(o, D().subjects).text; }
function syncDrafts() {
  $$('[data-draft]').forEach(el => { const d = APP.drafts[+el.dataset.i]; if (!d) return; const f = el.dataset.draft; d[f] = f === 'summary' ? maskedToCode(el.value) : el.value; });
}
document.addEventListener('click', e => {
  const pinB = e.target.closest('[data-pin]');
  if (pinB) { const k = pinB.dataset.k; if (pinB.dataset.pin === 'ob') obPin(k); else lockPinKey(k); return; }
  const ob = e.target.closest('[data-ob]');
  if (ob) { if (ob.disabled) return; OB.step += ob.dataset.ob === 'next' ? 1 : -1; if (OB.step === 3) { OB.pin1 = ''; OB.pin2 = ''; } showOnboarding(); return; }
  const os = e.target.closest('[data-ob-site]');
  if (os) { OB.site = os.dataset.obSite; showOnboarding(); return; }
  const g = e.target.closest('[data-go]');
  if (g && D()) { if (APP.view === 'record') { const t = $('#recText'); if (t) APP.recText = t.value; syncDrafts(); } go(g.dataset.go); return; }
  const a = e.target.closest('[data-act]');
  if (a && ACT[a.dataset.act] && !a.disabled) { if (APP.view === 'record' && !['saveDraft', 'draftCat', 'dropDraft', 'organize'].includes(a.dataset.act)) syncDrafts(); ACT[a.dataset.act](a, e); }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.obAgree !== undefined) { OB.agree[+t.dataset.obAgree] = t.checked; showOnboarding(); return; }
  if (!D()) return;
  if (t.dataset.set) { const k = t.dataset.set; const v = t.type === 'checkbox' ? t.checked : +t.value; D().settings[k] = v; if (k === 'bigText') document.body.classList.toggle('big', v); audit('설정 변경', `${k} → ${v}`); persist(); render(); if (k === 'logi' && v) logiSay('다시 만나서 반가워요!', 'happy'); return; }
  if (t.dataset.task) { const r = D().records.find(x => x.id === t.dataset.task); if (r) { r.done = true; r.doneAt = today(); audit('할 일 완료', `#${r.no}`); persist(); setTimeout(render, 250); toast('할 일을 끝냈어요!'); } return; }
  if (t.dataset.actChange === 'restore') { restoreBackup(t.files[0]); t.value = ''; return; }
  if (t.dataset.setS) { D().settings[t.dataset.setS] = t.value; audit('연결 설정 변경', `${t.dataset.setS} → ${t.value}`); persist(); render(); return; }
  if (t.dataset.rule) { const v = Math.max(+t.min, Math.min(+t.max, +t.value || 1)); D().rules[t.dataset.rule] = v; audit('알림 기준 변경', `${t.dataset.rule} → ${v}`); persist(); render(); return; }
  if (t.dataset.actChange === 'docSubj') { APP.docSubj = t.value; return; }
  if (t.dataset.actChange === 'docMask') { APP.docMask = t.checked; if (!t.checked) logiSay('실명으로 만들면 내려받기와 복사가 열람 기록에 실명으로 남아요. 꼭 필요할 때만요!', 'alert'); return; }
  if (t.dataset.draft) syncDrafts();
});
let libT = null;
document.addEventListener('input', e => {
  if (e.target.id === 'recText') { APP.recText = e.target.value; updatePreview(); }
  if (e.target.id === 'libQ') { APP.libQ = e.target.value; clearTimeout(libT); libT = setTimeout(() => { render(); const q = $('#libQ'); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } }, 300); }
  if (e.target.id === 'docDir') APP.docDir = e.target.value;
  if (e.target.id === 'obName') OB.name = e.target.value;
});
document.addEventListener('keydown', e => {
  const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
  if (!D()) { if ($('#gate .pin-pad') && /^[0-9]$/.test(e.key)) { const kind = $('#gate [data-pin]').dataset.pin; kind === 'ob' ? obPin(e.key) : lockPinKey(e.key); } else if ($('#gate .pin-pad') && e.key === 'Backspace') { const kind = $('#gate [data-pin]').dataset.pin; kind === 'ob' ? obPin('⌫') : lockPinKey('⌫'); } return; }
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && e.target.id === 'recText') { organize(); return; }
  if (typing || $('.overlay')) return;
  if (e.key === 'n' || e.key === 'N') go('record');
  else if (e.key === 'l' || e.key === 'L') lockNow();
  else if (e.key === '?') ACT.help();
});

/* ---------- 시작 ---------- */
function startLocal() { if (lsGet(STORE_KEY) && CRYPTO_OK) showLock(); else showOnboarding(); }
async function boot() {
  $('#logiDog').addEventListener('click', () => ACT.logiTap());
  loadCaps();
  await checkServer();
  if (SRV.on && SRV.gate && !SRV.authed) showGate(); else startLocal();
}
boot();
