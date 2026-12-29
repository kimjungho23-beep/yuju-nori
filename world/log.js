// 놀이 기록: 유주가 무엇을 오래 만졌는지, 어느 방에 오래 있었는지 날마다 세어서 부모 메뉴에 보여 줘요.
// 이 태블릿 안에만 두 주 동안 남아요. 어디로도 보내지 않아요.
import { W, spare } from './core/world.js';

const KEY = 'yj_log', DAYS = 14, ROOM = { yard: '마당', bath: '욕실', kit: '부엌', bed: '침실' };
const PAL = { yuju: globalThis.APP ? globalThis.APP.text('유주') : '유주', rabbit: '토끼', puppy: '강아지', cat: '고양이', bear: '곰', panda: '판다', elephant: '코끼리', pig: '돼지', chick: '병아리', sheep: '양', lion: '사자', tiger: '호랑이', monkey: '원숭이', shark: '상어', whale: '고래', dolphin: '돌고래', octo: '문어', turtle: '거북이', crab: '꽃게', fish: '물고기', penguin: '펭귄', giraffe: '기린', fox: '여우', squirrel: '다람쥐', raccoon: '너구리', deer: '사슴', koala: '코알라', duck: '오리', cow: '소', frog: '개구리', hedgehog: '고슴도치', snail: '달팽이' };
const EAT = { pepper: '고추', cone: '아이스크림', goguma: '고구마', cake: '케이크', cookie: '쿠키', cotton: '솜사탕', honey: '꿀', star: '별사탕', lolly: '막대사탕', jelly: '젤리', popcorn: '팝콘', melon: '수박', milk: '우유', corn: '옥수수', rice: '밥', tteok: '떡', cheese: '치즈' };
// 그림 파일 이름 → 부르는 이름(앞부분만 맞아도 돼요)
const ART = [['sponge', '스펀지'], ['shampoo', '샴푸'], ['shower', '샤워기'], ['ba_towel', '수건'], ['tbrush', '칫솔'], ['bb_wand', '비눗방울'], ['ba_bomb', '거품 공'], ['ba_whale', '고래 물총'], ['duck', '오리 인형'], ['cup', '컵'], ['faucet', '수도꼭지'], ['sink', '세면대'], ['toilet', '변기'], ['stool', '의자'], ['pot', '화분'], ['wcan', '물뿌리개'], ['spoon', '국자'], ['lid', '냄비 뚜껑'], ['stove', '가스레인지'], ['clock', '시계'], ['curtain', '커튼'], ['musicbox', '오르골'], ['pillow', '베개'], ['bed', '침대'], ['nstand', '등불'], ['blanket', '이불'], ['sn_ball', '눈덩이'], ['sn_', '눈사람 꾸미기'], ['xm_', '트리 장식'], ['xtree', '크리스마스트리'], ['bell', '종'], ['cloud', '구름'], ['sky_', '해와 달'], ['tr_', '기차'], ['fc_', '눈·코·입 붙이기']];
const CLS = { Sled: '산타 썰매', Gift: '크리스마스 선물', Cart: '기차', Tramp: '트램펄린', Parcel: '소포', Robe: '옷장', Box: '장난감 상자', Line: '빨랫줄', Cloud: '구름', Dream: '꿈', Quilt: '이불', Block: '블록', Ball: '공', Torch: '손전등', Keys: '건반', Piano: '피아노', Drum: '북', Maracas: '마라카스', Horn: '나팔', Teddy: '곰 인형', Balloon: '풍선', Bandaid: '반창고', Lens: '돋보기', Face: '눈·코·입 붙이기', Sticky: '붙이는 장난감', Lay: null, Front: null };
// 그림 한 장으로 되어 있지 않은 붙박이들은 장소가 붙인 이름으로
const PLACE = { yard: { hs: '집', sf: '눈밭', mudSf: '진흙' }, bath: { lamp: '전등', wind: '창문', plug: '욕조 마개', mir: '거울' }, kit: { lamp: '전등', wind: '창문', fr: '냉장고', door: '냉장고', stv: '가스레인지', potB: '냄비', tabB: '식탁', can: '쓰레기통' }, bed: { lamp: '등불', wind: '창문', frame: '침대', dl: '커튼', dr: '커튼' } };
function label() { for (const id in PLACE) { const p = W.P[id]; if (p) for (const k in PLACE[id]) if (p[k] && typeof p[k] === 'object') p[k].logName = PLACE[id][k]; } const t = W.things.find(t => t.place && t.place.id === 'bath' && t.constructor.name === 'Prop' && !t.tx && !t.logName && t.w > 600); if (t) t.logName = '욕조'; }
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k), num = v => typeof v === 'number' && isFinite(v) && v >= 0 ? v : 0;

function nameOf(t, sf) {
  if (sf) return sf.logName || null; if (t.logName) return t.logName; if (t.isFriend || t.kind === 'critter') return PAL[t.id] || PAL[(t.tx && t.tx.url || '').split('/').pop().split('.')[0]] || null; if (t.kind === 'food') return EAT[t.name || t.key] || '음식';
  const c = t.constructor.name; if (own(CLS, c)) return CLS[c]; const a = (t.tx && t.tx.url || '').split('/').pop(); for (const [k, n] of ART) if (a.startsWith(k)) return n; return t.kind === 'toy' || t.kind === 'part' ? '장난감' : null;
}
const dayOf = d => d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2), since = n => { const d = new Date(); d.setDate(d.getDate() - n + 1); return dayOf(d); };   // since(7): 오늘까지 이레의 첫날
const today = () => dayOf(new Date());
let all = null, day = null, dayT = 0, wrote = 0, turn = 0, key = '', past = '';
const isO = o => !!o && typeof o === 'object' && !Array.isArray(o), OK = /^\d{4}-\d\d-\d\d$/;
function read() {   // 깨진 칸은 버리고 읽어요
  const o = {}; try { const a = JSON.parse(localStorage.getItem(KEY)); if (isO(a)) for (const k in a) if (OK.test(k) && isO(a[k]) && isO(a[k].r) && isO(a[k].t)) o[k] = a[k]; } catch { } return o;
}
function open() {   // 오늘 칸을 열어요(날이 바뀌면 새 칸, 두 주가 지난 칸은 지우기)
  if (!all) { all = read(); label(); } const k = today(); day = all[k] || (all[k] = { r: {}, t: {} }); turn = new Date().setHours(24, 0, 0, 0); const old = since(DAYS); for (const q of Object.keys(all)) if (q < old) delete all[q];
  if (key !== k) { key = k; past = Object.keys(all).filter(q => q !== k).map(q => JSON.stringify(q) + ':' + JSON.stringify(all[q]) + ',').join(''); }   // 지난날은 이제 안 바뀌니까 글로 한 번만 바꿔 두고, 적을 때는 오늘 것만 새로 바꿔요
}
export const Log = {
  tick(dt) {
    if (!day || (dayT -= dt) <= 0 || Date.now() >= turn) { dayT = 30; open(); } if (W.idle > 20) return; const h = W.here(), r = h && ROOM[h.id]; if (r) day.r[r] = num(day.r[r]) + dt;
    for (const p of W.ptr.values()) {
      const t = p.thing || p.sf; if (!t) continue; let n = p.lgT === t ? p.lg : (p.lgT = t, p.lg = nameOf(t, p.thing ? null : p.sf)); if (!n) continue;
      const q = own(day.t, n) && Array.isArray(day.t[n]) ? day.t[n] : (day.t[n] = [0, 0]); q[0] = num(q[0]) + dt; if (p.lgN !== n) { p.lgN = n; q[1] = num(q[1]) + 1; }
    }
    if (W.t - wrote > 15) { wrote = W.t; spare(() => this.save()); }
  },
  save() { if (!day) return; wrote = W.t; try { localStorage.setItem(KEY, '{' + past + JSON.stringify(key) + ':' + JSON.stringify(day, (k, v) => typeof v === 'number' ? Math.round(v * 10) / 10 : v) + '}'); } catch { } },
  clear() { all = {}; day = null; dayT = 0; key = past = ''; try { localStorage.removeItem(KEY); } catch { } },
  // 요 며칠 동안: 방마다 머문 초, 가장 오래 만진 것 [이름, 초, 번]
  sum(days = 7, top = 6) {
    if (!all) open(); const R = {}, T = {}; const from = since(days), to = today(); for (const k in all) { if (k < from || k > to) continue; const d = all[k]; for (const n in d.r) R[n] = (R[n] || 0) + num(d.r[n]); for (const n in d.t) if (Array.isArray(d.t[n])) { const q = T[n] || (T[n] = [0, 0]); q[0] += num(d.t[n][0]); q[1] += num(d.t[n][1]); } }
    return { rooms: Object.entries(R).sort((a, b) => b[1] - a[1]), things: Object.entries(T).map(([n, q]) => [n, q[0], q[1]]).sort((a, b) => b[1] - a[1]).slice(0, top) };
  },
};
