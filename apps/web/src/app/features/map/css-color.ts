/**
 * Egy design token színe feloldva, a MapLibre-nek: a `light-dark()` a nyers egyedi tulajdonságban még
 * nincs kiértékelve, ezért egy próbaelem számolt színét olvassuk ki.
 */
export function cssColor(token: string): string {
  const probe = document.createElement('span');
  probe.style.color = `var(${token})`;
  document.body.append(probe);
  const color = getComputedStyle(probe).color;
  probe.remove();
  return color;
}

/** Ugyanaz a shadernek: 0–1 közötti sRGB-összetevők. */
export function cssRgb(token: string): [number, number, number] {
  const [r = 0, g = 0, b = 0] = (cssColor(token).match(/[\d.]+/g) ?? []).map(Number);
  return [r / 255, g / 255, b / 255];
}
