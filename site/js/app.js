// Стан, маршрути та обробка подій.
import { loadState, send, cachedState, isDemo } from './api.js';
import { todayKyiv } from './dates.js';
import { html } from './html.js';
import { computeScore, valueLimits, isValidValue, describeResult, cleanNumber, allowsTenths } from './scoring.js';
import { parseShare, parseAngledle, angledleTotal, shareWarning } from './parse.js';
import { isLive, setSchedule } from './stats.js';
import { drawChart } from './chart.js';
import { enableReorder } from './reorder.js';
import { dayView, monthView, monthSeries, historyView, hallView, logView, dot } from './views.js';
import { playerColors, hueColor, hueOf } from './colors.js';

const $ = (sel) => document.querySelector(sel);
const view = $('#view');

const ctx = {
  state: null, today: todayKyiv(), me: localStorage.getItem('eg.me'),
  demo: isDemo, // лише в демо можна відкривати майбутні дні
  drafts: new Map(), busy: new Set(), hidden: new Set(), historyLimit: 40, logFilter: { actor: '', onlyEdits: false },
  // Власний порядок ігор у таблиці дня: нікуди не зберігається, після оновлення сторінки він стандартний.
  order: [],
  rank: (id) => { const i = ctx.order.indexOf(id); return i < 0 ? 1e6 : i; },
  name: (id) => ctx.state.players.find((p) => p.id === id)?.name || id,
  // Колір закріплений за гравцем, а не за місцем.
  color: (id) => playerColors(ctx.state.players).get(id) || '#9aa3b8',
};

function route() {
  const [page, arg] = location.hash.replace(/^#\/?/, '').split('/');
  if (page === 'month') return { tab: 'month', month: /^\d{4}-(0[1-9]|1[0-2])$/.test(arg) ? arg : ctx.today.slice(0, 7) };
  if (page === 'history' || page === 'hall' || page === 'log') return { tab: page };
  const date = /^\d{4}-\d{2}-\d{2}$/.test(arg) && !Number.isNaN(Date.parse(arg)) && (ctx.demo || arg <= ctx.today) ? arg : ctx.today;
  return { tab: 'day', date, past: date < ctx.today };
}

function render() {
  ctx.today = todayKyiv();
  const r = route();
  document.querySelectorAll('.tabs a').forEach((a) => a.classList.toggle('active', a.dataset.tab === (r.past ? 'history' : r.tab)));
  if (!ctx.state) return;
  setSchedule(ctx.state.rotation, ctx.state.lineup);
  if (ctx.me && !ctx.state.players.some((p) => p.id === ctx.me)) ctx.me = null;
  $('#me').innerHTML = String(ctx.me ? html`${dot(ctx, ctx.me)}${ctx.name(ctx.me)}` : html`Хто ви?`);

  const pages = { day: () => dayView(ctx, r.date), month: () => monthView(ctx, r.month), history: () => historyView(ctx), hall: () => hallView(ctx), log: () => logView(ctx) };
  view.innerHTML = String(pages[r.tab]());
  const chart = $('#chart');
  if (chart) {
    const { dates, series, daily } = monthSeries(ctx, r.month);
    const shown = (list) => list.filter((s) => !ctx.hidden.has(s.id));
    drawChart(chart, dates, shown(series), { label: 'Накопичена сума балів за місяць' });
    drawChart($('#chart-daily'), dates, shown(daily), { label: 'Бали за кожен день місяця', everyDot: true });
  }
}

let toastTimer;
function toast(message, isError) {
  const el = $('#toast');
  el.textContent = message;
  el.className = `show${isError ? ' error' : ''}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.className = ''), isError ? 6000 : 2500);
}

async function save(gameId, body, date, okText) {
  const player = ctx.me;
  ctx.busy.add(gameId);
  render();
  try {
    ctx.state = await send({ ...body, gameId, date, playerId: player, actorId: player });
    ctx.drafts.delete(`${date}|${player}|${gameId}`);
    toast(okText);
  } catch (e) {
    toast(e.message, true);
  } finally {
    ctx.busy.delete(gameId);
    render();
  }
}

// badInput: браузер повертає порожнє значення, якщо введено не число.
function formResult(form) {
  const { value, hints } = form.elements;
  const game = ctx.state.games.find((g) => g.id === form.dataset.game);
  return { value: cleanNumber(value.value, Boolean(game) && allowsTenths(game)), hints: hints?.value || 0, bad: value.validity.badInput || Boolean(hints?.validity.badInput) };
}

view.addEventListener('input', (e) => {
  const form = e.target.closest('form.card');
  if (!form) return;
  const game = ctx.state.games.find((g) => g.id === form.dataset.game);
  const { value, hints } = formResult(form);
  ctx.drafts.set(`${route().date}|${ctx.me}|${game.id}`, { value, hints });
  const n = Number(value);
  const ok = value !== '' && isValidValue(game, n);
  form.querySelector('.preview').textContent = ok ? `Балів буде: ${computeScore(game, { value: n, hints: Number(hints) })}` : '';
});

view.addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.target;
  const { value, hints, bad } = formResult(form);
  if (bad || value === '' || !Number.isFinite(Number(value))) return toast('Введіть результат числом', true);
  save(form.dataset.game, { action: 'saveResult', value: Number(value), hints: Number(hints), solved: true }, route().date, 'Збережено');
});

view.addEventListener('change', (e) => {
  if (e.target.matches('.date-jump') && e.target.value) location.hash = `#/day/${e.target.value}`;
  const key = e.target.dataset.filter;
  if (key) {
    ctx.logFilter[key] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    render();
  }
});

view.addEventListener('click', (e) => {
  const button = e.target.closest('[data-action]');
  if (!button) return;
  const action = button.dataset.action;
  const form = button.closest('form.card');
  if (action === 'toggle-player' || action === 'all-players') filterPlayers(button.dataset);
  if (action === 'who') openWho();
  if (action === 'paste') openPaste();
  if (action === 'more') { ctx.historyLimit += 40; render(); }
  if (action === 'fail') save(form.dataset.game, { action: 'saveResult', solved: false, hints: Number(formResult(form).hints) }, route().date, 'Записано: не пройдено');
  if (action === 'delete' && confirm('Видалити цей результат? Запис про це залишиться в журналі.')) {
    save(form.dataset.game, { action: 'deleteResult' }, route().date, 'Видалено');
  }
});

// Без гравця (кнопка «Показати всіх») фільтр скидається.
function filterPlayers({ chart, player }) {
  if (!player) ctx.hidden.clear();
  else if (!ctx.hidden.delete(player)) ctx.hidden.add(player);
  render();
  // Після перемальовування повертаємо фокус, щоб клавіатурою можна було перемикати далі.
  const again = player ? `[data-player="${player}"]` : '[data-player]';
  view.querySelector(`.chip[data-chart="${chart}"]${again}`)?.focus({ preventScroll: true });
}

// Порядок рядків таблиці дня: лише візуальний і лише до оновлення сторінки.
// ids — це показані зараз ігри в новому порядку; решта (приховані) лишаються після них.
localStorage.removeItem('eg.order'); // порядок, збережений попередньою версією
enableReorder(view, {
  onBusy: (busy) => { ctx.dragging = busy; },
  onCommit(ids, movedId) {
    ctx.order = [...ids, ...ctx.order.filter((x) => !ids.includes(x))];
    render();
    view.querySelector(`.matrix tr[data-game="${movedId}"] th`)?.focus({ preventScroll: true });
  },
});

/* ---------- Вибір гравця ---------- */

const whoDialog = $('#who-dialog');
function openWho() {
  if (!ctx.state) return;
  $('#who-list').innerHTML = String(html`${ctx.state.players.filter((p) => p.active).map((p) => html`
    <button type="button" class="btn ${p.id === ctx.me ? 'primary' : ''}" data-player="${p.id}">${dot(ctx, p.id)}${p.name}</button>`)}`);
  $('#who-error').textContent = '';
  renderColors();
  if (!whoDialog.open) whoDialog.showModal();
}

// Повзунок відтінку для свого кольору.
const hue = $('#hue');
const showColor = (color) => $('#my-color').style.setProperty('--c', color);
function renderColors() {
  const box = $('#my-color');
  box.hidden = !ctx.state.players.some((p) => p.id === ctx.me);
  if (box.hidden) return;
  const color = ctx.color(ctx.me);
  hue.value = hueOf(color);
  showColor(color);
}
function choose(id) {
  ctx.me = id;
  localStorage.setItem('eg.me', id);
  whoDialog.close();
  render();
}
$('#me').addEventListener('click', openWho);
$('#who-list').addEventListener('click', (e) => {
  const button = e.target.closest('[data-player]');
  if (button) choose(button.dataset.player);
});
// Поки тягнуть повзунок, міняється лише зразок; зберігаємо, коли відпустили.
hue.addEventListener('input', () => showColor(hueColor(Number(hue.value))));
hue.addEventListener('change', async () => {
  hue.disabled = true;
  $('#who-error').textContent = '';
  try {
    ctx.state = await send({ action: 'setColor', playerId: ctx.me, color: hueColor(Number(hue.value)), actorId: ctx.me });
    render();
    openWho();
  } catch (err) {
    renderColors(); // не збереглося: повертаємо попередній колір
    $('#who-error').textContent = err.message;
  } finally {
    hue.disabled = false;
  }
});
$('#add-player').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target, submit = form.querySelector('button');
  const name = form.elements.name.value.replace(/\s+/g, ' ').trim();
  if (!name) return;
  submit.disabled = true;
  try {
    ctx.state = await send({ action: 'addPlayer', name, actorId: ctx.me });
    form.reset();
    choose(ctx.state.players.find((p) => p.name === name).id);
    toast(`Гравця ${name} додано`);
  } catch (err) {
    $('#who-error').textContent = err.message;
  } finally {
    submit.disabled = false;
  }
});

/* ---------- Share-текст ---------- */

const pasteDialog = $('#paste-dialog');
let parsed = null;
function openPaste() {
  parsed = null;
  pasteDialog.querySelector('textarea').value = '';
  pasteGuess.querySelector('input').value = '';
  updatePaste();
  pasteDialog.showModal();
}
const pasteGuess = $('#paste-guess');

function updatePaste() {
  const text = pasteDialog.querySelector('textarea').value;
  const angle = parseAngledle(text);
  // Поле для Guess потрібне, лише коли його не можна визначити з тексту.
  pasteGuess.hidden = !angle || angle.guess !== null;
  let found = parseShare(text), waiting = false;
  if (angle) {
    const typed = pasteGuess.querySelector('input').value;
    const guess = angle.guess ?? (typed === '' ? null : Number(typed));
    waiting = guess === null;
    found = !waiting && guess >= 0 && guess <= 100
      ? { gameId: 'angledle', value: angledleTotal(guess, angle.draw, angle.higherLower), hints: 0, solved: true }
      : null;
  }
  const game = found && ctx.state.games.find((g) => g.id === found.gameId);
  const offDay = Boolean(game) && !isLive(game, route().date); // гра є, але не цього дня
  parsed = game && !offDay && (!found.solved || isValidValue(game, found.value)) ? found : null;

  let info = '';
  if (parsed) info = `${game.name}: ${describeResult(game, parsed)}. Балів: ${computeScore(game, parsed)}`;
  else if (offDay) info = `${game.name} не входить у змагання за цей день.`;
  else if (waiting) info = `Draw It: ${angle.draw}, Higher or Lower: ${angle.higherLower}. Впишіть бали Guess, і порахую середнє.`;
  else if (angle) info = 'Бали Guess мають бути від 0 до 100.';
  else if (text.trim()) info = shareWarning(text) || 'Не вдалося розпізнати. Введіть результат у картці гри вручну.';
  $('#paste-info').textContent = info;
  $('#paste-save').disabled = !parsed;
}
pasteDialog.addEventListener('input', updatePaste);
$('#paste-save').addEventListener('click', () => {
  const { gameId, ...result } = parsed;
  pasteDialog.close();
  save(gameId, { action: 'saveResult', ...result }, route().date, 'Збережено');
});

document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));

/* ---------- Запуск і оновлення ---------- */

// Не перемальовуємо сторінку, поки людина щось вводить.
const typing = () => document.activeElement?.matches('#view input, #view select') || ctx.busy.size > 0 || ctx.dragging;

async function refresh(quiet) {
  try {
    const next = await loadState();
    const first = !ctx.state;
    // Якщо під час завантаження щось зберігали, ця відповідь могла застаріти.
    if (ctx.busy.size > 0) return;
    ctx.state = next;
    if (first || !typing()) render();
    if (first && !ctx.me) openWho();
  } catch (e) {
    if (!quiet) toast(e.message, true);
    if (!ctx.state) view.innerHTML = String(html`<p class="empty">${e.message}</p><button class="btn" onclick="location.reload()">Спробувати ще раз</button>`);
  }
}

window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });
let resizeTimer, width = window.innerWidth;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (window.innerWidth !== width && !typing()) render();
    width = window.innerWidth;
  }, 200);
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(true); });
setInterval(() => { if (!document.hidden && !isDemo) refresh(true); }, 60000);

$('#demo-banner').hidden = !isDemo;
ctx.state = cachedState();
if (ctx.state) { render(); if (!ctx.me) openWho(); }
refresh(false);
