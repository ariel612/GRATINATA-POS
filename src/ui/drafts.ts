import { $ } from '../core/utils';

export const DRAFT = {};
export const newForm = () => $('#R form[data-form=new]');
export function saveDraft() {
  const f = newForm();
  if (!f || f.dataset.done) return;
  const v = {};
  for (const el of f.elements) if (el.name) v[el.name] = el.value;
  DRAFT[f.dataset.type] = v;
}
export function restoreDraft() {
  const f = newForm();
  const v = f && DRAFT[f.dataset.type];
  if (!v) return;
  for (const el of f.elements) if (el.name && v[el.name] !== undefined) el.value = v[el.name];
}
export function dropDraft(type) {
  const f = newForm();
  if (f && f.dataset.type === type) f.dataset.done = '1';
  delete DRAFT[type];
}
