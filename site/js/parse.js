// Розбір share-тексту. Формати взяті зі справжніх прикладів (вони є в tests/tests.html).
// Angledle обробляється окремо (parseAngledle): у його тексті немає балів Guess.
export function parseShare(text) {
  const t = String(text).trim();
  let m;

  // Wordle українською 1822 3/6 (це окрема гра, тому перевіряємо її раніше за звичайний Wordle)
  if ((m = t.match(/^wordle\s+українською[^\n]*?\s([1-6X])\/6/im))) return attempts('wordleua', m[1]);

  // Wordle 1 986 5/6
  if ((m = t.match(/^wordle\b(?!\s+українською)[^\n]*?\s([1-6X])\/6/im))) return attempts('wordle', m[1]);

  // Krillion #134 🦐, очки окремим рядком
  if ((m = t.match(/^krillion\s+#\d+[^\n]*\n\s*(\d+)[ \t]*$/im))) return points('krillion', m[1]);

  // Plain Game #034 — ✈️ 4,802 m
  if ((m = t.match(/^plain(?:\s+game)?\s+#\d+\D*?(\d[\d.,\s]*?)\s*m\b/im))) return points('plain', m[1]);

  // Chainle #99 · 2,660 🔗
  if ((m = t.match(/^chainle\s+#\d+\D*?(\d[\d.,  ]*)/im))) return points('chainle', m[1]);

  // Size It Up, номер ("#109" окремим рядком або "Size It Up #138" в одному) і "Score: 372/500".
  // Варіанти "Size It Up: Pop Culture" та інші не рахуються.
  if (/^size it up(?:[ \t]+#\d+)?[ \t]*$/im.test(t) && (m = t.match(/^score:\s*(\d+)\s*\/\s*500\b/im))) return points('sizeitup', m[1]);

  // Daily360: "www.daily360.app - Daily #26", далі "60/360 points · 1/8 correct"
  if (/daily\s*#\d+/i.test(t) && (m = t.match(/^\s*(\d+)\s*\/\s*360\s*points\b/im))) return points('daily360', m[1]);

  // Daily Holes — Round #362, далі "Stonehill Links · -1 (36)": рахуємо відхилення від пари (-1, +3 або E), а не удари,
  // бо пара щодня інша (36–38).
  if (/^daily holes\b/im.test(t) && (m = t.match(/·\s*([+\-−]\d+|E)\s*\(\d+\)/m))) {
    return { gameId: 'dailyholes', value: m[1] === 'E' ? 0 : Number(m[1].replace('−', '-')), hints: 0, solved: true };
  }

  // MapTap: "www.maptap.gg December 28", раунди емодзі, далі "Final score: 823"
  if (/maptap/i.test(t) && (m = t.match(/^\s*final score:\s*(\d+)/im))) return points('maptap', m[1]);

  // Noillirk (сайт crowdict.com): "I got 1,875 points. Think we'll match on 5 of 10 answers?", макс. 2500.
  // Текст-виклик "Beat my 9,350m on Noillirk" містить метри, які не збігаються з балами, тому він не рахується (shareWarning).
  if ((/crowdict|noillirk/i.test(t) || /match on \d+ of \d+ answers/i.test(t)) && (m = t.match(/^\s*i got\s+(\d[\d.,\s]*?)\s*points\b/im))) return points('noillirk', m[1]);

  // Tipping Point ⚖️ 456 / 1,000, далі рядки "🎯 Balanced", "📉 6% off"
  if ((m = t.match(/^tipping point\b[^\n]*?(\d[\d,.]*)\s*\/\s*1[,.]?000\b/im))) return points('tippingpoint', m[1]);

  // Eyeshot No. 118 · 414/500
  if ((m = t.match(/^eyeshot\b[^\n]*?·\s*(\d+)\s*\/\s*500\b/im))) return points('eyeshot', m[1]);

  // Eraly #74 · I travelled to 1657 AD, далі "▰▰▰▰▰▱▱▱▱▱ 330/700"
  if (/^eraly\s+#\d+/im.test(t) && (m = t.match(/(\d+)\s*\/\s*700\b/))) return points('eraly', m[1]);

  // Cliffle #53 · Easy · 30 m · 🔥 1, далі "8 · 10 · 4 · 1 · 3 · 2 · 2" (сума цих чисел і є "30 m").
  // Метри за сім списків: від -21 (промах коштує 1–3 м) до 70, більше = краще. Бувають від’ємні: "-7 m".
  // Легкий режим (Easy) рахуємо як одну "підказку": hintPenalty 0.5 ріже бал удвічі.
  const cliffle = t.match(/^cliffle\s+#\d+[^\n]*/im)?.[0];
  if (cliffle && (m = cliffle.match(/·\s*([+\-−]?\d+)\s*m\b/))) {
    return { gameId: 'cliffle', value: Number(m[1].replace('−', '-')), hints: /\beasy\b/i.test(cliffle) ? 1 : 0, solved: true };
  }

  // Cliffhanger #5 · 1 m · 💡4, далі рядок емодзі. Окрема гра на тому ж сайті, що й Cliffle: висота, на якій вгадали (0–10 м). У грі підказки безкоштовні, але в нас кожна знімає 5 балів (hintPenalty).
  if ((m = t.match(/^cliffhanger\s+#\d+[^\n]*?·\s*(\d+)\s*m\b(?:[^\n]*?💡\s*(\d+))?/im))) return { gameId: 'cliffhanger', value: Number(m[1]), hints: Number(m[2] || 0), solved: true };

  // I played contexto.me 11/26/2026 and got it in 38 guesses. (з підказками: "... and 2 hints")
  if (/contexto/i.test(t)) {
    const hints = Number(t.match(/(\d+)\s+hints?/i)?.[1] || 0);
    if (/gave up/i.test(t)) return { gameId: 'contexto', value: 0, hints, solved: false };
    if ((m = t.match(/got it in\s+(\d+)\s+guess/i))) return { gameId: 'contexto', value: Number(m[1]), hints, solved: true };
  }

  // Perceptile Daily · 2026-12-07, далі окремим рядком "83/100 · B"
  if ((m = t.match(/^perceptile\s+daily\b[^\n]*\n\s*(\d+(?:\.\d)?)\s*\/\s*100\b/im))) return { gameId: 'perceptile', value: Number(m[1]), hints: 0, solved: true };

  // Globle: сітка квадратів закінчується "= 20"
  if (/globle/i.test(t) && (m = t.match(/=\s*(\d+)[ \t]*$/m))) return points('globle', m[1]);

  return null;
}

// Тексти, схожі на share, але без придатного результату: замість "не вдалося розпізнати" показуємо причину.
export function shareWarning(text) {
  const t = String(text);
  if (/\bbeat my\b[^\n]*\bon noillirk\b/i.test(t) || /noillirk\.com\/c\//i.test(t)) {
    return 'Це посилання-виклик Noillirk, а не результат: метри в ньому не збігаються з балами гри. Впишіть бали (до 2500) у картці гри вручну.';
  }
  if (/^noillirk\b[^\n]*·[^\n]*\d\s*m\b/im.test(t)) {
    return 'Це текст зі старої версії Noillirk (playdaily.org), бали там інші. Впишіть бали з crowdict.com (до 2500) у картці гри вручну.';
  }
  return '';
}

// Прибирає роздільники тисяч: "4,802" → 4802.
function points(gameId, raw) {
  return { gameId, value: Number(raw.replace(/\D/g, '')), hints: 0, solved: true };
}

function attempts(gameId, raw) {
  const failed = raw.toUpperCase() === 'X';
  return { gameId, value: failed ? 0 : Number(raw), hints: 0, solved: !failed };
}

// Angledle: Draw It та Higher or Lower є в тексті, а для Guess — лише номер спроби.
// Точні бали Guess залежать від похибки в градусах, тому їх треба спитати в гравця.
// Виняток — вгадано з першої спроби: тоді за формулою гри це завжди 100.
export function parseAngledle(text) {
  const t = String(text);
  if (!/^\s*angledle\b/im.test(t)) return null;
  const draw = t.match(/^\s*draw it\s+(\d+)\/100/im);
  const higherLower = t.match(/^\s*higher or lower\s+(\d+)\/100/im);
  if (!draw || !higherLower) return null;
  const firstTry = /^\s*guess\s+1\/6/im.test(t);
  return { draw: Number(draw[1]), higherLower: Number(higherLower[1]), guess: firstTry ? 100 : null };
}

// Так само, як на angledle.com: середнє трьох режимів з одним знаком після коми.
export function angledleTotal(guess, draw, higherLower) {
  return Math.round(((guess + draw + higherLower) / 3 + Number.EPSILON) * 10) / 10;
}
