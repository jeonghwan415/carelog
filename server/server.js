/* =========================================================
   케어로그 서버 (OpenRouter · ElevenLabs 중계)
   - 외부 패키지 없이 Node 18+ 내장 기능만 사용
   - API 키는 환경변수에만 둔다. 화면(브라우저)에는 절대 보내지 않는다.
   - 서버는 기록을 저장하지 않는다. 요청 내용도 로그에 남기지 않는다.
   ========================================================= */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = +process.env.PORT || 3000;
const ACCESS_CODE = process.env.ACCESS_CODE || '';               // 비우면 접속 코드 없이 열림 (권장하지 않음)
const OR_KEY = process.env.OPENROUTER_API_KEY || '';
// AI_MODE=demo  : 무료 모델로 시연 (가상 데이터 전용). 무료 제공사는 입력을 기록·학습할 수 있다.
// AI_MODE=secure: 데이터 수집을 거부하는 제공사만 사용 (실제 운영용, 유료 모델)
const AI_MODE = process.env.AI_MODE === 'demo' ? 'demo' : 'secure';
const FREE_MODELS = 'google/gemma-4-31b-it:free,nvidia/nemotron-3.5-lightning:free,baidu/ernie-5.5-flash-preview:free';
const OR_MODELS = (process.env.OPENROUTER_MODEL || (AI_MODE === 'demo' ? FREE_MODELS : 'anthropic/claude-haiku-4.5')).split(',').map(x => x.trim()).filter(Boolean).slice(0, 3);
const OR_MODEL = OR_MODELS[0];
const EL_KEY = process.env.ELEVENLABS_API_KEY || '';
const EL_VOICE = process.env.ELEVENLABS_VOICE_ID || '';
// 무료 요금제에서는 글자당 크레딧이 적게 드는 flash 모델이 기본 (한국어 지원)
const EL_MODEL = process.env.ELEVENLABS_MODEL_ID || (AI_MODE === 'demo' ? 'eleven_flash_v2_5' : 'eleven_multilingual_v2');
const MOCK = process.env.MOCK === '1';                          // 키 없이 시험할 때
const SESSION_HOURS = +process.env.SESSION_HOURS || 8;
const SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const INDEX = fs.readFileSync(path.join(__dirname, 'public', 'index.html'));

/* ---------- 보안 헤더 ---------- */
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src https://fonts.gstatic.com",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'self'"
].join('; ');
function baseHeaders(extra = {}) {
  return Object.assign({
    'Content-Security-Policy': CSP,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Frame-Options': 'DENY',
    'Permissions-Policy': 'camera=(), geolocation=(), microphone=(self)',
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
    'Cache-Control': 'no-store'
  }, extra);
}
function send(res, code, body, type = 'application/json; charset=utf-8', extra = {}) {
  res.writeHead(code, baseHeaders(Object.assign({ 'Content-Type': type }, extra)));
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

/* ---------- 세션 (서명된 쿠키, 서버 저장 없음) ---------- */
function sign(v) { return crypto.createHmac('sha256', SECRET).update(v).digest('base64url'); }
function makeToken() { const exp = Date.now() + SESSION_HOURS * 3600e3; const v = String(exp); return `${v}.${sign(v)}`; }
function validToken(t) {
  if (!t) return false; const [v, s] = t.split('.'); if (!v || !s) return false;
  const a = Buffer.from(sign(v)), b = Buffer.from(s);
  return a.length === b.length && crypto.timingSafeEqual(a, b) && +v > Date.now();
}
function cookie(req, name) { const m = (req.headers.cookie || '').match(new RegExp('(?:^|; )' + name + '=([^;]+)')); return m ? decodeURIComponent(m[1]) : ''; }
function authed(req) { return !ACCESS_CODE || validToken(cookie(req, 'cl_s')); }
function sameOrigin(req) {
  const o = req.headers.origin; if (!o) return true;
  try { return new URL(o).host === req.headers.host; } catch (e) { return false; }
}

/* ---------- 속도 제한 ---------- */
const buckets = new Map();
// 접속자 주소: 맨 앞 X-Forwarded-For 값은 사용자가 꾸밀 수 있다.
// Railway 같은 프록시 뒤에서는 프록시가 마지막에 붙인 값만 믿는다 (TRUST_PROXY=1, 기본값).
const TRUST_PROXY = process.env.TRUST_PROXY !== '0';
function clientIp(req) {
  const xff = String(req.headers['x-forwarded-for'] || '').split(',').map(x => x.trim()).filter(Boolean);
  return (TRUST_PROXY && xff.length ? xff[xff.length - 1] : req.socket.remoteAddress) || 'unknown';
}
function limited(req, key, max, perMs) {
  const ip = clientIp(req);
  const k = key + ':' + ip, now = Date.now();
  const b = buckets.get(k) || { n: 0, t: now };
  if (now - b.t > perMs) { b.n = 0; b.t = now; }
  b.n++; buckets.set(k, b);
  return b.n > max;
}
// 주소를 바꿔 가며 시도해도 서버 전체로 한도를 둔다
const globalB = new Map();
function globalLimited(key, max, perMs) { const now = Date.now(); const b = globalB.get(key) || { n: 0, t: now }; if (now - b.t > perMs) { b.n = 0; b.t = now; } b.n++; globalB.set(key, b); return b.n > max; }
setInterval(() => { const now = Date.now(); for (const [k, b] of buckets) if (now - b.t > 3600e3) buckets.delete(k); }, 600e3).unref();

/* ---------- 본문 읽기 ---------- */
function readJson(req, limit = 32 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > limit) { reject(Object.assign(new Error('too large'), { code: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch (e) { reject(Object.assign(new Error('bad json'), { code: 400 })); } });
    req.on('error', reject);
  });
}

/* ---------- 개인정보 이중 점검 (화면에서 한 번, 서버에서 또 한 번) ---------- */
const PII = [
  [/\d{6}\s*-\s*[1-4]\d{6}/g, '[주민번호 삭제]'],
  [/01[016789][-\s.]?\d{3,4}[-\s.]?\d{4}/g, '[전화번호 삭제]'],
  [/0\d{1,2}-\d{3,4}-\d{4}/g, '[전화번호 삭제]'],
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[이메일 삭제]'],
  [/[가-힣]+(시|구|군)\s?[가-힣0-9]+(로|길|동)\s?\d+(-\d+)?(번지)?/g, '[주소 삭제]'],
  [/\d{1,4}동\s?\d{1,4}호/g, '[호수 삭제]'],
  [/[가-힣]{2,}(초등학교|중학교|고등학교|대학교|병원|의원|요양원|요양병원|복지관|아동센터|교회|성당|아파트|어린이집|유치원)/g, '[기관·장소명]']
];
function scrub(t) { let o = String(t || ''); let hits = 0; PII.forEach(([re, rep]) => { o = o.replace(re, () => { hits++; return rep; }); }); return { text: o, hits }; }

/* ---------- OpenRouter ---------- */
const SYSTEM = '너는 사회복지 현장 기록을 정리하는 보조 도구다. 진단, 판단, 추측, 낙인 표현을 쓰지 않는다. 입력에 없는 사실을 만들지 않는다. 대상자는 "대상자A" 같은 코드로만 부른다. 요청한 형식으로만 답한다.';
async function openrouter(prompt, task) {
  if (MOCK) return mockAI(prompt, task);
  const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${OR_KEY}`, 'Content-Type': 'application/json', 'X-Title': 'CareLog' },
    body: JSON.stringify({
      model: OR_MODEL,
      ...(OR_MODELS.length > 1 ? { models: OR_MODELS } : {}),
      messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: prompt }],
      temperature: 0.2,
      max_tokens: task === 'polish' ? 2500 : 900,
      // 운영 모드: 데이터 수집(학습 등)을 하는 제공자로는 보내지 않는다
      // 시연 모드: 무료 모델은 대부분 수집을 허용하므로 막지 않는다 (가상 데이터 전용)
      provider: { data_collection: AI_MODE === 'demo' ? 'allow' : 'deny' }
    }),
    signal: AbortSignal.timeout(45000)
  });
  if (r.status === 429) throw Object.assign(new Error('openrouter 429'), { code: 429 });
  if (!r.ok) throw Object.assign(new Error('openrouter ' + r.status), { code: 502 });
  const j = await r.json();
  return (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '';
}
function mockAI(prompt, task) {
  if (task === 'polish') { const m = prompt.split('\n\n').slice(1).join('\n\n'); return m.replace(/※[^\n]*/, '※ 케어로그 초안 (모의 AI로 다듬음)') + '\n\n[AI 보충] 다음 달에도 정서 변화 기록을 이어서 살펴볼 필요가 있습니다.'; }
  const codes = [...new Set((prompt.match(/기록: """([\s\S]*)"""/) || [, ''])[1].match(/대상자(?:[A-Z]|\d{2,3})/g) || [])];
  const entries = (codes.length ? codes : ['대상자A']).map(c => ({ subject: c, categories: ['정서'], priority: '보통', summary: `${c}의 오늘 모습을 관찰함 (모의 AI 정리)`, followup: '다음 근무 때 한 번 더 살펴보기' }));
  return JSON.stringify({ entries });
}

/* ---------- ElevenLabs ---------- */
async function elevenlabs(text) {
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(EL_VOICE)}?output_format=mp3_44100_64`, {
    method: 'POST',
    headers: { 'xi-api-key': EL_KEY, 'Content-Type': 'application/json', 'Accept': 'audio/mpeg' },
    body: JSON.stringify({ text, model_id: EL_MODEL, voice_settings: { stability: 0.5, similarity_boost: 0.75 } }),
    signal: AbortSignal.timeout(30000)
  });
  if (!r.ok) throw Object.assign(new Error('elevenlabs ' + r.status), { code: 502 });
  return Buffer.from(await r.arrayBuffer());
}

/* ---------- 라우팅 ---------- */
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
      return send(res, 200, INDEX, 'text/html; charset=utf-8', { 'Cache-Control': 'no-cache' });
    }
    if (req.method === 'GET' && url.pathname === '/healthz') return send(res, 200, { ok: true });
    if (url.pathname.startsWith('/api/')) {
      if (req.method !== 'GET' && !sameOrigin(req)) return send(res, 403, { error: 'origin' });
      if (url.pathname === '/api/status' && req.method === 'GET') {
        return send(res, 200, {
          server: true, gate: !!ACCESS_CODE, authed: authed(req),
          ai: (OR_KEY || MOCK) ? { provider: MOCK ? 'mock' : 'openrouter', model: MOCK ? 'mock' : OR_MODELS.join(', '), mode: AI_MODE, dataCollection: AI_MODE === 'demo' ? 'allow' : 'deny' } : null,
          tts: (EL_KEY && EL_VOICE) || MOCK ? { provider: MOCK ? 'mock' : 'elevenlabs' } : null,
          stores: 'nothing'
        });
      }
      if (url.pathname === '/api/login' && req.method === 'POST') {
        if (limited(req, 'login', 8, 10 * 60e3) || globalLimited('login', 60, 10 * 60e3)) return send(res, 429, { error: '잠시 후 다시 시도해 주세요' });
        const { code } = await readJson(req, 1024);
        const a = Buffer.from(String(code || '')), b = Buffer.from(ACCESS_CODE);
        const ok = !ACCESS_CODE || (a.length === b.length && crypto.timingSafeEqual(a, b));
        if (!ok) return send(res, 401, { error: '접속 코드가 맞지 않아요' });
        return send(res, 200, { ok: true }, undefined, { 'Set-Cookie': `cl_s=${makeToken()}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${SESSION_HOURS * 3600}` });
      }
      if (url.pathname === '/api/logout' && req.method === 'POST') return send(res, 200, { ok: true }, undefined, { 'Set-Cookie': 'cl_s=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0' });
      if (!authed(req)) return send(res, 401, { error: '접속 코드가 필요해요' });

      if (url.pathname === '/api/ai' && req.method === 'POST') {
        if (!OR_KEY && !MOCK) return send(res, 503, { error: 'AI 미설정' });
        if (limited(req, 'ai', 30, 60e3)) return send(res, 429, { error: '요청이 너무 많아요' });
        const { task, prompt } = await readJson(req);
        if (!['organize', 'polish', 'handover'].includes(task) || typeof prompt !== 'string' || prompt.length > 12000) return send(res, 400, { error: 'bad request' });
        const s = scrub(prompt);
        const text = await openrouter(s.text, task);
        return send(res, 200, { text, scrubbed: s.hits, provider: MOCK ? 'mock' : 'openrouter', model: MOCK ? 'mock' : OR_MODEL, mode: AI_MODE });
      }
      if (url.pathname === '/api/tts' && req.method === 'POST') {
        if (!(EL_KEY && EL_VOICE) && !MOCK) return send(res, 503, { error: '음성 미설정' });
        if (limited(req, 'tts', 20, 60e3)) return send(res, 429, { error: '요청이 너무 많아요' });
        const { text } = await readJson(req, 4096);
        if (typeof text !== 'string' || !text.trim() || text.length > 600) return send(res, 400, { error: 'bad request' });
        if (scrub(text).hits) return send(res, 422, { error: '개인정보로 보이는 내용은 읽지 않아요' });
        if (MOCK) return send(res, 204, '');
        const audio = await elevenlabs(text);
        return send(res, 200, audio, 'audio/mpeg');
      }
      return send(res, 404, { error: 'not found' });
    }
    return send(res, 404, 'Not found', 'text/plain; charset=utf-8');
  } catch (e) {
    // 요청 내용은 로그에 남기지 않는다
    console.error(`[${new Date().toISOString()}] ${req.method} ${url.pathname} → ${e.code || 500} ${e.message.split(' ')[0]}`);
    if (!res.headersSent) send(res, typeof e.code === 'number' ? e.code : 500, { error: '처리하지 못했어요' });
  }
});
server.listen(PORT, () => {
  console.log(`CareLog server on :${PORT} · mode:${AI_MODE} · gate:${!!ACCESS_CODE} · ai:${OR_KEY ? 'openrouter ' + OR_MODELS.join('|') : MOCK ? 'mock' : 'off'} · tts:${EL_KEY && EL_VOICE ? 'elevenlabs' : MOCK ? 'mock' : 'off'}`);
  if (!ACCESS_CODE) console.warn('⚠ ACCESS_CODE가 비어 있어요. 운영에서는 꼭 설정하세요.');
});
