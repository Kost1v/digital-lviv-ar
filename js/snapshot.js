// Знімок AR-сцени та розмите студійне тло для режиму огляду 360°.
import { $ } from './ui.js';
import { ATMOSPHERES } from './config.js';

const cover = (g, src, sw, sh, W, H) => {
  const k = Math.max(W / sw, H / sh);
  g.drawImage(src, (W - sw * k) / 2, (H - sh * k) / 2, sw * k, sh * k);
};

let poster;
const loadPoster = () => poster || (poster = new Promise((res, rej) => {
  const img = new Image();
  img.onload = () => res(img);
  img.onerror = rej;
  img.src = 'assets/hero.webp';
}));

export async function paintBackdrop(canvas, video) {
  const src = video && video.videoWidth ? video : await loadPoster();
  const W = 200, H = Math.round(W * innerHeight / innerWidth);
  const tiny = document.createElement('canvas');
  tiny.width = 40; tiny.height = Math.max(1, Math.round(H / 5));
  cover(tiny.getContext('2d'), src, src.videoWidth || src.width, src.videoHeight || src.height, tiny.width, tiny.height);
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d');
  g.imageSmoothingQuality = 'high';
  if ('filter' in g) g.filter = 'blur(4px)';
  g.drawImage(tiny, 0, 0, W, H);
  g.filter = 'none';
  g.fillStyle = 'rgba(10, 16, 30, .58)';
  g.fillRect(0, 0, W, H);
}

export async function snapshot({ stage, video, ui, studio, demo, atm }) {
  const cv = stage.canvas, W = cv.width, H = cv.height;
  const out = document.createElement('canvas');
  out.width = W; out.height = H;
  const g = out.getContext('2d');
  if (studio) {
    g.drawImage($('backdrop'), 0, 0, W, H);
  } else {
    if (!demo && video.videoWidth) cover(g, video, video.videoWidth, video.videoHeight, W, H);
    const tint = ATMOSPHERES[atm].tint;
    if (tint !== 'transparent') { g.fillStyle = tint; g.fillRect(0, 0, W, H); }
  }
  stage.render();
  g.drawImage(cv, 0, 0);
  g.font = `700 ${Math.round(Math.min(W, H) * 0.034)}px Inter, system-ui, sans-serif`;
  g.fillStyle = 'rgba(246, 204, 99, .95)';
  g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 10;
  g.textAlign = 'center';
  g.fillText('Цифровий Львів · AR (Львівська ратуша)', W / 2, H - Math.min(W, H) * 0.05);

  const blob = await new Promise(res => out.toBlob(res, 'image/png'));
  if (!blob) throw new Error('toBlob');
  const img = $('shotImg'), save = $('shotSave'), share = $('shotShare');
  if (img.src.startsWith('blob:')) URL.revokeObjectURL(img.src);
  const url = URL.createObjectURL(blob);
  img.src = url;
  save.href = url;
  save.onclick = () => ui.toast('Знімок збережено');
  const file = new File([blob], 'digital-lviv-ar.png', { type: 'image/png' });
  const canShare = !!navigator.canShare?.({ files: [file] });
  share.hidden = !canShare;
  share.onclick = () => navigator.share({ files: [file], title: 'Цифровий Львів · AR' }).catch(() => {});
  save.classList.toggle('primary', !canShare);
  save.classList.toggle('ghost', canShare);
  await img.decode().catch(() => {});
  $('shot').showModal();
}
