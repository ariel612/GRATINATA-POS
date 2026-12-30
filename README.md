# Gratinata POS

Punto de venta del restaurante Gratinata: mostrador, delivery, mesas, cocina (KDS), ventas y cierre del día,
productos y usuarios. Funciona con **Firebase Realtime Database** y, si no hay conexión, en **modo local**
(localStorage + cola de cambios que se suben al volver internet).

> La versión anterior (un único `index.html`) ya no se publica; queda en `tests/legacy/` solo para las pruebas.
> Ver [docs/MIGRATION.md](docs/MIGRATION.md).

## Requisitos

- Node.js 22 o superior

## Uso

```bash
npm install
npm run dev:offline   # http://127.0.0.1:5173/GRATINATA-POS/ — modo local, NO toca Firebase
npm run dev           # igual, pero conectado al Firebase real (¡datos de producción!)
npm run build         # chequeo de tipos + build en dist/
npm run preview       # sirve dist/ en http://127.0.0.1:4173/GRATINATA-POS/
```

PIN de prueba en modo local: el de los usuarios por defecto (`src/config/defaults.ts`).

## Calidad

```bash
npm run lint && npx prettier --check .   # ESLint + Prettier
npm run typecheck                        # TypeScript estricto (app + service worker)
npm test                                 # Vitest: lógica de dominio
npm run coverage                         # con cobertura mínima (80 % líneas/funciones)
npm run e2e                              # Playwright: legacy vs. app nueva
```

Los tests e2e **bloquean todo host que no sea 127.0.0.1** y compilan con `VITE_FORCE_LOCAL=1`: nunca se
conectan a la base de producción. Corren dos proyectos:

- **legacy**: el `index.html` original (`tests/legacy/`). Es la referencia de comportamiento y genera las capturas.
- **app**: la versión modular. Tiene que comportarse y verse igual, salvo en los bugs corregidos
  (`tests/e2e/known-bugs.spec.ts`).

`npm run e2e:update` regenera las capturas de referencia desde legacy.

## Estructura

```
index.html            shell mínimo (#app, #modal, #toast, #ticket) que carga src/main.ts
tests/legacy/         versión anterior (solo pruebas, no se publica)
src/
  main.ts             arranque: config/usuario guardados, Firebase, listeners de datos y eventos
  styles/             CSS (mismo orden que el <style> original)
  config/             config de Firebase, menú y valores por defecto
  core/               tipos del modelo de datos, estado global S, utilidades, toast
  data/               fachada DB (Firebase o local), modo offline (outbox/caché), carga de Firebase
  domain/             lógica pura y testeada: totales, pagos, estadísticas, permisos, búsqueda, PIN
  features/<f>/       una carpeta por pantalla: HTML (template strings con esc()) y handlers data-act
  ui/                 render, modal, impresión, registro de acciones y formularios
  sw/                 service worker (offline)
tests/unit/           Vitest
tests/e2e/            Playwright
tools/                codemods de una sola vez usados en la migración
docs/                 QA, migración, seguridad
```

### Cómo funciona la UI

- El estado vive en `S` (`src/core/state.ts`). `render()` regenera el HTML a partir del estado; `softRender()` evita
  pisar lo que el usuario está escribiendo.
- Los botones llevan `data-act="nombre"`. Un listener global llama a `act()`, que despacha al handler registrado por
  cada feature (`src/features/*/handlers.ts`, registrados en `src/ui/handlers.ts`).
- Todo texto que viene de datos se escapa con `esc()` antes de ir al HTML.

## Deploy

`.github/workflows/pages.yml` compila y publica `dist/` en GitHub Pages en cada push a `main`.
**Requisito:** en _Settings → Pages → Build and deployment_, poner **Source: GitHub Actions**.

`.github/workflows/ci.yml` corre lint, tipos, tests unitarios y e2e en cada PR.

## Seguridad

Ver [docs/SECURITY.md](docs/SECURITY.md) (reglas de Firebase y login).
