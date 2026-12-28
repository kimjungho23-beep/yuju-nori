// 거울에 비치는 진짜 내 얼굴(앞 카메라). 부모님이 설정에서 켰을 때만(yj_cam), 거울이 찾는 동안만 열려요.
// 화면에 비추기만 하고 저장하거나 보내지 않아요. 2초 동안 안 쓰거나 앱이 숨으면 바로 꺼요
const N = 256; let v = null, st = null, busy = false, no = false, used = -1e9, tm = 0, n = 0, g = null, tex = null;
const may = () => { try { return !no && !document.hidden && localStorage.getItem('yj_cam') === '1' && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia); } catch { return false; } };
const stop = () => { clearInterval(tm); if (st) for (const t of st.getTracks()) t.stop(); st = null; if (v) v.srcObject = null; };
async function open() {
  busy = true; try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } });
    if (!may() || performance.now() - used > 2000) { for (const t of s.getTracks()) t.stop(); return; }   // 여는 사이에 거울을 떠났어요
    st = s; v = v || document.createElement('video'); v.muted = v.playsInline = true; v.srcObject = s; v.play().catch(() => { }); clearInterval(tm); tm = setInterval(() => { if (performance.now() - used > 2000 || !may()) stop(); }, 400);
  } catch { no = true; } finally { busy = false; }   // 허락이 안 되면 다시 묻지 않고 친구가 비치는 거울 그대로
}
document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
export const Cam = {
  get live() { return !!st && !!v && v.videoWidth > 0 && v.readyState > 1; },
  // 매 장면 부르면 거울처럼 뒤집힌 얼굴 그림을 줘요. 아직 없으면 null
  face(R) {
    used = performance.now(); if (!st) { if (!busy && may()) open(); return null; } if (!this.live) return null;
    if (n++ % 2 === 0 || !tex) { if (!g) { const c = document.createElement('canvas'); c.width = c.height = N; g = c.getContext('2d'); } const s = Math.min(v.videoWidth, v.videoHeight); g.setTransform(-1, 0, 0, 1, N, 0); g.drawImage(v, (v.videoWidth - s) / 2, (v.videoHeight - s) / 2, s, s, 0, 0, N, N); if (tex) R.updateSource(tex, g.canvas); else tex = R.fromSource(g.canvas, {}); }
    return tex;
  },
};
