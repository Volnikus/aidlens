import { useCallback, useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Scene from './Scene.jsx';
import { scramble } from './scramble.js';
import { CHAPTERS, STEPS, progressAt } from './chapters.js';

gsap.registerPlugin(ScrollTrigger);

const pad = (n) => String(n).padStart(2, '0');
const VH_PER_STEP = 110;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Words rise and sharpen one after another when their panel turns on.
const Words = ({ text }) => text.split(' ').map((w, i) => (
  <span className="t3-w" key={i} style={{ '--i': i }}>{w}{' '}</span>
));

// The scroll tour between the landing hero and the FAQ: a tall track with a pinned 3D stage.
export default function App() {
  const tour = useRef({ p: 0, yaw: 0, pitch: 0, mx: 0, my: 0, still: false }).current;
  const track = useRef(null);
  const bar = useRef(null);
  const [active, setActive] = useState(0);
  const [shown, setShown] = useState(-1);
  const [stage, setStage] = useState('intro'); // intro | tour | end
  const [ready, setReady] = useState(false);
  const [near, setNear] = useState(false); // only draw while the tour is on screen

  useEffect(() => {
    tour.still = calm();
    // the hero holds still while its school grows until we pass through the door; the 3D stage then opens up below
    const anims = [];
    const hero = document.querySelector('.hero');
    const model = hero?.querySelector('#model');
    if (hero && model && !tour.still) {
      // the tour is pulled up so it rises over the last part of the zoom instead of after a dark gap
      gsap.set(track.current, { marginTop: '-70vh' });
      gsap.set(hero, { margin: 0 }); // a pinned element with side margins widens the page
      // while zooming, drop the big drop-shadow and stop the floors bobbing: both repaint the whole SVG
      // every frame, and the blur grows with the scale
      const art = model.querySelector('.model-art');
      const slices = model.querySelectorAll('.slice');
      let zooming = false;
      const setZoom = (on) => {
        if (on === zooming) return;
        zooming = on;
        if (art) art.style.filter = on ? 'none' : '';
        slices.forEach((el) => { el.style.animationPlayState = on ? 'paused' : ''; });
      };
      const tl = gsap.timeline({ scrollTrigger: { trigger: hero, start: 'top top', end: '+=140%', scrub: true, pin: true, onUpdate: (st) => setZoom(st.progress > 0.001) } });
      tl.to(hero.querySelectorAll('.hero-copy > *'), { y: -70, opacity: 0, ease: 'none', duration: 0.35 }, 0)
        .to(model.querySelectorAll('figcaption, .model-detail'), { opacity: 0, duration: 0.12 }, 0)
        .to(model, { scale: 9, transformOrigin: '48% 68%', ease: 'power2.in', duration: 1 }, 0);
      anims.push(tl);
    }
    const tw = gsap.to(tour, {
      p: 1,
      ease: 'none',
      scrollTrigger: { trigger: track.current, start: 'top top', end: 'bottom bottom', scrub: tour.still ? true : 1.2 },
    });
    if (!tour.still) {
      anims.push(gsap.fromTo(track.current.querySelector('.t3-stage'),
        { clipPath: 'inset(14% 7% 0% 7% round 48px)' },
        { clipPath: 'inset(0% 0% 0% 0% round 0px)', ease: 'none', scrollTrigger: { trigger: track.current, start: 'top bottom', end: 'top top', scrub: true } }));
    }
    const io = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { rootMargin: '50% 0px' });
    io.observe(track.current);
    return () => { [tw, ...anims].forEach((a) => { a.scrollTrigger?.kill(); a.kill(); }); io.disconnect(); };
  }, [tour]);

  // drag to look around; a mouse also adds a little parallax
  useEffect(() => {
    let drag = null;
    const el = track.current;
    const down = (e) => {
      if (e.button !== 0 || e.target.closest('a, button, .t3-panel, .t3-chapters')) return;
      drag = { x: e.clientX, y: e.clientY, yaw: tour.yaw, pitch: tour.pitch, touch: e.pointerType !== 'mouse' };
      el.classList.add('t3-dragging');
    };
    const move = (e) => {
      if (e.pointerType === 'mouse') { tour.mx = e.clientX / innerWidth - 0.5; tour.my = e.clientY / innerHeight - 0.5; }
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (drag.touch && Math.abs(dy) > Math.abs(dx)) return; // vertical swipes keep scrolling
      tour.yaw = drag.yaw + dx * 0.006;
      if (!drag.touch) tour.pitch = Math.max(-0.35, Math.min(0.35, drag.pitch + dy * 0.003));
    };
    const up = () => { drag = null; el.classList.remove('t3-dragging'); };
    el.addEventListener('pointerdown', down);
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
    return () => {
      el.removeEventListener('pointerdown', down);
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', up);
    };
  }, [tour]);

  // every time a title comes on screen, it settles out of pixel blocks
  useEffect(() => {
    const el = track.current?.querySelector(stage === 'tour' ? '.t3-panel.on h3' : `.t3-${stage} h2`);
    if (stage !== 'tour' || shown >= 0) scramble(el);
  }, [shown, stage]);

  const onFrame = useCallback((s) => {
    if (bar.current) bar.current.style.transform = `scaleX(${s / STEPS})`;
    const ci = Math.min(Math.max(Math.round(s) - 1, 0), CHAPTERS.length - 1);
    setActive(ci);
    setStage(s < 0.5 ? 'intro' : s > STEPS - 0.5 ? 'end' : 'tour');
    setShown(Math.abs(s - ci - 1) < 0.4 ? ci : -1);
    if (!ready) setReady(true);
  }, [ready]);

  const go = (step) => {
    const el = track.current;
    const top = el.getBoundingClientRect().top + scrollY + progressAt(step) * (el.offsetHeight - innerHeight);
    scrollTo({ top, behavior: calm() ? 'auto' : 'smooth' });
  };

  return (
    <div className="t3" ref={track} style={{ height: `${STEPS * VH_PER_STEP + 100}vh` }}>
      <div className="t3-pin">
        <div className={`t3-stage ${ready ? 'ready' : ''}`} aria-hidden="true">
          <Canvas
            frameloop={near ? 'always' : 'never'}
            dpr={[1, 1.5]}
            gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
            camera={{ fov: 35, near: 0.1, far: 50, position: [0, 0, 9] }}
          >
            <Scene tour={tour} onFrame={onFrame} />
          </Canvas>
        </div>

        <div className="t3-progress" aria-hidden="true"><span ref={bar} /></div>

        <nav className="t3-chapters" aria-label="Tour sections">
          <ol>
            {CHAPTERS.map((c, i) => (
              <li key={c.id}>
                <button type="button" className={i === active ? 'on' : ''} aria-current={i === active ? 'step' : undefined} onClick={() => go(i + 1)}>
                  <span className="t3-lbl">{c.topic}</span>
                  <span className="t3-num">{pad(i + 1)}</span>
                </button>
              </li>
            ))}
          </ol>
        </nav>

        <div className={`t3-intro ${stage === 'intro' ? 'on' : ''}`}>
          <p className="t3-eyebrow">The tour</p>
          <h2><Words text="Walk through an aid letter." /></h2>
          <p className="t3-lede">Five things AidLens checks, one at a time. Keep scrolling, drag to spin.</p>
          <p className="t3-hint" aria-hidden="true"><span className="t3-mouse" />Scroll</p>
        </div>

        {CHAPTERS.map((c, i) => (
          <article key={c.id} className={`t3-panel ${c.side} ${shown === i ? 'on' : ''}`} aria-hidden={shown !== i}>
            <p className="t3-eyebrow">{pad(i + 1)} — {c.topic}</p>
            <h3><Words text={c.title} /></h3>
            <p className="t3-text">{c.text}</p>
            <dl>
              {c.facts.map(([k, v]) => (
                <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
              ))}
            </dl>
          </article>
        ))}

        <div className={`t3-end ${stage === 'end' ? 'on' : ''}`} aria-hidden={stage !== 'end'}>
          <p className="t3-eyebrow">End of the tour</p>
          <h2><Words text="Now read your own letter." /></h2>
          <p className="t3-lede">Upload it, try a sample or type it in. Nothing is stored.</p>
          <div className="t3-actions">
            <a className="t3-pill" href="/app.html">Check your letter <span aria-hidden="true">→</span></a>
            <a className="t3-ghost" href="#faq">Read the questions</a>
          </div>
        </div>
      </div>
    </div>
  );
}
