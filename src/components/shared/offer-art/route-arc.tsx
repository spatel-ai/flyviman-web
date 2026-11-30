import type { CSSProperties } from "react";

type Point = readonly [number, number];

const round = (value: number) => Math.round(value * 100) / 100;

/** A point on the quadratic curve from `a` through control `c` to `b`. */
function pointAt(a: Point, c: Point, b: Point, t: number): Point {
  const u = 1 - t;
  return [
    u * u * a[0] + 2 * u * t * c[0] + t * t * b[0],
    u * u * a[1] + 2 * u * t * c[1] + t * t * b[1],
  ];
}

/** The curve's heading at `t`, in degrees. */
function angleAt(a: Point, c: Point, b: Point, t: number): number {
  const u = 1 - t;
  const dx = 2 * u * (c[0] - a[0]) + 2 * t * (b[0] - c[0]);
  const dy = 2 * u * (c[1] - a[1]) + 2 * t * (b[1] - c[1]);
  return (Math.atan2(dy, dx) * 180) / Math.PI;
}

/** A small private jet in profile, nose to the right, centred on 0,0. */
function Jet() {
  return (
    <>
      <path d="M-8.6-2 -12.8-8.6h2.3L-4.8-2.1Z" />
      <path d="M-14-8.9h5l-.5 1.1h-4Z" />
      <path d="M-12 .5c0-1.6 2-2.7 6-2.8h13c3.6 0 6 1.2 7 2.7-1 1.4-3.4 1.6-7 1.6H-8c-2.6 0-4-.6-4-1.5Z" />
      <path d="M-9.6-3.9h5a1.35 1.35 0 0 1 0 2.7h-5a1.35 1.35 0 0 1 0-2.7Z" />
      <path d="M1.4 1.1-4.4 5.3h2L4.6 1.3Z" />
    </>
  );
}

/** A light helicopter in profile, nose to the right, centred on 0,0. */
function Helicopter() {
  return (
    <>
      <path d="M-4 2.6c-2 0-2.6-2.4-1.6-4.3C-4.6-3.5-1.2-4 2-4c3.4 0 6 1.9 6.5 4.2.3 1.8-1 2.4-3 2.4Z" />
      <path d="M-5-1.7-16-1v1.2l11 .6Z" />
      <path d="M-17-4.6h1.9v5.2H-17Z" />
      <rect x="0.6" y="-5.8" width="1.1" height="2" />
      <rect x="-11" y="-6.5" width="25" height="0.9" rx="0.45" />
      <rect x="-1.6" y="2.4" width="0.8" height="2.4" />
      <rect x="4.6" y="2.4" width="0.8" height="2.4" />
      <rect x="-4.4" y="4.6" width="13.4" height="0.9" rx="0.45" />
    </>
  );
}

export interface RouteArcProps {
  /** Unique per drawing: names the mask that draws the arc in. */
  id: string;
  from: Point;
  control: Point;
  to: Point;
  /** Airport codes beside the two ends, where the route has them. */
  codes?: readonly [string, string];
  craft: "jet" | "helicopter";
  /** Where the aircraft sits along the arc, 0 to 1. */
  at: number;
}

/**
 * The site's route-arc motif: a dashed great-circle arc between an origin
 * and a destination dot, with an aircraft on it. The arc is seen through a
 * mask whose solid stroke can draw in (`.offer-art__draw`), and the aircraft
 * can glide a short way along it (`.offer-art__glide`); both are styled in
 * globals.css, so the drawing itself never moves.
 */
export function RouteArc({
  id,
  from,
  control,
  to,
  codes,
  craft,
  at,
}: RouteArcProps) {
  const d = `M${from[0]} ${from[1]}Q${control[0]} ${control[1]} ${to[0]} ${to[1]}`;
  const [x, y] = pointAt(from, control, to, at);
  const angle = angleAt(from, control, to, at);
  // The glide's end, a little further along the arc, in the aircraft's own
  // frame: so a straight translate and a small turn follow the curve.
  const next = Math.min(at + 0.08, 1);
  const [nx, ny] = pointAt(from, control, to, next);
  const radians = (-angle * Math.PI) / 180;
  const glide = {
    "--glide-x": `${round((nx - x) * Math.cos(radians) - (ny - y) * Math.sin(radians))}px`,
    "--glide-y": `${round((nx - x) * Math.sin(radians) + (ny - y) * Math.cos(radians))}px`,
    "--glide-r": `${round(angleAt(from, control, to, next) - angle)}deg`,
  } as CSSProperties;

  return (
    <g>
      <mask
        id={id}
        maskUnits="userSpaceOnUse"
        x="0"
        y="0"
        width="320"
        height="200"
      >
        {/* A mask works in luminance: white shows the arc. Not a theme colour. */}
        <path
          className="offer-art__draw"
          d={d}
          pathLength={1}
          fill="none"
          stroke="white"
          strokeWidth="8"
          strokeLinecap="round"
        />
      </mask>
      <path
        d={d}
        mask={`url(#${id})`}
        fill="none"
        stroke="var(--art-line)"
        strokeWidth="1.4"
        strokeDasharray="2.5 4"
        strokeLinecap="round"
      />
      <circle cx={from[0]} cy={from[1]} r="2.8" fill="var(--art-dot)" />
      <g className="offer-art__arrive">
        <circle
          cx={to[0]}
          cy={to[1]}
          r="7"
          fill="var(--art-dot)"
          opacity="0.18"
        />
        <circle cx={to[0]} cy={to[1]} r="3.2" fill="var(--art-dot)" />
      </g>
      {codes ? (
        <g className="offer-art__code" fill="var(--art-code)">
          <text x={from[0]} y={from[1] + 17} textAnchor="middle">
            {codes[0]}
          </text>
          <text x={to[0]} y={to[1] + 18} textAnchor="middle">
            {codes[1]}
          </text>
        </g>
      ) : null}
      <g
        transform={`translate(${round(x)} ${round(y)}) rotate(${round(angle)})`}
      >
        <g className="offer-art__craft">
          <g className="offer-art__glide" style={glide} fill="var(--art-craft)">
            <g transform="scale(1.2)">
              {craft === "jet" ? <Jet /> : <Helicopter />}
            </g>
          </g>
        </g>
      </g>
    </g>
  );
}
