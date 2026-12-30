/**
 * Tipos del modelo de datos. Describen el contrato con Firebase RTDB y localStorage:
 * NO renombrar campos (los datos existentes en producción usan estos nombres).
 */

export type Role = 'admin' | 'caja' | 'cocina';
export type OrderType = 'mostrador' | 'mesa' | 'delivery';
export type OrderStatus = 'en_curso' | 'pagando' | 'cerrada';
export type DeliveryStatus = 'prep' | 'enviado' | 'entregado';
export type Dict<T> = Record<string, T>;

export interface User {
  id: string;
  name: string;
  role: Role;
  /** sha256(pin + ':' + id) */
  h: string;
}
export type SessionUser = Pick<User, 'id' | 'name' | 'role'>;

export interface MenuItem {
  id: number;
  cat: string;
  name: string;
  price: number;
  out: boolean;
  fav: boolean;
}

export interface ModOption {
  n: string;
  p: number;
}
export interface ModGroup {
  id: string;
  name: string;
  cats: string[];
  items: ModOption[];
}

export interface Table {
  id: string;
  label: string;
  shape: 'round' | 'sq' | string;
  zone: string;
  x: number;
  y: number;
}

export interface Zone {
  id: string;
  name: string;
  fee: number;
}

export interface Rider {
  id: string;
  name: string;
  phone?: string;
}

/** Lista de precios (promoción): % de descuento en ciertas categorías (vacío = todas). */
export interface Promo {
  id: string;
  name: string;
  pct: number;
  cats: string[];
}

/** Equipo que imprime todo lo que llega (PC del local con la impresora). */
export interface Station {
  /** código del equipo (deviceTag) */
  dev: string;
  name: string;
  /** desde cuándo es estación: no imprime comandas anteriores */
  ts: number;
}

export interface Cfg {
  menu: MenuItem[];
  users: User[];
  tables: Table[];
  mods: ModGroup[];
  riders: Rider[];
  zones: Zone[];
  promos?: Promo[];
  station?: Station | null;
}

export interface Extra {
  n: string;
  p: number;
}

export interface Item {
  pid?: number;
  name: string;
  price: number;
  qty: number;
  note?: string;
  ext?: Extra[];
  sent?: boolean;
  canceled?: boolean;
  reason?: string;
  cby?: string;
  /** clave de la parte (pago parcial) que pagó este ítem */
  paid?: string;
  ts: number;
  by?: string;
}
/** Ítem con su clave (`ik`) dentro de `orders/<k>/items`. */
export type ItemK = Item & { ik: string };

export interface Pay {
  m: string;
  a: number;
}

export interface Part {
  ts: number;
  amount: number;
  tip: number;
  pays: Pay[];
  change: number;
  kind: 'items' | 'eq';
  by: string;
  desc: string;
}
export type PartK = Part & { pk: string };

export interface Client {
  name?: string;
  phone?: string;
  street?: string;
  number?: string;
  apt?: string;
  hood?: string;
  zone?: string;
  fee?: number | string;
}

/** Una de las direcciones guardadas de un cliente (casa, trabajo…). */
export interface Address {
  label?: string;
  street: string;
  number?: string;
  apt?: string;
  hood?: string;
  zone?: string;
  fee?: number | string;
  /** último pedido a esta dirección (ms) */
  last?: number;
}

/** Cliente frecuente guardado en customers/{p+últimos 9 dígitos}. */
export interface Customer extends Client {
  /** hasta 3; los campos sueltos (street, number…) son los de la última usada */
  addresses?: Address[];
  /** número de pedidos */
  n?: number;
  /** último pedido (ms) */
  last?: number;
}

export interface Order {
  num: number | string;
  ts: number;
  type: OrderType;
  status: OrderStatus;
  user: string;
  uid?: string;
  items: Dict<Item>;
  disc: number;
  fee: number;
  mesa?: string;
  people?: number;
  note?: string;
  client?: Client;
  /** nombre de la zona de envío (null si no es delivery: RTDB no acepta undefined) */
  zone?: string | null;
  rider?: string | null;
  dstatus?: DeliveryStatus;
  parts?: Dict<Part>;
  splitN?: number;
  pays?: Pay[];
  change?: number;
  tip?: number;
  total?: number;
  closedTs?: number;
  closedBy?: string;
  void?: boolean;
  voidBy?: string;
  voidTs?: number;
  /** cuándo pidió la cuenta (estado Pagando) */
  payTs?: number | null;
  /** lista de precios aplicada */
  promo?: Promo | null;
  /** clave en pedidos_web/ si vino de la página web */
  web?: string | null;
}
export type OrderK = Order & { k: string };

export interface TicketItem {
  /** clave del ítem en la orden (comandas creadas antes de esta versión no la tienen) */
  ik?: string;
  qty: number;
  name: string;
  note: string;
  ext: string[];
  /** el ítem se canceló después de enviarse: cocina lo ve tachado */
  canceled?: boolean;
  /** motivo de la cancelación (para el aviso impreso) */
  reason?: string;
}
/** Documento que la estación de impresión debe imprimir (no es una comanda de cocina). */
export type DocType = 'pre' | 'rec' | 'part' | 'cmd';
export interface Ticket {
  /** clave de la orden */
  ok: string;
  num: number | string;
  where: string;
  people: number | null;
  ts: number;
  status: 'nuevo' | 'preparando' | 'listo' | 'entregado';
  by: string;
  note: string;
  items: TicketItem[];
  /** sin kind = comanda de cocina; 'void' = aviso de anulación; 'doc' = precuenta/ticket/pago parcial */
  kind?: 'void' | 'doc';
  /** ms en que se imprimió (0 = pendiente para la estación de impresión) */
  printed?: number;
  dt?: DocType;
  /** comanda vuelta a imprimir: se marca para que cocina no la prepare dos veces */
  reprint?: boolean;
  /** pago parcial a imprimir (dt = 'part') */
  rec?: Partial<Part> & Pick<Part, 'amount'>;
  n?: number;
}

/** Escritura multi-ruta: { 'orders/abc/status': 'cerrada', ... } */
export type Writes = Dict<unknown>;

/** Producto de un pedido hecho en la página web (pedidos_web/{id}/items). */
export interface WebItem {
  /** id del producto en el menú del POS (cfg7/menu); si falta, se busca por nombre */
  pid?: number | null;
  name: string;
  qty: number;
  note?: string;
  /** nombres de adicionales elegidos (el precio lo pone el POS) */
  ext?: string[];
}
/** Pedido hecho en la página web: lo escribe la función de Vercel, el POS lo acepta o rechaza. */
export interface WebOrder {
  ts: number;
  status: 'nuevo' | 'aceptado' | 'rechazado';
  tipo: 'delivery' | 'retiro';
  cliente: Client & { ref?: string };
  /** nombre de la zona según el cotizador de la web */
  zona?: string | null;
  /** costo de envío que vio el cliente (se usa solo si la zona no existe en el POS) */
  envio?: number | null;
  items: WebItem[] | Dict<WebItem>;
  /** total que vio el cliente (solo referencia: el POS calcula con sus precios) */
  total?: number | null;
  pago?: string | null;
  /** ms de la hora pedida; null = lo antes posible */
  programado?: number | null;
  cupon?: { code: string; pct?: number; desc?: string } | null;
  nota?: string | null;
  // gestión en el POS
  by?: string;
  ats?: number;
  /** clave del pedido creado al aceptarlo */
  ok?: string;
  motivo?: string;
}
