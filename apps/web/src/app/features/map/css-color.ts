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
