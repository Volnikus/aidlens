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
    g.fillText('UPLOAD  ·  CHECK  ·  COMPARE', 512, 250);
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

// A board with a title and label/value rows: whiteboard, projector slide, menu, scoreboard.
export function noteTex(w, h, { bg, fg, accent, title, rows }) {
  return canvasTexture(w, h, (g) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    const pad = w * 0.04, line = (h * 0.9) / (rows.length + 1.3);
    g.fillStyle = accent;
    g.font = `700 ${line * 0.8}px ${SANS}`;
    g.fillText(title, pad, h * 0.05 + line * 0.85);
    g.font = `600 ${line * 0.64}px ${SANS}`;
    rows.forEach(([a, b], i) => {
      const y = h * 0.05 + line * (i + 2.05);
      g.fillStyle = fg;
      g.textAlign = 'left';
      g.fillText(a, pad, y);
      g.fillStyle = accent;
      g.textAlign = 'right';
      g.fillText(b, w - pad, y);
    });
  });
}
