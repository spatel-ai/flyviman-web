import { RouteArc } from "./route-arc";

/**
 * The four offer illustrations. Each is a calm landscape in layers, drawn on
 * a 320 × 200 canvas (16:10) with the route-arc motif across its sky. Every
 * fill is a `--art-*` colour, mixed from the theme tokens in globals.css
 * (`.offer-art`): a pale day in the light theme, a night in the dark one.
 */

interface SceneProps {
  /** Unique per drawing, so gradients and masks never collide on a page. */
  id: string;
}

function Sky({ id, horizon }: SceneProps & { horizon: number }) {
  return (
    <>
      <defs>
        <linearGradient
          id={`${id}-sky`}
          x1="0"
          y1="0"
          x2="0"
          y2={horizon}
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stopColor="var(--art-sky-top)" />
          <stop offset="1" stopColor="var(--art-sky-low)" />
        </linearGradient>
      </defs>
      <rect width="320" height="200" fill={`url(#${id}-sky)`} />
    </>
  );
}

function Sun({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <>
      <circle cx={x} cy={y} r={r * 2.1} fill="var(--art-halo)" />
      <circle cx={x} cy={y} r={r * 1.45} fill="var(--art-halo)" />
      <circle cx={x} cy={y} r={r} fill="var(--art-sun)" />
    </>
  );
}

function Water({ id, top }: SceneProps & { top: number }) {
  return (
    <>
      <defs>
        <linearGradient
          id={`${id}-water`}
          x1="0"
          y1={top}
          x2="0"
          y2="200"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stopColor="var(--art-water-top)" />
          <stop offset="1" stopColor="var(--art-water-deep)" />
        </linearGradient>
      </defs>
      <rect y={top} width="320" height={200 - top} fill={`url(#${id}-water)`} />
    </>
  );
}

/** Short horizontal glints on water: [x1, x2, y, opacity]. */
function Shimmer({
  lines,
}: {
  lines: readonly (readonly [number, number, number, number])[];
}) {
  return (
    <g stroke="var(--art-shimmer)" strokeWidth="1.3" strokeLinecap="round">
      {lines.map(([x1, x2, y, opacity]) => (
        <line
          key={`${x1}-${y}`}
          x1={x1}
          x2={x2}
          y1={y}
          y2={y}
          opacity={opacity}
        />
      ))}
    </g>
  );
}

/** Goa at sundown: a headland, a setting sun on the sea, a palm on the beach. */
export function CoastScene({ id }: SceneProps) {
  return (
    <>
      <Sky id={id} horizon={130} />
      <Sun x={236} y={108} r={16} />
      <path
        d="M194 130c14-8 30-11 48-8 14 2 24 5 34 8Z"
        fill="var(--art-far)"
      />
      <path
        d="M0 130v-27c22-4 44 0 64 9 18 8 36 14 54 18Z"
        fill="var(--art-mid)"
      />
      <Water id={id} top={130} />
      <Shimmer
        lines={[
          [222, 250, 136, 0.9],
          [216, 232, 142, 0.7],
          [238, 256, 142, 0.7],
          [226, 246, 149, 0.6],
          [208, 222, 157, 0.45],
          [232, 260, 158, 0.5],
          [220, 240, 168, 0.35],
          [40, 62, 146, 0.35],
          [96, 112, 160, 0.3],
          [150, 176, 176, 0.3],
        ]}
      />
      <path
        d="M0 200v-34c40-7 92 1 138 19 12 5 20 10 24 15Z"
        fill="var(--art-sand)"
      />
      <path
        d="M0 166c40-7 92 1 138 19 12 5 20 10 24 15"
        fill="none"
        stroke="var(--art-shimmer)"
        strokeWidth="1.2"
        opacity="0.6"
      />
      <g fill="var(--art-near)">
        <path d="M33 170c1-17 6-31 17-44l2 1.5c-9 13-13 27-14 43Z" />
        <path d="M51 126c8-8 20-9 29-3-10-3-19-1-29 3Z" />
        <path d="M51 126c7-10 6-20-2-27 6 8 6 17 2 27Z" />
        <path d="M51 126c-9-9-21-10-30-4 10-3 20-1 30 4Z" />
        <path d="M51 126c-6-7-15-14-24-14 9 2 17 7 24 14Z" />
        <path d="M51 126c10-1 18 5 21 14-5-8-12-12-21-14Z" />
        <path d="M51 126c-8 3-13 10-14 19 3-8 8-14 14-19Z" />
      </g>
      <RouteArc
        id={`${id}-arc`}
        from={[60, 82]}
        control={[150, 6]}
        to={[268, 70]}
        codes={["DEL", "GOI"]}
        craft="jet"
        at={0.62}
      />
    </>
  );
}

/** Himalayan valleys: snow-capped ridges in haze, pines in the valley. */
export function MountainsScene({ id }: SceneProps) {
  return (
    <>
      <Sky id={id} horizon={120} />
      <Sun x={262} y={44} r={10} />
      <path
        d="M0 118 28 96l16 8 26-32 22 20 20-12 26 24 22-14 24-28 22 22 18-8 26 22 26-28 24 20 20-8v118H0Z"
        fill="var(--art-far)"
      />
      <g fill="var(--art-snow)">
        <path d="m70 72-8 10 3.6-1.2 3 2.6 3.4-3 3.6 2.2L81 82Z" />
        <path d="m184 62-9.4 11 3.8-1 3.2 2.8 3.4-3.2 3.6 2.4 4.4-1Z" />
        <path d="m276 70-8.8 9.4 3.6-.8 3 2.4 3.4-2.8 3.4 2 4.6-.6Z" />
      </g>
      <defs>
        <linearGradient
          id={`${id}-mist`}
          x1="0"
          y1="96"
          x2="0"
          y2="130"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stopColor="var(--art-mist)" stopOpacity="0" />
          <stop offset="0.6" stopColor="var(--art-mist)" stopOpacity="0.7" />
          <stop offset="1" stopColor="var(--art-mist)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect y="96" width="320" height="34" fill={`url(#${id}-mist)`} />
      <path
        d="m0 150 36-34 22 14 34-30 26 22 22-10 30 24 34-30 28 20 30-16 30 22 28-14v82H0Z"
        fill="var(--art-mid)"
      />
      <g fill="var(--art-snow)" opacity="0.9">
        <path d="m92 100-9.6 8.6 3.6-.6 3 2.2 3.4-2.6 3.4 2 5.6-.6Z" />
        <path d="m204 106-9.4 8.4 3.6-.8 3 2.2 3.4-2.4 3.6 1.8 4.8-.8Z" />
      </g>
      <path
        d="M0 200v-40c40-8 80-4 120 6s80 4 120-6c30-7 60-4 80 0v40Z"
        fill="var(--art-near)"
      />
      <g fill="var(--art-near)">
        {[
          [14, 159, 11],
          [24, 158, 14],
          [34, 158, 10],
          [240, 160, 12],
          [250, 158, 15],
          [260, 157, 11],
          [272, 156, 14],
          [284, 157, 10],
          [296, 158, 13],
        ].map(([x, y, h]) => (
          <path key={x} d={`M${x} ${y - h}l${h * 0.32} ${h}h${-h * 0.64}Z`} />
        ))}
      </g>
      <RouteArc
        id={`${id}-arc`}
        from={[66, 146]}
        control={[112, 38]}
        to={[204, 98]}
        craft="helicopter"
        at={0.55}
      />
    </>
  );
}

/** A runway at dusk: edge lights running to a low sun, a tower, a jet climbing out. */
export function EmptyLegScene({ id }: SceneProps) {
  const vanish = [214, 123] as const;
  const left = [150, 200] as const;
  const right = [300, 200] as const;
  const centre = [(left[0] + right[0]) / 2, 200] as const;
  const along = (end: readonly [number, number], s: number) =>
    [
      vanish[0] + (end[0] - vanish[0]) * s,
      vanish[1] + (end[1] - vanish[1]) * s,
    ] as const;
  // Perspective: steps grow towards the viewer.
  const steps = Array.from({ length: 9 }, (_, k) => ((k + 1) / 9) ** 1.6);
  return (
    <>
      <Sky id={id} horizon={124} />
      <Sun x={92} y={122} r={20} />
      <path
        d="M0 124v-3c30-4 60-3 90-1 40-4 80-3 120-1 40-4 80-2 110 1v4Z"
        fill="var(--art-far)"
      />
      <defs>
        <linearGradient
          id={`${id}-ground`}
          x1="0"
          y1="123"
          x2="0"
          y2="200"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stopColor="var(--art-mid)" />
          <stop offset="1" stopColor="var(--art-near)" />
        </linearGradient>
      </defs>
      <rect y="123" width="320" height="77" fill={`url(#${id}-ground)`} />
      <g fill="var(--art-near)">
        <rect x="22" y="100" width="4" height="23" />
        <path d="M17 93h14l-1.6 7h-10.8Z" />
        <rect x="23.6" y="86" width="0.8" height="7" />
      </g>
      <rect
        x="19"
        y="94.4"
        width="10"
        height="2"
        fill="var(--art-light)"
        opacity="0.9"
      />
      <path
        d={`M${vanish[0] - 3} ${vanish[1]}h6L${right[0]} ${right[1]}H${left[0]}Z`}
        fill="var(--art-runway)"
      />
      <g stroke="var(--art-marking)" strokeLinecap="round">
        {steps.slice(0, 8).map((s, k) => {
          const [x1, y1] = along(centre, s);
          const [x2, y2] = along(centre, s + (steps[k + 1] - s) * 0.45);
          return (
            <line
              key={k}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              strokeWidth={0.4 + 1.6 * s}
            />
          );
        })}
      </g>
      <g fill="var(--art-light)">
        {steps.flatMap((s, k) => {
          const [lx, ly] = along([left[0] - 6, 200], s);
          const [rx, ry] = along([right[0] + 6, 200], s);
          const r = 0.5 + 1.5 * s;
          return [
            <circle key={`l${k}`} cx={lx} cy={ly} r={r} />,
            <circle key={`r${k}`} cx={rx} cy={ry} r={r} />,
          ];
        })}
      </g>
      <RouteArc
        id={`${id}-arc`}
        from={[66, 78]}
        control={[172, 0]}
        to={[280, 60]}
        codes={["BOM", "DEL"]}
        craft="jet"
        at={0.4}
      />
    </>
  );
}

/** Buildings: [x, width, height]. Bases on the waterfront. */
const FAR = [
  [0, 18, 34],
  [16, 14, 26],
  [76, 16, 44],
  [92, 20, 58],
  [114, 14, 40],
  [130, 18, 66],
  [150, 12, 48],
  [180, 20, 54],
  [202, 14, 70],
  [218, 18, 46],
  [238, 16, 38],
  [296, 24, 30],
] as const;
const NEAR = [
  [-2, 22, 22],
  [70, 18, 36],
  [90, 24, 50],
  [116, 16, 34],
  [134, 20, 72],
  [158, 22, 44],
  [182, 14, 30],
  [198, 24, 58],
  [224, 18, 40],
  [244, 20, 26],
  [302, 20, 20],
] as const;

/** Mumbai's waterfront at evening: two layers of towers with lit windows over the bay. */
export function SkylineScene({ id }: SceneProps) {
  const shore = 156;
  return (
    <>
      <Sky id={id} horizon={shore} />
      <Sun x={258} y={44} r={11} />
      <g fill="var(--art-far)">
        {FAR.map(([x, w, h]) => (
          <rect key={x} x={x} y={shore - 6 - h} width={w} height={h + 6} />
        ))}
        <rect x="210.4" y={shore - 6 - 70 - 12} width="1.2" height="12" />
      </g>
      <g fill="var(--art-near)">
        {NEAR.map(([x, w, h]) => (
          <rect key={x} x={x} y={shore - h} width={w} height={h} />
        ))}
        <path d={`M134 ${shore - 72}l10-8 10 8Z`} />
      </g>
      <g fill="var(--art-light)">
        {NEAR.flatMap(([x, w, h], b) => {
          const cols = Math.floor((w - 4) / 5);
          const rows = Math.floor((h - 6) / 7);
          const lit = [];
          for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
              if ((b * 5 + r * 3 + c * 7) % 5 < 2) {
                lit.push(
                  <rect
                    key={`${x}-${r}-${c}`}
                    x={x + 3 + c * 5}
                    y={shore - h + 4 + r * 7}
                    width="2"
                    height="3"
                    opacity={(r + c) % 3 === 0 ? 0.6 : 0.95}
                  />,
                );
              }
            }
          }
          return lit;
        })}
      </g>
      <Water id={id} top={shore} />
      <path
        d={`M0 ${shore + 14}c90-12 210-14 320-6`}
        fill="none"
        stroke="var(--art-near)"
        strokeWidth="1.2"
        opacity="0.5"
      />
      <g fill="var(--art-light)">
        {Array.from({ length: 22 }, (_, k) => {
          const t = k / 21;
          const x = t * 320;
          const y = shore + 14 - 22 * t + 14 * t * t;
          return <circle key={k} cx={x} cy={y - 1.4} r="0.9" opacity="0.85" />;
        })}
      </g>
      <Shimmer
        lines={[
          [94, 108, 162, 0.5],
          [138, 150, 161, 0.55],
          [200, 214, 162, 0.5],
          [120, 132, 178, 0.35],
          [210, 228, 184, 0.3],
          [40, 56, 182, 0.3],
        ]}
      />
      <RouteArc
        id={`${id}-arc`}
        from={[42, 92]}
        control={[160, 0]}
        to={[282, 66]}
        codes={["BOM", "BLR"]}
        craft="jet"
        at={0.6}
      />
    </>
  );
}
