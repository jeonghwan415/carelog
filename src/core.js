'use strict';
/* =========================================================
   케어로그 (CareLog) 프로토타입 — core
   - 모든 데이터는 가상 데이터이며, 이 기기에서만 암호화 저장됩니다.
   ========================================================= */

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 10);
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => ymd(new Date());
const nowHM = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const daysAgo = n => { const d = new Date(); d.setDate(d.getDate() - n); return ymd(d); };
const dayDiff = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const kDate = s => { const d = new Date(s + 'T00:00:00'); return `${d.getMonth() + 1}/${d.getDate()}(${'일월화수목금토'[d.getDay()]})`; };

/* ---------- icons ---------- */
const IC = {
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.5a5 5 0 0 1 5.5 5"/>',
  swap: '<path d="M4 8h14l-3-3M20 16H6l3 3"/>',
  doc: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
  check: '<path d="M5 12l5 5 9-10"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  dl: '<path d="M12 3v12M7 10l5 5 5-5M4 20h16"/>',
  sound: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9a4 4 0 0 1 0 6M19.5 6.5a8 8 0 0 1 0 11"/>',
  spark: '<path d="M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/><path d="M19 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3"/>',
  log: '<path d="M5 4h14v16H5z"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.5v.7M12 17h.01"/>'
};
const icon = (n, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" ${extra}>${IC[n] || ''}</svg>`;

/* ---------- 시바견 보리 (오리지널 캐릭터) ---------- */
function shiba(mood = 'normal', size = 84) {
  const O = '#E8833A', O2 = '#D46F27', C = '#FFF6EA', IN = '#F9D6B0', K = '#3A2A20';
  let eyes = '', mouth = '', extra = '';
  if (mood === 'happy') {
    eyes = `<path d="M39 63q5-6 10 0" stroke="${K}" stroke-width="3.2" fill="none" stroke-linecap="round"/><path d="M71 63q5-6 10 0" stroke="${K}" stroke-width="3.2" fill="none" stroke-linecap="round"/>`;
    mouth = `<path d="M52 82q8 7 16 0" stroke="${K}" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M56 84q4 10 8 0z" fill="#F07B7B"/>`;
  } else if (mood === 'think') {
    eyes = `<circle cx="45" cy="61" r="4.6" fill="${K}"/><circle cx="76" cy="61" r="4.6" fill="${K}"/><circle cx="46.5" cy="59.3" r="1.5" fill="#fff"/><circle cx="77.5" cy="59.3" r="1.5" fill="#fff"/>`;
    mouth = `<path d="M55 84q5 3 10 0" stroke="${K}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
    extra = `<g fill="${O2}"><circle cx="98" cy="22" r="3.4"/><circle cx="108" cy="16" r="2.6"/><circle cx="115" cy="9" r="2"/></g>`;
  } else if (mood === 'alert') {
    eyes = `<circle cx="45" cy="64" r="5.4" fill="${K}"/><circle cx="75" cy="64" r="5.4" fill="${K}"/><circle cx="46.8" cy="62" r="1.8" fill="#fff"/><circle cx="76.8" cy="62" r="1.8" fill="#fff"/>`;
    mouth = `<ellipse cx="60" cy="86" rx="4" ry="3.4" fill="${K}"/>`;
    extra = `<path d="M100 30q5 9 0 13q-5-4 0-13z" fill="#7CC4F2"/>`;
  } else if (mood === 'sleep') {
    eyes = `<path d="M39 65q5 4 10 0" stroke="${K}" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M71 65q5 4 10 0" stroke="${K}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
    mouth = `<path d="M55 83q5 3 10 0" stroke="${K}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
    extra = `<text x="92" y="30" font-size="16" font-weight="800" fill="${O2}" font-family="sans-serif">z</text><text x="102" y="18" font-size="12" font-weight="800" fill="${O2}" font-family="sans-serif">z</text>`;
  } else {
    eyes = `<circle cx="45" cy="64" r="4.8" fill="${K}"/><circle cx="75" cy="64" r="4.8" fill="${K}"/><circle cx="46.6" cy="62.2" r="1.6" fill="#fff"/><circle cx="76.6" cy="62.2" r="1.6" fill="#fff"/>`;
    mouth = `<path d="M52 82q4 4 8 0q4 4 8 0" stroke="${K}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
  }
  return `<svg viewBox="0 0 120 120" width="${size}" height="${size}" role="img" aria-label="시바견 보리">
    ${extra}
    <path d="M22 50 L28 12 Q30 8 34 11 L54 32 Z" fill="${O}"/><path d="M29 42 L32 19 L47 33 Z" fill="${IN}"/>
    <path d="M98 50 L92 12 Q90 8 86 11 L66 32 Z" fill="${O}"/><path d="M91 42 L88 19 L73 33 Z" fill="${IN}"/>
    <ellipse cx="60" cy="66" rx="44" ry="40" fill="${O}"/>
    <path d="M20 72 Q24 102 60 104 Q96 102 100 72 Q90 84 76 78 Q66 72 60 74 Q54 72 44 78 Q30 84 20 72 Z" fill="${C}"/>
    <ellipse cx="60" cy="84" rx="17" ry="13" fill="${C}"/>
    <ellipse cx="43" cy="52" rx="5" ry="3.2" fill="${C}"/><ellipse cx="77" cy="52" rx="5" ry="3.2" fill="${C}"/>
    ${eyes}
    <path d="M55 74 Q60 71 65 74 Q63 79 60 79 Q57 79 55 74 Z" fill="${K}"/>
    ${mouth}
    <ellipse cx="33" cy="79" rx="6" ry="3.6" fill="#F5A3A3" opacity=".55"/><ellipse cx="87" cy="79" rx="6" ry="3.6" fill="#F5A3A3" opacity=".55"/>
  </svg>`;
}

/* ---------- 현장 / 분류 정의 ---------- */
const SITES = {
  child: { name: '아동·청소년 이용시설', who: '아동·청소년', color: '#E8833A', head: '시설장',
    docs: [['counsel', '상담일지 (대상자별)'], ['program', '프로그램 일지 (일별)'], ['monthly', '월간 운영보고']] },
  welfare: { name: '사회복지관·이용시설', who: '이용자', color: '#3D74C6', head: '팀장',
    docs: [['case', '사례관리 기록 (대상자별)'], ['counsel', '상담일지 (대상자별)'], ['monthly', '월간 사업보고']] },
  facility: { name: '생활시설 (노인·장애인 등)', who: '입소자', color: '#2F9E6B', head: '시설장',
    docs: [['life', '생활기록 (대상자별)'], ['incident', '사고·안전 보고'], ['monthly', '월간 운영보고']] }
};
const CATS = {
  '건강': '#D9483B', '정서': '#7D5BC9', '행동': '#C9631E', '급식': '#C99A12', '투약': '#3D74C6',
  '안전': '#B8336A', '출결': '#5E7C8A', '학습': '#2F9E6B', '상담': '#0F8A8A', '기타': '#8C8178'
};
const CAT_KEYS = {
  '건강': ['기침', '열', '아프', '아파', '두통', '복통', '배탈', '콧물', '병원', '컨디션', '감기', '혈압', '어지러'],
  '정서': ['말수', '혼자 있', '울', '슬프', '우울', '위축', '불안', '짜증', '화가', '화를', '속상', '외로', '기분', '눈물', '무기력', '즐거', '웃'],
  '행동': ['다툼', '다퉜', '다퉈', '때리', '거부', '공격', '산만', '욕', '싸움', '싸웠', '갈등', '던졌'],
  '급식': ['점심', '저녁', '간식', '식사', '먹', '밥', '남김', '편식'],
  '투약': ['약을', '약 ', '약은', '혈압약', '투약', '복용', '처방'],
  '안전': ['넘어', '낙상', '다쳤', '다침', '상처', '멍', '피가', '부딪', '화상'],
  '출결': ['결석', '지각', '조퇴', '미등원', '등원 안', '안 왔', '오지 않'],
  '학습': ['숙제', '공부', '학습', '시험', '받아쓰기', '독서', '수학'],
  '상담': ['상담', '면담', '보호자', '가족', '연락', '면회', '통화']
};
const NEG = ['울', '슬프', '우울', '위축', '불안', '짜증', '화가', '화를', '속상', '외로', '눈물', '무기력', '다퉜', '다퉈', '갈등'];
const MEAL_LOW = ['안 먹', '절반', '남김', '남기', '거부', '조금만', '못 먹', '못 드', '안 드', '거르', '먹지 않', '반만'];
const URGENT = ['학대', '자해', '죽고 싶', '죽고싶', '맞았', '때렸', '성추행', '방임', '굶', '가출', '자살', '폭행'];
const HIGH = ['낙상', '넘어', '다쳤', '상처', '피가', '고열', '열이', '투약 누락', '약을 안', '약 안', '응급', '결석', '멍', '어지러'];

/* ---------- 가명 처리 (AI 전송 전) ---------- */
function givenName(n) { return n.length >= 3 ? n.slice(1) : n; }
function maskName(n) { if (!n) return ''; if (n.length <= 2) return n[0] + '*'; return n[0] + '*'.repeat(n.length - 2) + n[n.length - 1]; }
function pseudonymize(text, subjects) {
  let out = String(text);
  const map = {};
  // 긴 이름부터 치환
  const pairs = [];
  subjects.forEach(s => {
    pairs.push([s.name, s.code]); const g = givenName(s.name); if (g !== s.name && g.length >= 2) pairs.push([g, s.code]);
    (s.rel || []).forEach(n => { n = String(n).trim(); if (n.length >= 2) pairs.push([n, s.code + '의 관련인']); });
  });
  pairs.sort((a, b) => b[0].length - a[0].length);
  pairs.forEach(([nm, code]) => { if (out.includes(nm)) { out = out.split(nm).join(code); map[code] = true; } });
  const found = [];
  out = out.replace(/\d{6}\s*-\s*[1-4]\d{6}/g, () => { found.push('주민번호'); return '[주민번호 삭제]'; });
  out = out.replace(/01[016789][-\s.]?\d{3,4}[-\s.]?\d{4}/g, () => { found.push('전화번호'); return '[전화번호 삭제]'; });
  out = out.replace(/0\d{1,2}-\d{3,4}-\d{4}/g, () => { found.push('전화번호'); return '[전화번호 삭제]'; });
  out = out.replace(/[가-힣]+(시|구|군)\s?[가-힣0-9]+(로|길|동)\s?\d+(-\d+)?(번지)?/g, () => { found.push('주소'); return '[주소 삭제]'; });
  out = out.replace(/\d{1,4}동\s?\d{1,4}호/g, () => { found.push('주소'); return '[호수 삭제]'; });
  out = out.replace(/[가-힣]{2,}(초등학교|중학교|고등학교|대학교|병원|의원|요양원|요양병원|복지관|아동센터|교회|성당|아파트|어린이집|유치원)/g, () => { found.push('기관·장소 이름'); return '[기관·장소명]'; });
  return { text: out, codes: Object.keys(map), removed: [...new Set(found)] };
}
function unpseudo(text, subjects, masked = false) {
  let out = String(text);
  subjects.forEach(s => { out = out.split(s.code).join(masked ? maskName(s.name) : s.name); });
  return out;
}

/* ---------- 규칙 기반 분류기 (AI를 쓸 수 없을 때) ---------- */
function ruleClassify(text) {
  const cats = Object.keys(CAT_KEYS).filter(c => CAT_KEYS[c].some(k => text.includes(k)));
  if (!cats.length) cats.push('기타');
  const urgent = URGENT.some(k => text.includes(k));
  let priority = urgent ? '높음' : HIGH.some(k => text.includes(k)) ? '높음' : (cats.includes('정서') || cats.includes('행동') || cats.includes('건강')) ? '보통' : '낮음';
  let summary = text.replace(/\s+/g, ' ').trim();
  if (summary.length > 70) summary = summary.slice(0, 68) + '…';
  const follow = urgent ? '관리자에게 즉시 보고하고 기관 절차를 따르세요.'
    : cats.includes('안전') ? '상태를 다시 확인하고 필요하면 보호자에게 알리세요.'
    : cats.includes('건강') ? '다음 근무 때 상태를 한 번 더 확인하세요.'
    : cats.includes('정서') ? '편한 시간에 짧게 이야기를 나눠 보세요.' : '';
  return { cats: cats.slice(0, 3), priority, summary, followup: follow, urgent };
}
function splitBySubject(text, subjects) {
  // 문장을 나눠 대상자 이름이 나오는 문장끼리 묶는다
  const sents = text.split(/(?<=[.!?。]|다\s|요\s|함\s|음\s)|\n+/).map(s => s && s.trim()).filter(Boolean);
  const groups = {}; let last = null;
  sents.forEach(s => {
    const hit = subjects.find(sb => s.includes(sb.name) || s.includes(givenName(sb.name)) || s.includes(sb.code));
    if (hit) last = hit.id;
    const key = last || '_';
    (groups[key] = groups[key] || []).push(s);
  });
  return groups;
}

/* ---------- 암호화 저장소 (AES-256-GCM, PBKDF2) ---------- */
const STORE_KEY = 'carelog.v1';
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const CRYPTO_OK = !!(window.crypto && crypto.subtle);
function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
function lsDel(k) { try { localStorage.removeItem(k); } catch (e) { } }
async function deriveKey(pin, salt, iterations = 300000) {
  const base = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function pinHash(pin, saltB64) { const base = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits']); const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: unb64(saltB64), iterations: 300000, hash: 'SHA-256' }, base, 256); return b64(bits); }
async function sealData(key, salt, obj, pinLen = 6) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj)));
  return JSON.stringify({ v: 1, alg: 'AES-256-GCM/PBKDF2-SHA256-300k', iter: 300000, pinLen, salt: b64(salt), iv: b64(iv), ct: b64(ct) });
}
/* PIN 강도 검사: 같은 숫자 반복, 연속 숫자, 두세 자리 반복 패턴, 흔한 번호 */
function weakPin(p) {
  if (/^(\d)\1+$/.test(p)) return true;
  const d = [...p].map(Number), up = d.every((x, i) => !i || x === (d[i - 1] + 1) % 10), down = d.every((x, i) => !i || x === (d[i - 1] + 9) % 10);
  if (up || down) return true;
  if (/^(\d\d)\1+$/.test(p) || /^(\d\d\d)\1$/.test(p)) return true;
  return ['112233', '123123', '102030', '111222', '121212', '520520', '1004', '0101', '7777'].includes(p);
}
const PIN_LEN = 6;
async function openData(pin, raw) {
  const o = JSON.parse(raw);
  const salt = unb64(o.salt);
  const key = await deriveKey(pin, salt, o.iter || 150000);
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(o.iv) }, key, unb64(o.ct));
  return { key, salt, pinLen: o.pinLen || 4, oldKdf: !o.iter, data: JSON.parse(dec.decode(pt)) };
}

/* ---------- 가상 데이터 ---------- */
const COLORS = ['#E8833A', '#7D5BC9', '#3D74C6', '#2F9E6B', '#B8336A', '#0F8A8A', '#C99A12', '#5E7C8A'];
const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
function codeFor(i) { return '대상자' + (i < 26 ? ALPHA[i] : String(i + 1)); }
const SEED_SUBJECTS = {
  child: [['김하준', '초3'], ['이서윤', '초5'], ['박도윤', '초2'], ['최지아', '초4'], ['정민준', '초6']],
  welfare: [['한영숙', '독거 어르신'], ['오준호', '청년 1인가구'], ['서미란', '한부모 가정'], ['윤태식', '중장년'], ['장은비', '다문화 가정']],
  facility: [['강순자', '302호'], ['윤덕수', '305호'], ['한말순', '308호'], ['오영길', '311호'], ['배정임', '314호']]
};
const SEED_RECORDS = {
  child: [
    [6, 0, '하준이 친구와 블록 놀이 중 다퉈서 울었음. 이야기 나눈 뒤 진정함.'],
    [5, 0, '하준이 오늘도 위축되어 보이고 간식을 절반만 먹음.'],
    [3, 0, '하준이 숙제 시간에 엎드려 있고 기분이 안 좋다고 함. 속상한 일 있냐고 묻자 고개만 저음.'],
    [6, 1, '서윤이 받아쓰기 90점 받아서 즐거워함.'],
    [4, 2, '도윤이 결석. 보호자 연락 안 됨.'],
    [2, 2, '도윤이 결석. 오후에 보호자와 통화, 감기라고 함.'],
    [1, 2, '도윤이 결석 3일째. 보호자 통화 다시 시도 예정.'],
    [1, 3, '지아 점심 잘 먹고 독서 프로그램에 적극 참여함.'],
    [0, 4, '민준이 축구하다 넘어져 무릎에 상처. 소독하고 밴드 붙임. 보호자에게 알림.'],
    [0, 0, '하준이 오늘 등원 후 말수가 적고 혼자 있으려 함.']
  ],
  welfare: [
    [6, 0, '영숙 어르신 가정방문. 최근 식사를 거르고 무기력하다고 하심.'],
    [3, 0, '영숙 어르신 전화 상담. 외로우시다며 눈물 보이심.'],
    [1, 0, '영숙 어르신 도시락 배달 시 절반 남기심. 기분이 우울하다고 하심.'],
    [5, 1, '준호 씨 초기상담. 구직 상담 희망, 이력서 작성 지원 연계 예정.'],
    [4, 2, '미란 씨 자녀 돌봄 문제로 상담. 방과후 돌봄 기관 정보 안내.'],
    [2, 3, '태식 씨 혈압약 복용을 잊는다고 함. 복약 알림 방법 안내.'],
    [0, 4, '은비 씨 가족과 통화 상담. 한국어 교실 연계 희망.'],
    [0, 1, '준호 씨 이력서 초안 완성. 다음 주 면접 연습 예정.']
  ],
  facility: [
    [6, 0, '순자 어르신 점심 절반 드심. 오후에 기침 조금.'],
    [4, 0, '순자 어르신 저녁 식사 남김. 기침 지속, 간호사에게 전달.'],
    [1, 0, '순자 어르신 점심 거의 못 드심. 열 37.8도, 병원 진료 예정.'],
    [5, 1, '덕수 어르신 산책 중 즐거워하심. 가족 면회 있었음.'],
    [2, 2, '말순 어르신 화장실 가다 넘어지실 뻔함. 낙상 위험 매트 설치 요청.'],
    [0, 2, '말순 어르신 아침 투약 누락 확인. 9시 30분에 복용 완료, 간호사 보고.'],
    [3, 3, '영길 어르신 프로그램 참여 거부하시고 짜증 내심.'],
    [0, 4, '정임 어르신 오후 컨디션 양호, 노래 프로그램 적극 참여.']
  ]
};
function buildSeed(site) {
  const subjects = SEED_SUBJECTS[site].map(([name, tag], i) => ({ id: 's' + (i + 1), code: codeFor(i), name, tag, color: COLORS[i % COLORS.length], consent: i === 4 ? 'unknown' : 'yes', consentAt: i === 4 ? '' : daysAgo(40) }));
  let no = 0;
  const records = SEED_RECORDS[site].map(([ago, si, raw]) => {
    const r = ruleClassify(raw);
    no++;
    return { id: uid(), no, subjectId: subjects[si].id, date: daysAgo(ago), time: pad(9 + (no % 8)) + ':' + pad((no * 7) % 60), raw, summary: r.summary, cats: r.cats, priority: r.priority, urgent: r.urgent, followup: r.followup, confirmed: true, by: ago ? '이전 근무자' : '나', ai: false };
  }).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).map((r, i) => ({ ...r, no: i + 1 }));
  return {
    v: 1, site, demo: true, subjects, records, nextNo: records.length + 1,
    handovers: [], audit: [], acks: {}, docs: [],
    rules: { days: 7, emotion: 3, absence: 2, meal: 2 },
    settings: { lockMin: 5, retention: 365, bigText: false, logi: true, logiVoice: false, ai: true, role: 'staff', privacyScreen: true, watermark: true, orgName: '' },
    createdAt: new Date().toISOString()
  };
}
