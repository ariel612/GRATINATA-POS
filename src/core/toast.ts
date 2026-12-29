import { $ } from './utils';

let timer: ReturnType<typeof setTimeout> | undefined;
export function toast(m: string, ms = 2300): void {
  const t = $<HTMLElement>('#toast');
  t.textContent = m;
  t.style.display = 'block';
  clearTimeout(timer);
  timer = setTimeout(() => (t.style.display = 'none'), ms);
}
