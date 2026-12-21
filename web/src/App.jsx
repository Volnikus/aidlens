import { useCallback, useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Scene from './Scene.jsx';
import { CHAPTERS, KEYS, TOTAL, progressAt } from './chapters.js';

gsap.registerPlugin(ScrollTrigger);

const pad = (n) => String(n).padStart(2, '0');
const VH_PER_UNIT = 70;
const LAST = KEYS.length - 1;

// Words rise and sharpen one after another when their panel turns on.
const Words = ({ text }) => text.split(' ').map((w, i) => (
  <span className="w" key={i} style={{ '--i': i }}>{w}{' '}</span>
));

export default function App() {
  const tour = useRef({ p: 0, yaw: 0, pitch: 0, mx: 0, my: 0, still: false }).current;
  const track = useRef(null);
  const bar = useRef(null);
  const [active, setActive] = useState(0);
  const [shown, setShown] = useState(-1);
  const [stage, setStage] = useState('hero'); // hero | tour | end
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    tour.still = reduce;
    const tw = gsap.to(tour, {
      p: 1,
      ease: 'none',
      scrollTrigger: { trigger: track.current, start: 'top top', end: 'bottom bottom', scrub: reduce ? true : 1.2 },
    });
    return () => { tw.scrollTrigger?.kill(); tw.kill(); };
  }, [tour]);

  // drag to look around; a mouse also adds a little parallax
  useEffect(() => {
    let drag = null;
    const down = (e) => {
      if (e.button !== 0 || e.target.closest('a, button, .panel, .chapters')) return;
      drag = { x: e.clientX, y: e.clientY, yaw: tour.yaw, pitch: tour.pitch, touch: e.pointerType !== 'mouse' };
      document.body.classList.add('dragging');
    };
    const move = (e) => {
      if (e.pointerType === 'mouse') { tour.mx = e.clientX / innerWidth - 0.5; tour.my = e.clientY / innerHeight - 0.5; }
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (drag.touch && Math.abs(dy) > Math.abs(dx)) return; // vertical swipes keep scrolling
      tour.yaw = Math.max(-1.1, Math.min(1.1, drag.yaw + dx * 0.004));
      if (!drag.touch) tour.pitch = Math.max(-0.35, Math.min(0.35, drag.pitch + dy * 0.003));
    };
    const up = () => { drag = null; document.body.classList.remove('dragging'); };
    addEventListener('pointerdown', down);
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
    return () => {
      removeEventListener('pointerdown', down);
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', up);
    };
  }, [tour]);

  const onFrame = useCallback((s, u) => {
    if (bar.current) bar.current.style.transform = `scaleX(${u})`;
    let ci = 0;
    CHAPTERS.forEach((c, i) => { if (s >= c.first - 0.5) ci = i; });
    setActive(ci);
    const c = CHAPTERS[ci];
    const end = s > LAST - 0.25;
    setStage(s < 0.3 ? 'hero' : end ? 'end' : 'tour');
    setShown(!end && s >= c.first + 0.35 && s <= c.last + 0.55 ? ci : -1);
    if (!ready) setReady(true);
  }, [ready]);

  const go = (keyIndex) => {
    const el = track.current;
    const top = el.offsetTop + progressAt(keyIndex) * (el.offsetHeight - innerHeight);
    scrollTo({ top, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };

  return (
    <>
      <div className={`stage ${ready ? 'ready' : ''}`} aria-hidden="true">
        <Canvas
          shadows="percentage"
          dpr={[1, 1.75]}
          gl={{ antialias: true, powerPreference: 'high-performance' }}
          camera={{ fov: 48, near: 0.1, far: 700, position: [0, 13, 62] }}
          onCreated={({ gl }) => { gl.toneMappingExposure = 1.0; }}
        >
          <Scene tour={tour} onFrame={onFrame} />
        </Canvas>
      </div>

      <header className="bar">
        <a className="brand" href="/">AidLens</a>
        <p className="now" aria-live="polite">
          <span className="num">{pad(active + 1)}</span> / {pad(CHAPTERS.length)} <span className="lbl">{CHAPTERS[active].name}</span>
        </p>
        <a className="pill" href="/app.html">Check your letter</a>
      </header>
      <div className="progress" aria-hidden="true"><span ref={bar} /></div>

      <nav className="chapters" aria-label="Tour chapters">
        <ol>
          {CHAPTERS.map((c, i) => (
            <li key={c.id}>
              <button type="button" className={i === active ? 'on' : ''} aria-current={i === active ? 'step' : undefined} onClick={() => go(Math.min(c.first + 1, c.last))}>
                <span className="lbl">{c.name}</span>
                <span className="num">{pad(i + 1)}</span>
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <main>
        <section className={`hero ${stage === 'hero' ? 'on' : ''}`}>
          <p className="eyebrow">AidLens Academy · Virtual tour</p>
          <h1><Words text="Walk through the school." /></h1>
          <p className="lede">Scroll to turn the building, go in through the front door and visit every room. Drag to look around.</p>
          <p className="hint" aria-hidden="true"><span className="mouse" />Scroll</p>
        </section>

        {CHAPTERS.map((c, i) => (
          <article key={c.id} className={`panel ${c.side} ${shown === i ? 'on' : ''}`} aria-hidden={shown !== i}>
            <p className="eyebrow">{pad(i + 1)} — {c.name}</p>
            <h2><Words text={c.title} /></h2>
            <p className="text">{c.text}</p>
            <dl>
              {c.facts.map(([k, v]) => (
                <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
              ))}
            </dl>
          </article>
        ))}

        <section className={`end ${stage === 'end' ? 'on' : ''}`} aria-hidden={stage !== 'end'}>
          <p className="eyebrow">End of the tour</p>
          <h2><Words text="Picked your school? Check what it costs." /></h2>
          <p className="lede">Upload an aid letter and AidLens shows the real price in plain words.</p>
          <div className="actions">
            <a className="pill" href="/app.html">Check your letter</a>
            <button type="button" className="ghost" onClick={() => go(0)}>Back to the start</button>
          </div>
        </section>
      </main>

      <div className="track" ref={track} style={{ height: `${TOTAL * VH_PER_UNIT + 100}vh` }} />
      <footer className="foot">
        <span>AidLens Academy is a made-up school built for this tour.</span>
        <a href="/app.html">Check your aid letter →</a>
      </footer>
    </>
  );
}
