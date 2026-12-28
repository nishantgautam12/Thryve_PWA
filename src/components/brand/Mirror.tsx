import { useId, type CSSProperties, type ReactNode } from "react";

type Shape = { count: number; radius: number; leg: number; inset: number; size: number };

/** Evenly spaced points around a pill, clockwise from the middle of its lower edge. */
function pillPoints({ count, radius, leg, inset }: Shape) {
  const half = Math.PI * radius;
  const quarter = half / 2;
  const length = (half + leg) * 2;
  const x = inset + radius;
  const top = inset + radius;
  const bottom = top + leg;
  return Array.from({ length: count }, (_, index) => {
    let at = (length * index) / count;
    if (at < quarter) {
      const angle = Math.PI / 2 + at / radius;
      return { x: x + radius * Math.cos(angle), y: bottom + radius * Math.sin(angle) };
    }
    at -= quarter;
    if (at < leg) return { x: x - radius, y: bottom - at };
    at -= leg;
    if (at < half) {
      const angle = Math.PI + at / radius;
      return { x: x + radius * Math.cos(angle), y: top + radius * Math.sin(angle) };
    }
    at -= half;
    if (at < leg) return { x: x + radius, y: top + at };
    const angle = (at - leg) / radius;
    return { x: x + radius * Math.cos(angle), y: bottom + radius * Math.sin(angle) };
  });
}

function Bulbs({ lit, shape, children }: { lit: number; shape: Shape; children?: ReactNode }) {
  const glow = useId();
  const { radius, leg, inset, size } = shape;
  return (
    <svg
      className="bulbs"
      viewBox={`0 0 ${(radius + inset) * 2} ${(radius + inset) * 2 + leg}`}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={glow}>
          <stop offset="0.2" stopColor="currentColor" stopOpacity="0.75" />
          <stop offset="0.5" stopColor="currentColor" stopOpacity="0.22" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </radialGradient>
      </defs>
      {children}
      {pillPoints(shape).map(({ x, y }, index) => (
        <g key={index} className={index < lit ? "bulb is-lit" : "bulb"}>
          <circle className="bulb-halo" cx={x} cy={y} r={size * 3.6} fill={`url(#${glow})`} />
          <circle className="bulb-glass" cx={x} cy={y} r={size} />
        </g>
      ))}
    </svg>
  );
}

export const MIRROR_BULBS = 18;
const MIRROR: Shape = { count: MIRROR_BULBS, radius: 134, leg: 62, inset: 16, size: 6 };
const MARK: Shape = { count: 10, radius: 27, leg: 16, inset: 9, size: 3.4 };

/** The vanity mirror on My Queue. `lit` is how many of its bulbs are on. */
export function Mirror({ lit, children }: { lit: number; children: ReactNode }) {
  return (
    <div className="mirror" style={{ "--lit": lit / MIRROR_BULBS } as CSSProperties}>
      <Bulbs lit={lit} shape={MIRROR} />
      <div className="mirror-glass">{children}</div>
    </div>
  );
}

/** The same mirror as a small mark for messages: lit when all is well, dark when it isn't. */
export function MirrorMark({ lit = false }: { lit?: boolean }) {
  return (
    <span className="mirror-mark" aria-hidden="true">
      <Bulbs lit={lit ? MARK.count : 0} shape={MARK}>
        <rect className="mark-glass" x="18" y="18" width="36" height="52" rx="18" />
        <path className="mark-shine" d="M29 47 41 31M34 53l9-12" />
      </Bulbs>
    </span>
  );
}
