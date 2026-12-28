// Підрахунок балів. Та сама логіка є у формулі таблиці (apps-script/Code.gs → scoreFormula).
// Таблиця лишається головним джерелом: тут бали потрібні для демо-режиму та підказки під час вводу.

const SIX = '100|90|75|55|35|15';

// Ті самі значення за замовчуванням, що Code.gs записує у вкладку Config.
export const DEFAULT_GAMES = [
  { id: 'wordle', name: 'Wordle', url: 'https://www.nytimes.com/games/wordle/index.html', type: 'table', max: 6, best: 1, hintPenalty: 0, table: SIX, unit: 'спроб', active: true, until: '2026-12-27' },
  { id: 'wordleua', name: 'Wordle українською', url: 'https://goroh.pp.ua/games/wordle', type: 'table', max: 6, best: 1, hintPenalty: 0, table: SIX, unit: 'спроб', active: true, from: '2026-12-28' },
  { id: 'globle', name: 'Globle', url: 'https://globle-game.com/', type: 'log', max: 100, best: 1, hintPenalty: 0, table: '', unit: 'спроб', active: true, until: '2026-12-07' },
  { id: 'perceptile', name: 'Perceptile', url: 'https://perceptile.net/', type: 'linear', max: 100, best: 0, hintPenalty: 0, table: '', unit: '/100', active: true, from: '2026-12-08' },
  { id: 'angledle', name: 'Angledle', url: 'https://angledle.com/', type: 'linear', max: 100, best: 0, hintPenalty: 0, table: '', unit: '/100', active: true },
  { id: 'krillion', name: 'Krillion', url: 'https://krillion.io/', type: 'linear', max: 700, best: 0, hintPenalty: 0, table: '', unit: 'очок', active: true, until: '2026-12-27' },
  { id: 'noillirk', name: 'Noillirk', url: 'https://crowdict.com/', type: 'linear', max: 2500, best: 0, hintPenalty: 0, table: '', unit: 'очок', active: true, from: '2026-12-28' },
  { id: 'plain', name: 'Plain', url: 'https://playplain.app/', type: 'linear', max: 10000, best: 0, hintPenalty: 0, table: '', unit: 'м', active: true },
  { id: 'chainle', name: 'Chainle', url: 'https://chainle.io/', type: 'linear', max: 5000, best: 0, hintPenalty: 0, table: '', unit: 'очок', active: true, until: '2026-12-27' },
  { id: 'daily360', name: 'Daily360', url: 'https://www.daily360.app/', type: 'linear', max: 360, best: 0, hintPenalty: 0, table: '', unit: 'очок', active: true, from: '2026-12-28' },
  { id: 'contexto', name: 'Contexto', url: 'https://contexto.me/', type: 'minus', max: 101, best: 1, hintPenalty: 0.5, table: '', unit: 'спроб', active: true },
  { id: 'sizeitup', name: 'Size It Up', url: 'https://magnitudle.com/size-it-up', type: 'linear', max: 500, best: 0, hintPenalty: 0, table: '', unit: 'очок', active: true },
  // У пулі, але не в змаганні: вмикається у Config (active = TRUE).
  { id: 'dailyholes', name: 'Daily Holes', url: 'https://dailyholes.com/', type: 'minus', max: 101, best: 1, hintPenalty: 0, table: '', unit: 'ударів', active: false },
  { id: 'maptap', name: 'MapTap', url: 'https://www.maptap.gg/', type: 'linear', max: 1000, best: 0, hintPenalty: 0, table: '', unit: 'очок', active: false },
  { id: 'eyeshot', name: 'Eyeshot', url: 'https://eyeshot.app/', type: 'linear', max: 500, best: 0, hintPenalty: 0, table: '', unit: 'очок', active: false },
  { id: 'eraly', name: 'Eraly', url: 'https://eraly.io/', type: 'linear', max: 700, best: 0, hintPenalty: 0, table: '', unit: 'очок', active: false },
  { id: 'cliffle', name: 'Cliffle', url: 'https://cliffle.net/', type: 'linear', max: 70, best: -21, hintPenalty: 0.5, table: '', unit: 'м', active: false },
  { id: 'cliffhanger', name: 'Cliffhanger', url: 'https://cliffle.net/cliffhanger', type: 'linear', max: 10, best: 0, hintPenalty: 5, table: '', unit: 'м', active: false },
];

export const round1 = (n) => Math.round((n + Number.EPSILON) * 10) / 10;

export function computeScore(game, { value, hints = 0, solved = true }) {
  if (!solved) return 0;
  let base = 0;
  if (game.type === 'table') {
    base = Number(String(game.table).split('|')[value - 1] ?? 0);
  } else if (game.type === 'minus') {
    base = game.max - value;
  } else if (game.type === 'log') {
    base = 100 * (Math.log(game.max) - Math.log(Math.max(value, game.best))) / (Math.log(game.max) - Math.log(game.best));
  } else {
    // best тут — найменше можливе значення (0 для більшості ігор, -21 для Cliffle): воно дає 0 балів.
    const low = game.best || 0;
    base = 100 * (value - low) / (game.max - low);
  }
  // hintPenalty від 1: стільки балів знімає кожна підказка. Менше за 1: на це число бал множиться за кожну підказку.
  const penalty = game.hintPenalty || 0;
  const final = penalty > 0 && penalty < 1 ? base * penalty ** hints : base - hints * penalty;
  return round1(Math.max(0, Math.min(100, final)));
}

// Які значення дозволено вводити для гри.
export function valueLimits(game) {
  if (game.type === 'table') return { min: 1, max: String(game.table).split('|').length };
  if (game.type === 'linear') return { min: game.best || 0, max: game.max };
  return { min: 1, max: 100000 };
}

// Одиниця "/100" означає загальний бал, який гра показує з десятими (78.7).
export const allowsTenths = (game) => game.unit === '/100';

// Те, що людина вписала в поле, у число для Number(). Для цілих результатів кома, крапка чи пропуск
// перед рівно трьома цифрами означають тисячі ("1,875" = 1875), а для десяткових (78,7) кома є крапкою.
export function cleanNumber(raw, tenths = false) {
  const s = String(raw).trim().replace(/[\u00a0\u202f]/g, ' ');
  if (!tenths && /^\d{1,3}([,. ]\d{3})+$/.test(s)) return s.replace(/[,. ]/g, '');
  return s.replace(/ /g, '').replace(',', '.');
}

export function isValidValue(game, n) {
  const { min, max } = valueLimits(game);
  const scaled = allowsTenths(game) ? n * 10 : n;
  return Math.abs(scaled - Math.round(scaled)) < 1e-9 && n >= min && n <= max;
}

export function describeResult(game, r) {
  if (!r.solved) return 'не пройдено';
  let text = game.type === 'table' ? `${r.value}/${game.max}`
    : allowsTenths(game) ? `${r.value}/100`
    : game.unit === 'м' ? `${r.value} м` : `${game.unit}: ${r.value}`;
  if (MODES[game.id]) text += `, ${modeName(game, r.hints)}`;
  else if (game.hintPenalty && r.hints) text += `, підказок: ${r.hints}`;
  return text;
}

// Ігри, де результат вибирають зі списків, а не вводять цифрами: висота з 10 м і до 4 підказок.
export const PICKERS = { cliffhanger: { hints: 4 } };

// Ігри, де замість числа підказок обирають режим. Перший пункт стандартний.
// Режим пишеться в те саме поле hints, а hintPenalty гри задає, у скільки разів він ріже бал.
export const MODES = { cliffle: [['0', 'Hard'], ['1', 'Easy']] };
export const modeName = (game, hints) => (MODES[game.id].find(([v]) => v === String(hints || 0)) || MODES[game.id][0])[1];
