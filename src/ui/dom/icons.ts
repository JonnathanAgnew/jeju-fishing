// Small inline SVG icons shared by the Harbor's DOM panels.
const NS = 'http://www.w3.org/2000/svg';
function svg(viewBox: string, path: string): SVGSVGElement {
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', viewBox);
  s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', path);
  p.setAttribute('fill', 'currentColor');
  s.append(p);
  return s;
}
export const lockIcon = () => svg('0 0 16 16', 'M4.5 7V5.2a3.5 3.5 0 0 1 7 0V7h.6c.6 0 1 .4 1 1v5.5c0 .6-.4 1-1 1H3.9c-.6 0-1-.4-1-1V8c0-.6.4-1 1-1h.6Zm1.6 0h3.8V5.2a1.9 1.9 0 0 0-3.8 0V7Z');
export const coinIcon = () => svg('0 0 16 16', 'M8 1.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13Zm0 2a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9Zm.7 1.6v.8c.8.1 1.4.6 1.6 1.3l-1.2.4c-.1-.4-.5-.6-1-.6-.6 0-.9.3-.9.6 0 .4.4.5 1.2.7 1.1.3 2 .7 2 1.8 0 .9-.6 1.5-1.7 1.7v.8H7.4v-.8c-.9-.2-1.6-.7-1.8-1.6l1.3-.4c.1.5.6.9 1.2.9.6 0 1-.3 1-.7 0-.4-.4-.5-1.2-.7-1-.3-1.9-.6-1.9-1.8 0-.8.6-1.4 1.5-1.6v-.8h1.2Z');
export const checkIcon = () => svg('0 0 16 16', 'M6.4 11.6 2.8 8l1.1-1.1 2.5 2.5 5.7-5.7 1.1 1.1-6.8 6.8Z');
/** A cat treat: a little fish biscuit. */
export const treatIcon = () => svg('0 0 16 16', 'M1.5 4.5 4.6 7c1.3-1.8 3.2-2.8 5.2-2.8 2.2 0 3.9 1.3 4.9 3.8-1 2.5-2.7 3.8-4.9 3.8-2 0-3.9-1-5.2-2.8l-3.1 2.5c.5-2.3.5-4.7 0-7Zm9.3 2a.9.9 0 1 0 0 1.8.9.9 0 0 0 0-1.8Z');
/** A laser pen and its dot. */
export const laserIcon = () => svg('0 0 16 16', 'M9.3 1.5 14.5 6.7 11 10.2 5.8 5 9.3 1.5ZM5 5.8l5.2 5.2-1.2 1.2L3.8 7 5 5.8ZM3 11.5a1.7 1.7 0 1 1 0 3.4 1.7 1.7 0 0 1 0-3.4Z');
