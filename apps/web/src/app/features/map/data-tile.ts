/**
 * Az adatcsempék közös GLSL-mintavétele (index, zivatar).
 *
 * A csempe 257 × 257 mintás, és az i. minta a csempe i/256 pontjában van (sarokmintavétel), így a
 * szomszédos csempék széle közös. A bilineáris interpolációt kézzel végezzük, hogy a nodata
 * (tenger) ne keveredjen bele az értékekbe: a hiányzó mintákat kihagyjuk, a súlyt újranormáljuk,
 * és a pont csak akkor látszik, ha a súly legalább fele érvényes (a partvonal így a cellák között
 * félúton fut).
 */
export const DATA_TILE_GLSL = /* glsl */ `\
// (érték, érvényes súly) a csempe uv pontjában
vec2 dataTile_sample(sampler2D image, vec2 uv, float nodata) {
  vec2 p = clamp(uv, 0.0, 1.0) * 256.0;
  vec2 cell = min(floor(p), vec2(255.0));
  vec2 f = p - cell;
  ivec2 i = ivec2(cell);
  float sum = 0.0;
  float weight = 0.0;
  for (int dy = 0; dy <= 1; dy++) {
    for (int dx = 0; dx <= 1; dx++) {
      float raw = floor(texelFetch(image, i + ivec2(dx, dy), 0).r * 255.0 + 0.5);
      float w = (dx == 0 ? 1.0 - f.x : f.x) * (dy == 0 ? 1.0 - f.y : f.y);
      if (raw != nodata) {
        sum += raw * w;
        weight += w;
      }
    }
  }
  return vec2(weight > 0.0 ? sum / weight : 0.0, weight);
}

// két kocka mintáinak keverése: ha az egyikben nincs érték, a másiké (x: nyers érték, y: lefedettség)
vec2 dataTile_blend(vec2 a, vec2 b, float amount) {
  float wa = step(0.5, a.y);
  float wb = step(0.5, b.y);
  float raw = mix(wa > 0.0 ? a.x : b.x, wb > 0.0 ? b.x : a.x, amount);
  return vec2(raw, mix(wa, wb, amount));
}
`;

const SIZE = 257;

/** Csupa nodata (255) csempe, ahol a két kocka egyikének nincs csempéje. */
export function emptyTile(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, SIZE, SIZE);
  }
  return canvas;
}
