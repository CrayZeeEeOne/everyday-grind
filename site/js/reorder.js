// Перетягування рядків таблиці дня: мишкою одразу, на телефоні після короткого утримання.
// Рядки зсуваються через transform, тому все плавно й без перерахунку розмітки.
// Після відпускання викликається onCommit(ids), і сторінка перемальовується вже з новим порядком.
const HOLD_MS = 350;   // скільки тримати палець, щоб схопити рядок
const SLOP = 6;        // менший зсув не вважається рухом
const SETTLE_MS = 220; // має збігатися з transition у styles.css
const CELL = '.matrix tbody th';

export function enableReorder(root, { onCommit, onBusy }) {
  let s = null; // стан поточного жесту

  const rowsOf = (tbody) => [...tbody.children];
  const clearStyles = () => {
    for (const r of rowsOf(s.tbody)) r.style.transform = '';
    for (const r of rowsOf(s.tbody)) r.classList.remove('dragging', 'settling', 'shifted');
    s.tbody.classList.remove('reordering');
    document.body.classList.remove('is-reordering');
  };

  function stop() {
    clearTimeout(s.timer);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onCancel);
    window.removeEventListener('keydown', onKey);
  }

  function begin() {
    s.active = true;
    s.rows = rowsOf(s.tbody);
    s.from = s.rows.indexOf(s.row);
    s.rects = s.rows.map((r) => r.getBoundingClientRect());
    s.to = s.from;
    s.height = s.rects[s.from].height;
    s.tbody.classList.add('reordering');
    s.rows.forEach((r) => r.classList.toggle('shifted', r !== s.row));
    s.row.classList.add('dragging');
    document.body.classList.add('is-reordering');
    try { s.cell.setPointerCapture(s.pointerId); } catch { /* не критично */ }
    if (s.touch) navigator.vibrate?.(12);
    onBusy(true);
  }

  function follow(y) {
    const { rows, rects, from, height } = s;
    const min = rects[0].top - rects[from].top;
    const max = rects.at(-1).bottom - rects[from].bottom;
    const dy = Math.max(min, Math.min(max, y - s.startY));
    s.row.style.transform = `translateY(${dy}px)`;
    const center = rects[from].top + height / 2 + dy;
    s.to = rects.reduce((n, r, j) => n + (j !== from && r.top + r.height / 2 < center ? 1 : 0), 0);
    rows.forEach((r, j) => {
      if (j === from) return;
      const shift = j > from && j <= s.to ? -height : j < from && j >= s.to ? height : 0;
      r.style.transform = shift ? `translateY(${shift}px)` : '';
    });
  }

  // Рядок доїжджає до свого місця, і лише потім міняємо порядок.
  function finish(commit) {
    stop();
    const { rects, from, to } = s, moved = commit && to !== from;
    let offset = 0;
    if (moved) {
      const [a, b] = to > from ? [from + 1, to] : [to, from - 1];
      offset = rects.slice(a, b + 1).reduce((sum, r) => sum + r.height, 0) * (to > from ? 1 : -1);
    }
    s.row.classList.add('settling');
    s.row.style.transform = offset ? `translateY(${offset}px)` : '';
    if (!moved) s.rows.forEach((r) => { r.style.transform = ''; });
    s.finishing = true; // нові жести ігноруються, доки рядок не доїде
    const ids = s.rows.map((r) => r.dataset.game), id = s.row.dataset.game;
    setTimeout(() => {
      clearStyles();
      s = null;
      onBusy(false);
      if (moved) {
        ids.splice(to, 0, ids.splice(from, 1)[0]);
        onCommit(ids, id);
      }
    }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : SETTLE_MS);
  }

  function onMove(e) {
    if (e.pointerId !== s.pointerId || s.finishing) return;
    if (!s.active) {
      if (Math.hypot(e.clientX - s.startX, e.clientY - s.startY) < SLOP) return;
      if (s.touch) return abort(); // палець поїхав до того, як схопили рядок: це прокручування
      begin();
    }
    e.preventDefault();
    follow(e.clientY);
  }
  const onUp = (e) => { if (e.pointerId === s.pointerId && !s.finishing) (s.active ? finish(true) : abort()); };
  const onCancel = (e) => { if (e.pointerId === s.pointerId && !s.finishing) (s.active ? finish(false) : abort()); };
  const onKey = (e) => { if (e.key === 'Escape' && s.active && !s.finishing) finish(false); };
  function abort() { stop(); s = null; }

  root.addEventListener('pointerdown', (e) => {
    const cell = e.target.closest(CELL);
    if (!cell || s || (e.pointerType === 'mouse' && e.button !== 0)) return;
    s = {
      cell, row: cell.parentElement, tbody: cell.parentElement.parentElement, pointerId: e.pointerId,
      startX: e.clientX, startY: e.clientY, touch: e.pointerType !== 'mouse', active: false,
    };
    if (s.touch) s.timer = setTimeout(() => { if (s && !s.active) begin(); }, HOLD_MS);
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('keydown', onKey);
  });

  // Після довгого натискання телефон не повинен прокручувати сторінку чи показувати меню.
  root.addEventListener('touchmove', (e) => { if (s?.active) e.preventDefault(); }, { passive: false });
  root.addEventListener('contextmenu', (e) => { if (e.target.closest(CELL)) e.preventDefault(); });

  // Те саме з клавіатури: стрілки вгору/вниз на назві гри.
  root.addEventListener('keydown', (e) => {
    const cell = e.target.closest?.(CELL);
    if (!cell || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault();
    const row = cell.parentElement, ids = rowsOf(row.parentElement).map((r) => r.dataset.game);
    const i = ids.indexOf(row.dataset.game), j = i + (e.key === 'ArrowUp' ? -1 : 1);
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    onCommit(ids, row.dataset.game);
  });
}
