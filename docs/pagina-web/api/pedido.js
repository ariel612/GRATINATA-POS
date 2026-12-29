/**
 * Función de Vercel para el repo PAGINAWEB (copiar a /api/pedido.js de ese repo).
 * Recibe el pedido de gratinata.cl y lo deja en Firebase (pedidos_web/), donde lo ve el POS.
 *
 * NO está publicada todavía. Para activarla ver docs/PEDIDOS_WEB.md, paso a paso.
 *
 * Variables de entorno en Vercel (Settings → Environment Variables):
 *   FIREBASE_SERVICE_ACCOUNT  JSON completo de la cuenta de servicio de Firebase (secreto)
 *   FIREBASE_DB_URL           https://gratinata-pos-default-rtdb.firebaseio.com
 *   PEDIDOS_PATH              opcional: "practica/pedidos_web" para ensayar con el modo práctica
 *
 * Dependencia: npm install firebase-admin
 */
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getDatabase } from 'firebase-admin/database';

const MAX_ITEMS = 40;
const MAX_QTY = 20;
const str = (v, max = 120) =>
  String(v ?? '')
    .trim()
    .slice(0, max);

function db() {
  if (!getApps().length)
    initializeApp({
      credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)),
      databaseURL: process.env.FIREBASE_DB_URL,
    });
  return getDatabase();
}

/** Revisa y limpia lo que manda el navegador. Devuelve [pedido, null] o [null, error]. */
export function clean(b) {
  if (!b || typeof b !== 'object') return [null, 'Pedido vacío'];
  const tipo = b.tipo === 'delivery' ? 'delivery' : b.tipo === 'retiro' ? 'retiro' : null;
  if (!tipo) return [null, 'Falta retiro o delivery'];
  const c = b.cliente || {};
  const name = str(c.name, 60);
  const phone = str(c.phone, 20);
  if (!name) return [null, 'Falta el nombre'];
  if (phone.replace(/\D/g, '').length < 8) return [null, 'Teléfono inválido'];
  if (tipo === 'delivery' && !str(c.street)) return [null, 'Falta la dirección'];
  const items = (Array.isArray(b.items) ? b.items : [])
    .slice(0, MAX_ITEMS)
    .map((i) => ({
      pid: Number.isFinite(+i.pid) ? +i.pid : null,
      name: str(i.name, 80),
      qty: Math.min(MAX_QTY, Math.max(1, Math.round(+i.qty || 0))),
      note: str(i.note, 120),
      ext: (Array.isArray(i.ext) ? i.ext : []).slice(0, 10).map((e) => str(e, 60)),
    }))
    .filter((i) => i.name);
  if (!items.length) return [null, 'El pedido no tiene productos'];
  const prog = +b.programado || null;
  const w = {
    ts: Date.now(),
    status: 'nuevo',
    tipo,
    cliente: {
      name,
      phone,
      street: str(c.street, 80),
      number: str(c.number, 20),
      apt: str(c.apt, 20),
      hood: str(c.hood, 60),
      ref: str(c.ref, 120),
    },
    zona: tipo === 'delivery' ? str(b.zona, 60) || null : null,
    envio: tipo === 'delivery' ? Math.max(0, Math.round(+b.envio || 0)) : 0,
    items,
    total: Number.isFinite(+b.total) ? Math.round(+b.total) : null,
    pago: str(b.pago, 30) || null,
    // solo horas razonables: entre ahora y 7 días más
    programado: prog && prog > Date.now() - 60e3 && prog < Date.now() + 7 * 864e5 ? prog : null,
    cupon:
      b.cupon && b.cupon.code
        ? {
            code: str(b.cupon.code, 30),
            pct: Math.min(100, Math.max(0, +b.cupon.pct || 0)),
            desc: str(b.cupon.desc, 60),
          }
        : null,
    nota: str(b.nota, 300) || null,
    fuente: 'web',
  };
  return [w, null];
}

export default async function handler(req, res) {
  // la página y esta función están en el mismo proyecto de Vercel: no hace falta CORS
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Solo POST' });
  const [w, err] = clean(typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body);
  if (err) return res.status(400).json({ ok: false, error: err });
  try {
    const ref = db()
      .ref(process.env.PEDIDOS_PATH || 'pedidos_web')
      .push();
    await ref.set(w);
    return res.status(200).json({ ok: true, id: ref.key });
  } catch (e) {
    console.error(e);
    // la web debe caer a WhatsApp si esto falla, para no perder el pedido
    return res.status(500).json({ ok: false, error: 'No se pudo guardar el pedido' });
  }
}
