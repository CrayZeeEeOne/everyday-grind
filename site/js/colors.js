// Кольори гравців: обраний самим гравцем або типовий за порядком у списку.
const DEFAULTS = [
  '#3987e5', '#d95926', '#199e70', '#c98500', '#d55181', '#0ca30c',
  '#9085e9', '#e66767', '#2bb3c0', '#a8b32f', '#b877d9', '#9aa3b8',
];

// Насиченість і світлість сталі, тому будь-який відтінок добре видно на темному тлі.
export function hueColor(hue) {
  const channel = (n) => {
    const k = (n + hue / 30) % 12;
    const value = 0.6 - 0.26 * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(value * 255).toString(16).padStart(2, '0');
  };
  return `#${channel(0)}${channel(8)}${channel(4)}`;
}

// Відтінок (0–359) для початкового положення повзунка.
export function hueOf(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  if (!d) return 0;
  const sector = max === r ? (g - b) / d : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return Math.round(sector * 60 + 360) % 360;
}

// Колір i-го гравця без власного вибору. Після готового набору відтінки
// розходяться «золотим кутом», тож гравців може бути скільки завгодно.
const defaultColor = (i) => DEFAULTS[i] || hueColor(Math.round(i * 137.508) % 360);

// Повертає Map: id гравця → колір.
export function playerColors(players) {
  // Перевірка формату обов’язкова: значення з таблиці потрапляє в атрибут style.
  return new Map(players.map((p, i) => [p.id, /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : defaultColor(i)]));
}
