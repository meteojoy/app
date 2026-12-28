/**
 * Egy design token színe feloldva, a MapLibre-nek: a `light-dark()` a nyers egyedi tulajdonságban még
 * nincs kiértékelve, ezért egy próbaelem számolt színét olvassuk ki.
 */
export const cssColor = (token: string): string => resolveColor(`var(${token})`);

/** Bármilyen CSS-szín feloldva (pl. az `indexColor` keveréke), ahogy a vászon is érti. */
export function resolveColor(color: string): string {
  const probe = document.createElement('span');
  probe.style.color = color;
  document.body.append(probe);
  const resolved = getComputedStyle(probe).color;
  probe.remove();
  return resolved;
}

/** Ugyanaz a shadernek: 0–1 közötti sRGB-összetevők. */
export function cssRgb(token: string): [number, number, number] {
  const [r = 0, g = 0, b = 0] = (cssColor(token).match(/[\d.]+/g) ?? []).map(Number);
  return [r / 255, g / 255, b / 255];
}
