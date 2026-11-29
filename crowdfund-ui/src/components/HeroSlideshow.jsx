import { useEffect, useRef, useState } from 'react';
import Icon from './Icon';

const SWIPE_MIN_PX = 40;

/** True while the user has asked the system for less motion. */
function usePrefersReducedMotion() {
  const query = '(prefers-reduced-motion: reduce)';
  const [reduced, setReduced] = useState(() => window.matchMedia?.(query).matches ?? false);
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return;
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

/** True while the browser tab is in the background. */
function usePageHidden() {
  const [hidden, setHidden] = useState(() => document.hidden);
  useEffect(() => {
    const onChange = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, []);
  return hidden;
}

/**
 * Photo slideshow with a headline and a button on every slide.
 *
 *   <HeroSlideshow
 *     label="Stories from our community"
 *     slides={[{
 *       id: 'school',
 *       image: '/images/hero/children.webp',
 *       alt: 'Children smiling at the camera',
 *       imagePosition: 'center 40%',        // optional: which part of the photo to keep when cropped
 *       title: 'Help a child start school strong',
 *       text: 'Optional line under the headline.',
 *       actions: [                           // buttons; the first is the main one unless a variant is given
 *         { label: 'Start a fund', href: '#/start' },
 *         { label: 'Help Now', href: '#/browse', variant: 'outline' },
 *       ],
 *     }]}
 *     footer={<p>Shown under the buttons on every slide</p>}  // optional
 *   />
 *
 * Moves on every `interval` ms. It pauses while a mouse is over it, while
 * something inside has keyboard focus, while the tab is hidden, after the
 * pause button is pressed, and never auto-plays for people who asked their
 * system for reduced motion. Arrows, dots, swipe and the left/right keys
 * move between slides.
 */
export default function HeroSlideshow({ slides, interval = 5000, label = 'Slideshow', footer = null }) {
  const count = slides.length;
  const [index, setIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [stopped, setStopped] = useState(false); // pause button
  const reducedMotion = usePrefersReducedMotion();
  const pageHidden = usePageHidden();
  const touchStart = useRef(null);

  const playing = count > 1 && !stopped && !reducedMotion;
  const running = playing && !hovered && !focused && !pageHidden;

  // One timer per slide: moving by hand restarts the countdown.
  useEffect(() => {
    if (!running) return;
    const t = setTimeout(() => setIndex((i) => (i + 1) % count), interval);
    return () => clearTimeout(t);
  }, [running, index, count, interval]);

  if (count === 0) return null;
  const current = index % count; // stays valid if the slides list shrinks
  const go = (i) => setIndex(((i % count) + count) % count);
  const prev = () => go(current - 1);
  const next = () => go(current + 1);

  function onKeyDown(e) {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      prev();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      next();
    }
  }

  function onTouchEnd(e) {
    const start = touchStart.current;
    touchStart.current = null;
    if (!start || count < 2) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) > SWIPE_MIN_PX && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) next();
      else prev();
    }
  }

  return (
    <section
      className="slideshow"
      aria-roledescription="carousel"
      aria-label={label}
      onKeyDown={onKeyDown}
      // Mouse only: on phones a tap would otherwise "hover" and never un-hover.
      onPointerEnter={(e) => e.pointerType === 'mouse' && setHovered(true)}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setHovered(false)}
      // Keyboard focus pauses it; a mouse click or tap on a button does not.
      onFocus={(e) => e.target.matches(':focus-visible') && setFocused(true)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setFocused(false)}
      onTouchStart={(e) => {
        const t = e.touches[0];
        touchStart.current = { x: t.clientX, y: t.clientY };
      }}
      onTouchEnd={onTouchEnd}
    >
      {/* Screen readers announce slide changes only when they don't happen on their own. */}
      <div className="slideshow-track" aria-live={running ? 'off' : 'polite'}>
        {slides.map((s, i) => {
          const active = i === current;
          return (
            <div
              key={s.id ?? i}
              className={`slide ${active ? 'is-active' : ''}`}
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${count}`}
              aria-hidden={!active}
              inert={!active}
            >
              <div className="slide-media">
                <img
                  src={s.image}
                  alt={s.alt ?? ''}
                  style={s.imagePosition ? { objectPosition: s.imagePosition } : undefined}
                  loading={i === 0 ? 'eager' : 'lazy'}
                  fetchPriority={i === 0 ? 'high' : undefined}
                  decoding="async"
                  draggable={false}
                />
              </div>
              <div className="slide-copy">
                <h2 className="slide-title">{s.title}</h2>
                {s.text && <p className="slide-text">{s.text}</p>}
                {s.actions?.length > 0 && (
                  <div className="slide-actions">
                    {s.actions.map((a, k) => (
                      <a key={a.href + a.label} href={a.href} className={`btn btn-lg btn-${a.variant ?? (k === 0 ? 'primary' : 'outline')}`}>
                        {a.label}
                      </a>
                    ))}
                  </div>
                )}
                {footer && <div className="slide-footer">{footer}</div>}
              </div>
            </div>
          );
        })}
      </div>

      {count > 1 && (
        <div className="slideshow-controls">
          <button type="button" className="slideshow-btn" onClick={prev} aria-label="Previous slide">
            <Icon name="chevronLeft" size={20} strokeWidth={2.2} />
          </button>
          <div className="slideshow-dots">
            {slides.map((s, i) => (
              <button
                key={s.id ?? i}
                type="button"
                className={`slideshow-dot ${i === current ? 'is-active' : ''}`}
                onClick={() => go(i)}
                aria-label={`Go to slide ${i + 1}: ${s.title}`}
                aria-current={i === current ? 'true' : undefined}
              />
            ))}
          </div>
          <button type="button" className="slideshow-btn" onClick={next} aria-label="Next slide">
            <Icon name="chevronRight" size={20} strokeWidth={2.2} />
          </button>
          {!reducedMotion && (
            <button
              type="button"
              className="slideshow-btn slideshow-toggle"
              onClick={() => setStopped(!stopped)}
              aria-label={stopped ? 'Play slideshow' : 'Pause slideshow'}
            >
              <Icon name={stopped ? 'play' : 'pause'} size={18} strokeWidth={2.2} />
            </button>
          )}
        </div>
      )}
    </section>
  );
}
