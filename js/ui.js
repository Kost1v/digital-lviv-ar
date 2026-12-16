// Увесь DOM-інтерфейс проєкту «Цифровий Львів · AR» (Лаб. 4).
import { vibrate } from './util.js';
import { Snd } from './audio.js';
import { ATMOSPHERES, ROUTE_INFO } from './config.js';

export const $ = id => document.getElementById(id);

const COACH = {
  ar: '1 палець – рух · 2 пальці – масштаб і поворот',
  rot: 'Вліво-вправо – обертання · вгору-вниз – нахил',
  insp: 'Крутіть пальцем у всі боки · 2 пальці – масштаб · торкніться точки',
};
const body = document.body;
const ATM_ICON = ['#i-sun', '#i-sunset', '#i-moon', '#i-snow'];
const fmt = s => `00:${String(Math.floor(s)).padStart(2, '0')}`;

export class UI {
  constructor() {
    this.timers = {};
    this.hotspots = [];
    this.mode = 'move';
    this.studioOnly = false;
  }

  show(id, on) { $(id).classList.toggle('off', !on); }

  timed(id, ms) {
    this.show(id, true);
    clearTimeout(this.timers[id]);
    this.timers[id] = setTimeout(() => this.show(id, false), ms);
  }

  hideNow(id) { clearTimeout(this.timers[id]); this.show(id, false); }

  toast(text, ms = 2200) { $('toast').textContent = text; this.timed('toast', ms); }

  coach(kind, ms = 6000) {
    if (!kind) return this.hideNow('coach');
    $('coach').textContent = COACH[kind];
    this.timed('coach', ms);
  }

  status(cls, text) { $('status').className = cls; $('statusTxt').textContent = text; }

  scanning(on) {
    body.classList.toggle('scanning', on);
    clearTimeout(this.timers.tips);
    $('scan').classList.remove('tips');
    $('scanTip').textContent = 'Тримайте телефон за 30–50 см, без відблисків на плакаті';
    if (on) this.timers.tips = setTimeout(() => $('scan').classList.add('tips'), 6000);
  }

  pressed(id, on) {
    const el = $(id);
    el.classList.toggle('on', on);
    el.setAttribute('aria-pressed', String(on));
  }

  /* ───────── події сцени ───────── */
  onFound(count, hiking) {
    this.scanning(false);
    this.status('found', 'Плакат розпізнано');
    if (hiking) { this.show('hike', true); return; }
    if (!this.guideOpen) this.timed('info', 5200);
    if (count === 1) { this.timers.first = setTimeout(() => this.coach('ar'), 5400); }
  }

  onLost() {
    clearTimeout(this.timers.first);
    this.status('lost', 'Плакат втрачено · наведіть камеру');
    this.hideNow('info'); this.coach(null); this.show('hike', false);
    this.scanning(true);
  }

  onGesture() { this.coach(null); this.hideNow('info'); this.atmSheet(false); }

  onInspect(on, studioOnly = false) {
    this.studioOnly = on && studioOnly;
    document.body.classList.toggle('studio', on);
    this.pressed('btnInspect', on && !studioOnly);
    $('inspTxt').textContent = !on ? 'Огляд 360°' : studioOnly ? 'Камера' : 'Вийти';
    $('inspIcon').setAttribute('href', on && studioOnly ? '#i-camera' : '#i-cube');
    $('btnMode').hidden = on;
    this.hideNow('info');
    if (on) {
      this.scanning(false);
      this.status('found', 'Огляд 360°');
      this.coach('insp', 6000);
    } else this.coach(null);
  }

  onReturned(shown) {
    if (shown) { this.scanning(false); this.status('found', 'Плакат розпізнано'); }
    else { this.scanning(true); this.status('', 'Наведіть камеру на AR-плакат'); }
  }

  onHike(on, finished = false) {
    this.pressed('btnHike', on);
    $('hikeTxt').textContent = on ? 'Стоп' : 'Екскурсія';
    this.hideNow('info'); this.coach(null);
    if (on) this.guidePanel(false);
    clearTimeout(this.timers.hike);
    if (on) { this.hikeProgress(0, ROUTE_INFO.steps, ROUTE_INFO.height); this.show('hike', true); }
    else if (finished) {
      this.toast('Оглядовий майданчик (65 м) досягнуто!', 2800);
      this.timers.hike = setTimeout(() => this.show('hike', false), 1800);
    } else this.show('hike', false);
  }

  hikeProgress(k, steps, height) {
    const curSteps = Math.round(k * steps);
    const curM = Math.round(k * height);
    $('hikeKm').textContent = `${curSteps} з ${steps} сх. (${curM} м)`;
    $('hikeFill').style.transform = `scaleX(${k})`;
  }

  onTour(on) {
    this.pressed('btnTour', on);
    $('tourTxt').textContent = on ? 'Стоп' : 'Тур';
    if (!on) this.tourProgress(0);
    else { this.coach(null); this.guidePanel(false); }
  }

  tourProgress(k) { $('cardProgress').style.transform = `scaleX(${k})`; }

  /* ───────── інтерактивна панель аудіогіда (Лаб. 3, 4) ───────── */
  get guideOpen() { return !$('audioguide').classList.contains('off'); }

  guidePanel(open) {
    this.show('audioguide', open);
    this.pressed('btnGuide', open);
    if (open) {
      this.hideNow('info');
      this.coach(null);
      this.atmSheet(false);
    }
  }

  updateAudioGuide({ playing, elapsed, duration, text }) {
    $('agToggle').classList.toggle('playing', playing);
    $('agIcon').setAttribute('href', playing ? '#i-pause' : '#i-play');
    $('agTime').textContent = `${fmt(elapsed)} / ${fmt(duration)}`;
    $('agFill').style.transform = `scaleX(${Math.min(1, elapsed / duration)})`;
    $('agSub').textContent = text;
  }

  /* ───────── точки та картка ───────── */
  buildPOI(list, onPick) {
    const box = $('hotspots'), dots = $('cardDots');
    box.textContent = ''; dots.textContent = '';
    this.hotspots = list.map((p, i) => {
      const b = document.createElement('button');
      const label = document.createElement('b');
      b.className = 'hs';
      b.setAttribute('aria-label', p.n);
      label.textContent = p.n;
      b.append(String(i + 1), label);
      b.addEventListener('click', () => onPick(i));
      box.appendChild(b);
      dots.appendChild(document.createElement('i'));
      return b;
    });
  }

  placeHotspot(i, x, y, visible, selected) {
    const el = this.hotspots[i];
    el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
    el.classList.toggle('show', visible);
    el.classList.toggle('sel', selected);
    this.hotspotsOn = true;
  }

  hideHotspots() {
    if (!this.hotspotsOn) return;
    this.hotspotsOn = false;
    this.hotspots.forEach(el => el.classList.remove('show'));
  }

  showCard(p, i, total, touring) {
    $('cardNum').textContent = i + 1;
    $('cardTitle').textContent = p.n;
    $('cardText').textContent = p.t;
    [...$('cardDots').children].forEach((d, j) => d.classList.toggle('on', j === i));
    if (!touring) this.tourProgress(0);
    document.body.classList.add('card-open');
    this.coach(null); this.atmSheet(false); this.guidePanel(false);
    this.show('card', true);
  }

  hideCard() {
    document.body.classList.remove('card-open');
    this.show('card', false);
  }

  focusOffset() {
    if (matchMedia('(orientation: landscape) and (max-height: 560px)').matches) return [-0.45, 0.05];
    return [0, Math.min(0.34, $('card').offsetHeight / innerHeight)];
  }

  /* ───────── атмосфера, звук, режим ───────── */
  atmSheet(open) {
    this.show('atm', open);
    $('btnAtm').setAttribute('aria-expanded', String(open));
    if (open) { this.coach(null); this.guidePanel(false); }
  }

  get atmOpen() { return !$('atm').classList.contains('off'); }

  setAtmosphere(i) {
    const a = ATMOSPHERES[i];
    $('atmTxt').textContent = a.name;
    $('atmIcon').setAttribute('href', ATM_ICON[i]);
    $('tint').style.backgroundColor = a.tint;
    document.querySelectorAll('[data-atm]').forEach(b => b.setAttribute('aria-checked', String(+b.dataset.atm === i)));
    Snd.mood(a.night, a.snow);
  }

  sound(on) {
    this.pressed('btnSound', on);
    $('soundIcon').setAttribute('href', on ? '#i-sound' : '#i-mute');
    this.toast(on ? 'Атмосферний звук увімкнено' : 'Звук вимкнено', 1400);
  }

  setMode(mode) {
    this.mode = mode;
    const rot = mode === 'rotate';
    $('modeTxt').textContent = rot ? 'Поворот' : 'Рух';
    $('modeIcon').setAttribute('href', rot ? '#i-rotate' : '#i-move');
    $('btnMode').classList.toggle('on', rot);
    this.coach(rot ? 'rot' : 'ar', 4000);
    vibrate(8);
  }

  flash() {
    const f = $('flash');
    f.classList.remove('go');
    void f.offsetWidth;
    f.classList.add('go');
  }

  /* ───────── стартовий екран ───────── */
  loading(k) {
    const pct = Math.round(k * 100);
    $('load').firstElementChild.style.transform = `scaleX(${k})`;
    $('load').setAttribute('aria-valuenow', pct);
    $('loadTxt').textContent = k >= 1 ? 'Усе готово' : `Готуємо 3D-модель ратуші… ${pct}%`;
    if (k >= 1) $('load').classList.add('done');
    this.percent = pct;
    if (this.preparingText) this.preparing(this.preparingText);
  }

  preparing(text) {
    this.preparingText = text;
    clearTimeout(this.timers.slow);
    body.classList.toggle('preparing', !!text);
    if (!text) { $('scanTxt').textContent = 'Наведіть камеру на AR-плакат'; return; }
    $('scanTxt').textContent = this.percent < 100 ? `${text} ${this.percent || 0}%` : text;
    this.timers.slow = setTimeout(() => {
      $('scanTip').textContent = 'Перший запуск компілює Image Target у браузері (5–15 с) та кешує його.';
      $('scan').classList.add('tips');
    }, 5500);
  }

  startError(text) {
    $('startError').textContent = text || '';
    $('startError').hidden = !text;
  }
}
