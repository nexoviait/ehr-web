/**
 * Front-view body figure (viewBox 0 0 300 620). The patient faces the viewer, so the
 * patient's RIGHT side is drawn on the viewer's LEFT (x < 150) — standard anatomical view.
 *
 * Every interactive shape is keyed by a body-part key from the API catalogue
 * (GET /api/v1/body-parts). Shapes are simple and schematic on purpose: recognisable
 * at phone size, easy to click, and easy to highlight.
 */
import type { ReactElement, SVGProps } from "react";

type ShapeProps = SVGProps<SVGElement>;

export interface PartShape {
  key: string;
  layer: "bone" | "organ";
  /** Natural colour when the part has no records. */
  color: string;
  render: (props: ShapeProps) => ReactElement;
}

/** A bone segment from (x1,y1) to (x2,y2) drawn as a rotated rounded rectangle. */
function segment(x1: number, y1: number, x2: number, y2: number, w: number) {
  const length = Math.hypot(x2 - x1, y2 - y1);
  const angle = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI - 90;
  const cx = (x1 + x2) / 2;
  const cy = (y1 + y2) / 2;
  return (props: ShapeProps) => (
    <rect
      {...(props as SVGProps<SVGRectElement>)}
      x={cx - w / 2}
      y={cy - length / 2}
      width={w}
      height={length}
      rx={w / 2}
      transform={`rotate(${angle} ${cx} ${cy})`}
    />
  );
}

const path = (d: string) => (props: ShapeProps) => <path {...(props as SVGProps<SVGPathElement>)} d={d} />;
const ellipse = (cx: number, cy: number, rx: number, ry: number, rotate = 0) => (props: ShapeProps) => (
  <ellipse {...(props as SVGProps<SVGEllipseElement>)} cx={cx} cy={cy} rx={rx} ry={ry} transform={rotate ? `rotate(${rotate} ${cx} ${cy})` : undefined} />
);
const circle = (cx: number, cy: number, r: number) => (props: ShapeProps) => <circle {...(props as SVGProps<SVGCircleElement>)} cx={cx} cy={cy} r={r} />;

const BONE = "#ece5d6";

/**
 * Natural colours are soft and desaturated on purpose so that a part highlighted in the
 * primary red ("has records") stands out clearly. Drawn in order: later shapes sit on top.
 */
export const shapes: PartShape[] = [
  // ------------------------------------------------------------------ Bones
  { key: "skull", layer: "bone", color: BONE, render: ellipse(150, 50, 33, 39) },
  { key: "mandible", layer: "bone", color: BONE, render: path("M124 72 Q127 98 150 102 Q173 98 176 72 Q167 88 150 90 Q133 88 124 72 Z") },
  { key: "cervical_spine", layer: "bone", color: BONE, render: segment(150, 104, 150, 132, 12) },
  { key: "scapula_right", layer: "bone", color: BONE, render: path("M90 134 L114 138 L104 186 Z") },
  { key: "scapula_left", layer: "bone", color: BONE, render: path("M210 134 L186 138 L196 186 Z") },
  { key: "ribs", layer: "bone", color: BONE, render: path("M150 138 C120 138 104 150 102 178 C100 206 108 228 116 240 L184 240 C192 228 200 206 198 178 C196 150 180 138 150 138 Z") },
  { key: "thoracic_spine", layer: "bone", color: BONE, render: segment(150, 140, 150, 240, 10) },
  { key: "sternum", layer: "bone", color: BONE, render: segment(150, 142, 150, 202, 11) },
  { key: "clavicle_right", layer: "bone", color: BONE, render: segment(146, 134, 96, 128, 8) },
  { key: "clavicle_left", layer: "bone", color: BONE, render: segment(154, 134, 204, 128, 8) },
  { key: "lumbar_spine", layer: "bone", color: BONE, render: segment(150, 244, 150, 292, 12) },
  { key: "pelvis", layer: "bone", color: BONE, render: path("M150 298 C128 286 104 290 100 306 C98 322 112 336 128 340 L140 330 L150 334 L160 330 L172 340 C188 336 202 322 200 306 C196 290 172 286 150 298 Z") },
  { key: "sacrum_coccyx", layer: "bone", color: BONE, render: path("M140 296 L160 296 L150 330 Z") },
  { key: "hip_right", layer: "bone", color: BONE, render: circle(120, 336, 9) },
  { key: "hip_left", layer: "bone", color: BONE, render: circle(180, 336, 9) },
  { key: "humerus_right", layer: "bone", color: BONE, render: segment(96, 142, 86, 236, 13) },
  { key: "humerus_left", layer: "bone", color: BONE, render: segment(204, 142, 214, 236, 13) },
  { key: "forearm_right", layer: "bone", color: BONE, render: segment(85, 244, 77, 328, 12) },
  { key: "forearm_left", layer: "bone", color: BONE, render: segment(215, 244, 223, 328, 12) },
  { key: "hand_right", layer: "bone", color: BONE, render: path("M66 334 Q76 330 86 334 L88 360 Q82 372 74 372 Q66 370 64 360 Z") },
  { key: "hand_left", layer: "bone", color: BONE, render: path("M234 334 Q224 330 214 334 L212 360 Q218 372 226 372 Q234 370 236 360 Z") },
  { key: "femur_right", layer: "bone", color: BONE, render: segment(122, 346, 131, 454, 15) },
  { key: "femur_left", layer: "bone", color: BONE, render: segment(178, 346, 169, 454, 15) },
  { key: "knee_right", layer: "bone", color: BONE, render: circle(132, 466, 9) },
  { key: "knee_left", layer: "bone", color: BONE, render: circle(168, 466, 9) },
  { key: "lower_leg_right", layer: "bone", color: BONE, render: segment(133, 478, 136, 576, 12) },
  { key: "lower_leg_left", layer: "bone", color: BONE, render: segment(167, 478, 164, 576, 12) },
  { key: "foot_right", layer: "bone", color: BONE, render: ellipse(129, 594, 16, 8) },
  { key: "foot_left", layer: "bone", color: BONE, render: ellipse(171, 594, 16, 8) },

  // ------------------------------------------------------------------ Organs
  { key: "brain", layer: "organ", color: "#ddd3ea", render: ellipse(150, 36, 27, 21) },
  { key: "eyes", layer: "organ", color: "#bcd4ea", render: path("M131 52 a6 4 0 1 0 12 0 a6 4 0 1 0 -12 0 M157 52 a6 4 0 1 0 12 0 a6 4 0 1 0 -12 0") },
  { key: "thyroid", layer: "organ", color: "#d6cbe8", render: path("M138 118 a6 5 0 1 0 12 0 a6 5 0 1 0 -12 0 M150 118 a6 5 0 1 0 12 0 a6 5 0 1 0 -12 0") },
  { key: "lung_right", layer: "organ", color: "#c7dcea", render: path("M145 148 C127 146 112 160 110 186 C108 208 112 224 122 228 C134 230 142 222 144 208 Z") },
  { key: "lung_left", layer: "organ", color: "#c7dcea", render: path("M155 148 C173 146 188 160 190 186 C192 208 188 224 178 228 C168 230 162 224 160 214 Z") },
  { key: "heart", layer: "organ", color: "#e7cfcf", render: ellipse(158, 200, 14, 18, -25) },
  { key: "liver", layer: "organ", color: "#d9c6ad", render: path("M106 232 C128 224 160 226 172 234 C170 250 150 262 124 262 C112 258 104 246 106 232 Z") },
  { key: "gallbladder", layer: "organ", color: "#c8dcbb", render: ellipse(138, 260, 5, 7) },
  { key: "stomach", layer: "organ", color: "#eed9bf", render: path("M170 234 C188 230 200 242 196 260 C192 274 174 278 162 270 C172 262 178 252 170 234 Z") },
  { key: "spleen", layer: "organ", color: "#d6c9e2", render: ellipse(201, 244, 6, 12) },
  { key: "kidney_right", layer: "organ", color: "#e3cdd0", render: ellipse(122, 274, 8, 12) },
  { key: "kidney_left", layer: "organ", color: "#e3cdd0", render: ellipse(178, 274, 8, 12) },
  { key: "pancreas", layer: "organ", color: "#efe3b6", render: path("M140 268 C150 262 166 262 172 266 C172 272 162 276 150 276 C144 276 138 274 140 268 Z") },
  { key: "large_intestine", layer: "organ", color: "#e2d4c2", render: path("M112 282 Q112 278 116 278 H184 Q188 278 188 282 V332 H174 V292 H126 V332 H112 Z") },
  { key: "small_intestine", layer: "organ", color: "#f0e6d4", render: ellipse(150, 304, 22, 13) },
  { key: "urinary_bladder", layer: "organ", color: "#eee6bd", render: ellipse(150, 326, 11, 7) },
  { key: "reproductive_organs", layer: "organ", color: "#ecd6e0", render: ellipse(150, 344, 10, 6) },
];

/** Soft body outline behind the parts, for orientation only (not interactive). */
export function Silhouette() {
  const limb = (x1: number, y1: number, x2: number, y2: number, w: number) => (
    <line x1={x1} y1={y1} x2={x2} y2={y2} strokeWidth={w} strokeLinecap="round" />
  );
  return (
    <g className="fill-muted stroke-muted" aria-hidden="true">
      <ellipse cx={150} cy={52} rx={42} ry={50} />
      <path d="M150 112 C110 112 84 124 84 150 L90 250 L102 344 L198 344 L210 250 L216 150 C216 124 190 112 150 112 Z" />
      {limb(92, 140, 80, 330, 30)}
      {limb(208, 140, 220, 330, 30)}
      {limb(128, 340, 134, 590, 36)}
      {limb(172, 340, 166, 590, 36)}
    </g>
  );
}

/** Thin rib lines drawn over the ribcage shape (decorative). */
export function RibLines() {
  const ys = [154, 168, 182, 196, 210, 224];
  return (
    <g fill="none" stroke="#c9bfa8" strokeWidth={1.2} pointerEvents="none" aria-hidden="true">
      {ys.map((y) => (
        <path key={y} d={`M145 ${y} Q124 ${y - 4} ${108 + (y - 154) / 14} ${y + 8} M155 ${y} Q176 ${y - 4} ${192 - (y - 154) / 14} ${y + 8}`} />
      ))}
    </g>
  );
}
