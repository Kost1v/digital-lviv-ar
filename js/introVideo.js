// Вступний відеофрагмент (12 с, 30–60 fps, 16:9) із субтитрами та логотипом (Лаб. 3).
// Реалізовано на Canvas 2D + синхронізований передзвін Львівської ратуші.
export class IntroVideoPlayer {
  constructor(canvas, timeEl, playBtn) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.timeEl = timeEl;
    this.playBtn = playBtn;
    this.duration = 12.0;
    this.running = false;
    this.t0 = 0;
    this.raf = 0;
    this.logo = new Image();
    this.logo.src = 'assets/branding/logo_digital_lviv.svg';
    this.chime = new Audio('assets/audio/audio_ratusha_chime.wav');
    this.chime.volume = 0.45;
  }

  start() {
    this.stop();
    this.running = true;
    this.t0 = performance.now();
    this.playBtn.textContent = 'Пауза';
    this.chime.currentTime = 0;
    this.chime.play().catch(() => {});
    const loop = now => {
      if (!this.running) return;
      const t = Math.min(this.duration, (now - this.t0) / 1000);
      this.renderFrame(t);
      const s = String(Math.floor(t)).padStart(2, '0');
      this.timeEl.textContent = `00:${s} / 00:12`;
      if (t >= this.duration) {
        this.running = false;
        this.playBtn.textContent = 'Відтворити знову';
        return;
      }
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.chime.pause();
    this.playBtn.textContent = 'Відтворити знову';
  }

  toggle() {
    if (this.running) this.stop();
    else this.start();
  }

  renderFrame(t) {
    const g = this.ctx, W = this.canvas.width, H = this.canvas.height;
    const k = t / this.duration;

    // Небо: плавний перехід від вечірнього синього до золотого сяйва
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#0c1528');
    sky.addColorStop(0.6, '#1a2b4c');
    sky.addColorStop(1, '#263b64');
    g.fillStyle = sky;
    g.fillRect(0, 0, W, H);

    // Золоте коло-сонце за вежею (плавно підіймається)
    const sunY = H * (0.46 - k * 0.12);
    const rad = g.createRadialGradient(W / 2, sunY, 30, W / 2, sunY, 195);
    rad.addColorStop(0, 'rgba(246, 204, 99, 0.95)');
    rad.addColorStop(0.65, 'rgba(230, 175, 46, 0.72)');
    rad.addColorStop(1, 'rgba(230, 175, 46, 0)');
    g.fillStyle = rad;
    g.beginPath(); g.arc(W / 2, sunY, 195, 0, Math.PI * 2); g.fill();

    // Силует площі Ринок і Львівської ратуші (легкий zoom-in камери)
    g.save();
    const zoom = 1 + k * 0.06;
    g.translate(W / 2, H * 0.85);
    g.scale(zoom, zoom);
    g.translate(-W / 2, -H * 0.85);

    const blocks = [
      [40, 330, 150, 210], [190, 275, 135, 265], [325, 230, 100, 310],
      [425, 125, 110, 415], [535, 230, 100, 310], [635, 280, 135, 260], [770, 335, 150, 205],
    ];
    g.fillStyle = '#141e33';
    g.strokeStyle = '#e6af2e';
    g.lineWidth = 2;
    for (const [x, y, w, h] of blocks) {
      g.fillRect(x, y, w, h);
      g.strokeRect(x, y, w, h);
    }
    // Шпиль
    g.beginPath(); g.moveTo(425, 125); g.lineTo(480, 56); g.lineTo(535, 125); g.closePath();
    g.fillStyle = '#2c6658'; g.fill(); g.stroke();
    // Циферблат
    g.beginPath(); g.arc(480, 172, 26, 0, Math.PI * 2);
    g.fillStyle = '#f8f7f2'; g.fill(); g.stroke();
    g.strokeStyle = '#141e33'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(480, 172); g.lineTo(480, 153); g.moveTo(480, 172); g.lineTo(495, 172); g.stroke();
    // Вікна спалахують теплим золотим світлом
    const winAlpha = Math.min(1, 0.35 + k * 0.8);
    g.fillStyle = `rgba(246, 204, 99, ${winAlpha.toFixed(2)})`;
    for (let x = 68; x < 885; x += 32) {
      if (x > 410 && x < 545) continue;
      for (let y = 355; y < 445; y += 34) {
        g.fillRect(x, y, 14, 19);
      }
    }
    g.restore();

    // Таймкод зверху зліва
    g.fillStyle = 'rgba(12, 19, 34, 0.78)';
    g.fillRect(20, 18, 198, 34);
    g.fillStyle = '#f6cc63';
    g.font = '700 15px Inter, system-ui, sans-serif';
    g.textAlign = 'left';
    const fr = String(Math.floor((t % 1) * 30)).padStart(2, '0');
    const sec = String(Math.floor(t)).padStart(2, '0');
    g.fillText(`00:00:${sec}:${fr}  •  720p`, 32, 40);

    // Водяний знак логотипу (Лаб. 2 + 3)
    if (this.logo.complete) g.drawImage(this.logo, W - 86, 16, 68, 68);

    // Субтитри (доступність W3C з Лаб. 3)
    let sub1 = 'Львівська ратуша — історичний символ міста з 1835 року.';
    let sub2 = 'Висота вежі становить 65 метрів — найвища в Україні.';
    if (t >= 6.0) {
      sub1 = '408 сходинок ведуть на панорамний оглядовий майданчик.';
      sub2 = 'Досліджуйте 3D-модель у режимі AR або «Огляд 360°».';
    }
    g.fillStyle = 'rgba(10, 15, 28, 0.86)';
    g.fillRect(70, H - 92, W - 140, 74);
    g.strokeStyle = 'rgba(230, 175, 46, 0.45)';
    g.strokeRect(70, H - 92, W - 140, 74);
    g.textAlign = 'center';
    g.fillStyle = '#ffffff';
    g.font = '700 20px Inter, system-ui, sans-serif';
    g.fillText(sub1, W / 2, H - 60);
    g.fillStyle = '#f6cc63';
    g.font = '500 17px Inter, system-ui, sans-serif';
    g.fillText(sub2, W / 2, H - 32);

    // Fade In / Fade Out по 0,5 с (Лаб. 3)
    let fade = 0;
    if (t < 0.5) fade = 1 - t / 0.5;
    else if (t > this.duration - 0.5) fade = (t - (this.duration - 0.5)) / 0.5;
    if (fade > 0) {
      g.fillStyle = `rgba(8, 13, 24, ${Math.min(1, fade).toFixed(3)})`;
      g.fillRect(0, 0, W, H);
    }
  }
}
