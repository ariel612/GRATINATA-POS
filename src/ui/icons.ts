export const ICONS: Record<string, string> = {
  rest: '<path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M16 3c-2 1-3 4-3 8h3v10M16 3v18"/>',
  cocina: '<path d="M6 14a4 4 0 0 1-.5-7.9A5 5 0 0 1 12 3a5 5 0 0 1 6.5 3.1A4 4 0 0 1 18 14v6H6z M6 17h12"/>',
  ventas: '<path d="M4 20h16M6 20v-5M10 20v-9M14 20v-7M18 20V6M5 11l5-4 4 3 5-6"/>',
  productos: '<path d="M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8"/>',
  usuarios: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
};
export const svg = (k: string): string => `<svg viewBox="0 0 24 24">${ICONS[k]}</svg>`;
