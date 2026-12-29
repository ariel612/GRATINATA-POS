import { register } from './actions';
import { handlers as login } from '../features/login/handlers';
import { handlers as nav } from '../features/nav/handlers';
import { handlers as orders } from '../features/orders/handlers';
import { handlers as mesas } from '../features/mesas/handlers';
import { handlers as catalog } from '../features/catalog/handlers';
import { handlers as clientes } from '../features/clientes/handlers';
import { handlers as productos } from '../features/productos/handlers';
import { handlers as extras } from '../features/extras/handlers';
import { handlers as split } from '../features/split/handlers';
import { handlers as cobro } from '../features/cobro/handlers';
import { handlers as cocina } from '../features/cocina/handlers';
import { handlers as ventas } from '../features/ventas/handlers';
import { handlers as fudo } from '../features/fudo/handlers';
import { handlers as usuarios } from '../features/usuarios/handlers';
import { handlers as web } from '../features/web/handlers';

/** Registro de todas las acciones data-act de la app. */

for (const hs of [
  login,
  nav,
  orders,
  mesas,
  catalog,
  clientes,
  productos,
  extras,
  split,
  cobro,
  cocina,
  ventas,
  fudo,
  usuarios,
  web,
])
  register(hs);
