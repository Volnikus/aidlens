import { canvasTexture } from './builder.js';

const SANS = '"Helvetica Neue", Arial, sans-serif';

export function signTex(text, { bg = '#1b1d22', fg = '#f4efe6', w = 1024, h = 128, size = 64, spacing = 14 } = {}) {
  return canvasTexture(w, h, (g) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.fillStyle = fg;
    g.font = `600 ${size}px ${SANS}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if ('letterSpacing' in g) g.letterSpacing = `${spacing}px`;
    g.fillText(text, w / 2, h / 2 + 2);
  });
}

export function welcomeTex() {
  return canvasTexture(1024, 320, (g) => {
    g.fillStyle = '#20324a';
    g.fillRect(0, 0, 1024, 320);
    g.fillStyle = '#f2c46d';
    g.fillRect(0, 290, 1024, 30);
    g.fillStyle = '#f7f2ea';
    g.textAlign = 'center';
    g.font = `700 150px ${SANS}`;
    if ('letterSpacing' in g) g.letterSpacing = '18px';
    g.fillText('WELCOME', 512, 175);
    g.font = `400 40px ${SANS}`;
    if ('letterSpacing' in g) g.letterSpacing = '10px';
    g.fillText('LEARN  ·  MAKE  ·  BELONG', 512, 250);
  });
}

export function boardTex() {
  return canvasTexture(1024, 288, (g) => {
    g.fillStyle = '#f7f7f4';
    g.fillRect(0, 0, 1024, 288);
    g.font = `italic 600 42px ${SANS}`;
    g.fillStyle = '#1f4fa3';
    g.fillText('Today: Photosynthesis', 40, 66);
    g.font = `italic 400 34px ${SANS}`;
    g.fillStyle = '#2a2a2a';
    g.fillText('6CO\u2082 + 6H\u2082O + light  \u2192  C\u2086H\u2081\u2082O\u2086 + 6O\u2082', 40, 130);
    g.fillStyle = '#b23a3a';
    g.fillText('Homework: p. 112, Q1\u20135', 40, 200);
    g.strokeStyle = '#d99a1e';
    g.lineWidth = 5;
    g.beginPath();
    g.arc(870, 110, 50, 0, Math.PI * 2);
    g.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.beginPath();
      g.moveTo(870 + Math.cos(a) * 64, 110 + Math.sin(a) * 64);
      g.lineTo(870 + Math.cos(a) * 88, 110 + Math.sin(a) * 88);
      g.stroke();
    }
    g.strokeStyle = '#2f8a46';
    g.beginPath();
    g.moveTo(870, 270);
    g.quadraticCurveTo(840, 220, 870, 190);
    g.stroke();
  });
}

export function slideTex() {
  return canvasTexture(1024, 576, (g) => {
    g.fillStyle = '#0f1a2e';
    g.fillRect(0, 0, 1024, 576);
    g.fillStyle = '#7fb4ff';
    g.font = `700 54px ${SANS}`;
    g.fillText('Intro to coding', 60, 100);
    g.font = '30px Menlo, Consolas, monospace';
    const lines = [
      ['#c792ea', 'function ', '#82aaff', 'greet', '#d6deeb', '(name) {'],
      ['#d6deeb', '  return ', '#ecc48d', '`Hello, ${name}!`', '#d6deeb', ';'],
      ['#d6deeb', '}'],
      [],
      ['#c792ea', 'for ', '#d6deeb', '(let i = 0; i < 3; i++) {'],
      ['#d6deeb', '  console.', '#82aaff', 'log', '#d6deeb', '(greet(', '#ecc48d', "'class'", '#d6deeb', '));'],
      ['#d6deeb', '}'],
    ];
    lines.forEach((parts, row) => {
      let x = 60;
      for (let i = 0; i < parts.length; i += 2) {
        g.fillStyle = parts[i];
        g.fillText(parts[i + 1], x, 180 + row * 50);
        x += g.measureText(parts[i + 1]).width;
      }
    });
  });
}

const ELEMENTS = 'H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe'.split(' ');

export function periodicTex() {
  return canvasTexture(1024, 600, (g) => {
    g.fillStyle = '#f3f1ec';
    g.fillRect(0, 0, 1024, 600);
    g.fillStyle = '#23262b';
    g.font = `700 40px ${SANS}`;
    g.fillText('Periodic table of the elements', 40, 60);
    const cell = 52, x0 = 40, y0 = 90;
    // column of each element in the first five periods
    const cols = [[0, 17], [0, 1, 12, 13, 14, 15, 16, 17], [0, 1, 12, 13, 14, 15, 16, 17], [...Array(18).keys()], [...Array(18).keys()]];
    const tint = ['#f29e8e', '#f6c77b', '#9fd3a8', '#8ec5e8', '#c7b3e6'];
    let n = 0;
    cols.forEach((row, r) => row.forEach((c) => {
      const sym = ELEMENTS[n++];
      const x = x0 + c * cell, y = y0 + r * cell;
      g.fillStyle = c < 2 ? tint[0] : c > 11 ? tint[3] : tint[1];
      if (c === 17) g.fillStyle = tint[4];
      g.fillRect(x + 2, y + 2, cell - 4, cell - 4);
      g.fillStyle = '#23262b';
      g.font = `600 20px ${SANS}`;
      g.fillText(sym, x + 10, y + 34);
    }));
    g.fillStyle = tint[2];
    for (let c = 2; c < 17; c++) g.fillRect(x0 + c * cell + 2, y0 + 6.2 * cell, cell - 4, cell - 4);
  });
}

export function courtTex() {
  return canvasTexture(1024, 640, (g) => {
    g.clearRect(0, 0, 1024, 640);
    g.fillStyle = 'rgba(40,90,150,0.85)';
    g.fillRect(0, 230, 170, 180);
    g.fillRect(854, 230, 170, 180);
    g.strokeStyle = '#f6f2ea';
    g.lineWidth = 6;
    g.strokeRect(6, 6, 1012, 628);
    g.beginPath(); g.moveTo(512, 6); g.lineTo(512, 634); g.stroke();
    g.beginPath(); g.arc(512, 320, 80, 0, Math.PI * 2); g.stroke();
    g.fillStyle = 'rgba(40,90,150,0.85)';
    g.beginPath(); g.arc(512, 320, 77, 0, Math.PI * 2); g.fill();
    g.strokeRect(0, 230, 170, 180);
    g.strokeRect(854, 230, 170, 180);
    g.beginPath(); g.arc(170, 320, 60, -Math.PI / 2, Math.PI / 2); g.stroke();
    g.beginPath(); g.arc(854, 320, 60, Math.PI / 2, Math.PI * 1.5); g.stroke();
    g.beginPath(); g.arc(50, 320, 290, -1.25, 1.25); g.stroke();
    g.beginPath(); g.arc(974, 320, 290, Math.PI - 1.25, Math.PI + 1.25); g.stroke();
  });
}

export function scoreTex() {
  return canvasTexture(512, 224, (g) => {
    g.fillStyle = '#0b0c0e';
    g.fillRect(0, 0, 512, 224);
    g.fillStyle = '#f0f0f0';
    g.font = `700 28px ${SANS}`;
    g.textAlign = 'center';
    g.fillText('HOME', 120, 50);
    g.fillText('GUEST', 392, 50);
    g.fillStyle = '#ff4a2e';
    g.font = `700 104px ${SANS}`;
    g.fillText('54', 120, 160);
    g.fillText('48', 392, 160);
    g.fillStyle = '#ffc23d';
    g.font = `700 52px ${SANS}`;
    g.fillText('4:12', 256, 120);
    g.font = `600 22px ${SANS}`;
    g.fillText('PERIOD 3', 256, 190);
  });
}

export function menuTex() {
  return canvasTexture(768, 384, (g) => {
    g.fillStyle = '#1d2a24';
    g.fillRect(0, 0, 768, 384);
    g.fillStyle = '#f4efe2';
    g.font = `700 46px ${SANS}`;
    g.fillText("Today's menu", 40, 70);
    g.font = `400 32px ${SANS}`;
    const items = [['Tomato soup', '$1.50'], ['Chicken rice bowl', '$3.25'], ['Veggie pasta', '$3.00'], ['Fruit cup', '$0.75'], ['Milk / juice', '$0.50']];
    items.forEach(([a, b], i) => {
      g.fillStyle = '#f4efe2';
      g.fillText(a, 40, 140 + i * 50);
      g.fillStyle = '#f2c46d';
      g.fillText(b, 600, 140 + i * 50);
    });
  });
}

export function trackTex() {
  return canvasTexture(1024, 512, (g) => {
    g.fillStyle = '#26331f';
    g.fillRect(0, 0, 1024, 512);
    const oval = (inset) => {
      const r = 256 - inset;
      g.beginPath();
      g.moveTo(256, inset);
      g.lineTo(768, inset);
      g.arc(768, 256, r, -Math.PI / 2, Math.PI / 2);
      g.lineTo(256, 512 - inset);
      g.arc(256, 256, r, Math.PI / 2, Math.PI * 1.5);
      g.closePath();
    };
    oval(8); g.fillStyle = '#8c3b2c'; g.fill();
    oval(78); g.fillStyle = '#356b2c'; g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.75)';
    g.lineWidth = 2;
    for (let i = 0; i <= 6; i++) { oval(10 + i * 11.3); g.stroke(); }
    g.lineWidth = 3;
    g.strokeRect(330, 150, 364, 212);
    g.beginPath(); g.moveTo(512, 150); g.lineTo(512, 362); g.stroke();
    g.beginPath(); g.arc(512, 256, 30, 0, Math.PI * 2); g.stroke();
  });
}
