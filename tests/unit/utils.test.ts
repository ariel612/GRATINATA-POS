import { describe, expect, it, vi } from 'vitest';
import {
  arr,
  clean,
  parseCLP,
  dayStr,
  dtStr,
  errMsg,
  esc,
  money,
  sha,
  timeStr,
  wait,
  withTO,
} from '../../src/core/utils';

describe('utils', () => {
  it('esc escapa HTML', () => {
    expect(esc(`<a href="x">'&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
    expect(esc(null)).toBe('');
  });
  it('money en formato chileno', () => {
    expect(money(45470)).toBe('$45.470');
    expect(money(null)).toBe('$0');
    expect(money(10.6)).toBe('$11');
  });
  it('fechas en zona America/Santiago', () => {
    const ts = Date.parse('2026-12-28T01:30:00Z'); // 22:30 del 27 en Chile (UTC-3)
    expect(dayStr(ts)).toBe('2026-12-27');
    expect(timeStr(ts)).toMatch(/10:30/);
    expect(dtStr(ts)).toBe('27/12/26 22:30:00');
    expect(dtStr(null)).toBe('—');
    expect(timeStr('x')).toBe('—');
  });
  it('arr acepta arreglo, objeto (RTDB) o nada', () => {
    expect(arr([1, 2])).toEqual([1, 2]);
    expect(arr({ a: 1, b: 2 })).toEqual([1, 2]);
    expect(arr(null)).toEqual([]);
  });
  it('clean quita undefined (RTDB no lo acepta)', () => {
    expect(clean({ a: 1, b: undefined })).toEqual({ a: 1 });
    expect(clean(undefined)).toBeNull();
  });
  it('errMsg prefiere code, luego message', () => {
    expect(errMsg({ code: 'PERMISSION_DENIED', message: 'x' })).toBe('PERMISSION_DENIED');
    expect(errMsg(new Error('boom'))).toBe('boom');
    expect(errMsg('raw')).toBe('raw');
  });
  it('withTO rechaza si la promesa tarda más que el límite', async () => {
    vi.useFakeTimers();
    const slow = withTO(new Promise(() => {}), 1000);
    vi.advanceTimersByTime(1001);
    await expect(slow).rejects.toThrow();
    const fast = withTO(Promise.resolve(5), 1000);
    await expect(fast).resolves.toBe(5);
    const w = wait(10, 'ok');
    vi.advanceTimersByTime(10);
    await expect(w).resolves.toBe('ok');
    vi.useRealTimers();
  });
  it('sha = sha256 hex (hash del PIN: sha(pin + ":" + userId))', async () => {
    expect(await sha('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
  it('parseCLP: solo montos positivos en pesos (QA #6 y #7)', () => {
    expect(parseCLP('5000')).toBe(5000);
    expect(parseCLP('5.000')).toBe(5000);
    expect(parseCLP(' $ 1.234.567 ')).toBe(1234567);
    expect(parseCLP('0')).toBe(0);
    expect(parseCLP(7500)).toBe(7500);
    expect(parseCLP('-5000')).toBeNaN();
    expect(parseCLP('')).toBeNaN();
    expect(parseCLP('   ')).toBeNaN();
    expect(parseCLP('12abc')).toBeNaN();
    expect(parseCLP('1,5')).toBeNaN();
    expect(parseCLP(null)).toBeNaN();
  });
});
