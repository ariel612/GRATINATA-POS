import { $ } from '../core/utils';

/** Borradores del formulario "Nuevo pedido" por tipo, para no perderlos al re-renderizar. */
export const DRAFT: Record<string, Record<string, string>> = {};
export const newForm = (): HTMLFormElement | null => $<HTMLFormElement>('#R form[data-form=new]');
export function saveDraft() {
  const f = newForm();
  if (!f || f.dataset.done) return;
  const v: Record<string, string> = {};
  for (const el of f.elements as unknown as HTMLInputElement[]) if (el.name) v[el.name] = el.value;
  DRAFT[f.dataset.type as string] = v;
}
export function restoreDraft() {
  const f = newForm();
  const v = f && DRAFT[f.dataset.type as string];
  if (!f || !v) return;
  for (const el of f.elements as unknown as HTMLInputElement[])
    if (el.name && v[el.name] !== undefined) el.value = v[el.name];
}
export function dropDraft(type: string): void {
  const f = newForm();
  if (f && f.dataset.type === type) f.dataset.done = '1';
  delete DRAFT[type];
}
