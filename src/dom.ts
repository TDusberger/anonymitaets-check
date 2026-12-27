export const hole = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;

type Attribute = Record<string, string | boolean | ((e: Event) => void)>;
/** Element mit Attributen („onclick“ usw. als Funktion) und Inhalt. Text wird nur als Text eingesetzt. */
export function el<K extends keyof HTMLElementTagNameMap>(name: K, attribute: Attribute = {}, ...inhalt: (Node | string | null)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(name);
  for (const [k, v] of Object.entries(attribute)) {
    if (typeof v === "function") e.addEventListener(k.slice(2), v);
    else if (typeof v === "string") e.setAttribute(k, v);
    else if (v) e.setAttribute(k, "");
  }
  e.append(...inhalt.filter((x) => x !== null));
  return e;
}
