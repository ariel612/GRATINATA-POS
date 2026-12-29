// Codemod: divide src/legacy-app.js en módulos ES/TS.
// - Cada declaración top-level va al módulo indicado en MAP (por nombre).
// - Los `let` top-level pasan a propiedades de RT (src/core/runtime.ts), para poder
//   reasignarlos desde cualquier módulo (las vinculaciones importadas son de solo lectura).
// - Las sentencias con efectos (listeners, DB.listen, init de Firebase…) van a src/main.ts
//   en el orden original.
// - Los imports se calculan resolviendo símbolos con el type checker (respeta sombreado).
const repo = process.argv[2];
const ts = require(repo + '/node_modules/typescript');
const fs = require('fs');
const path = require('path');

const file = process.argv[4]; // copia con 'export {}' para que TS la trate como módulo
const program = ts.createProgram([file], { allowJs: true, checkJs: false, noEmit: true, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext });
const checker = program.getTypeChecker();
const sf = program.getSourceFile(file);

const G = (mod, names) => names.split(/\s+/).filter(Boolean).forEach((n) => (MAP[n] = mod));
const MAP = {};
G('core/utils', '$ esc money TZ dayStr timeStr dtStr arr clean wait withTO sha');
G('core/toast', 'toast');
G('config/menu', 'MENU DEF_MODS');
G('config/defaults', 'DEF_USERS T DEF_TABLES DEF_ZONES CFG');
G('config/firebase', 'FIREBASE_CFG');
G('core/state', 'S V7ST');
G('data/local', 'L lget lset lnotify');
G('data/offline', 'OFF OB CK readJSON keepLocal outbox applyLocal send write flush');
G('data/db', 'DB writeErr deviceTag nextNum trySeed');
G('domain/permissions', 'MODS ROLE modsFor subsFor isAdmin canEdit');
G('features/login/session', 'saveUser logout tryPin');
G('features/login/view', 'loginHTML');
G('ui/icons', 'ICONS svg');
G('domain/orders', 'oItems live extSum unitP lineAmt extTxt extGroups sub disc total open partsOf paidSum remaining ordersArr mesaLabel mesaOrders mesaOrder whereOf');
G('ui/format', 'stPill stCls');
G('domain/customers', 'zoneName riderName phoneWA custKey addr');
G('features/orders/actions', 'createOrder addItems sendComanda');
G('ui/drafts', 'DRAFT newForm saveDraft restoreDraft dropDraft');
G('ui/render', 'softRender status scrollers render safeBody bodyHTML renderList renderPanel');
G('features/rest/lists', 'orderRows mostradorHTML deliveryHTML');
G('features/mesas/view', 'mesasHTML');
G('features/panel/view', 'panelHTML newFormHTML selOrder');
G('ui/modal', 'closeModal modal ask confirmBox');
G('features/catalog/catalog', 'C openCatalog renderCatalog');
G('features/cobro/cobro', 'P due tipCalc dueT openClose renderClose addPay finishClose');
G('features/extras/extras', 'EX openExtras renderExtras saveExtras');
G('features/split/split', 'SP openSplit renderSplit splitGo finishPart');
G('ui/print', 'partHTML TH kitchenHTML receiptHTML printTicket');
G('features/cocina/cocina', 'cocinaHTML beep');
G('domain/stats', 'TL filtered stats');
G('features/ventas/views', 'opt filtersHTML kpis historialHTML ventaPanel rankHTML kvList rankingHTML');
G('features/ventas/export', 'csvOf download');
G('features/ventas/cierre', 'cierreHTML doCierre loadHist cierresHTML');
G('features/fudo/fudo', 'H HT MES hDate hLoad hDefaults hFiltered hStats barsHTML fudoHTML fudoPanel');
G('features/clientes/clientes', 'saveCustomer custSearch fillCustomer waText openWA fallbackCopy newRider');
G('features/productos/productos', 'saveCfg zonesHTML modsHTML productosHTML prodRows saveMenu');
G('features/usuarios/usuarios', 'ridersHTML usuariosHTML saveUsers');
G('features/mesas/editor', 'saveTables editTable addTable');
G('ui/actions', 'act submitForm');

const MAIN = 'main';
const isTop = (decl) => {
  if (!decl) return false;
  if (ts.isFunctionDeclaration(decl)) return decl.parent === sf;
  if (ts.isVariableDeclaration(decl)) return ts.isVariableDeclarationList(decl.parent) && ts.isVariableStatement(decl.parent.parent) && decl.parent.parent.parent === sf;
  return false;
};
const topName = (decl) => decl.name.text;
const isLetDecl = (decl) => ts.isVariableDeclaration(decl) && !(decl.parent.flags & ts.NodeFlags.Const);

// colecciona lets (→ RT)
const RT = []; // [name, initText]
const stmts = [];
for (const st of sf.statements) {
  let names = [];
  if (ts.isVariableStatement(st)) names = st.declarationList.declarations.map((d) => d.name.text);
  else if (ts.isFunctionDeclaration(st)) names = [st.name.text];
  const isLet = ts.isVariableStatement(st) && !(st.declarationList.flags & ts.NodeFlags.Const);
  stmts.push({ st, names, isLet });
}

// Statement con varias declaraciones (`let FB=null;const L=...` son 2 statements; `const OB=..,CK=..` es 1)
for (const s of stmts) {
  if (s.isLet) {
    for (const d of s.st.declarationList.declarations) RT.push([d.name.text, d.initializer ? d.initializer.getText() : 'undefined']);
  } else if (s.names.length) {
    const mods = new Set(s.names.map((n) => MAP[n]));
    if (mods.has(undefined)) throw new Error('Sin módulo para: ' + s.names.filter((n) => !MAP[n]).join(','));
    if (mods.size > 1) throw new Error('Declaraciones en módulos distintos: ' + s.names.join(','));
    s.mod = [...mods][0];
  } else s.mod = MAIN;
}
const rtNames = new Set(RT.map((r) => r[0]));

// recorre identificadores; genera ediciones y dependencias
function transform(s) {
  const edits = []; // [start,end,text]
  const deps = new Set();
  let usesRT = false;
  const visit = (n) => {
    if (ts.isIdentifier(n)) {
      // nombres de propiedad (o.FB) y claves de objeto no son referencias
      const p = n.parent;
      if (ts.isPropertyAccessExpression(p) && p.name === n) return;
      if (ts.isPropertyAssignment(p) && p.name === n) return;
      if ((ts.isFunctionDeclaration(p) || ts.isVariableDeclaration(p)) && p.name === n && isTop(p)) return;
      let sym = checker.getSymbolAtLocation(n);
      if (ts.isShorthandPropertyAssignment(p)) sym = checker.getShorthandAssignmentValueSymbol(p);
      const decl = sym && sym.declarations && sym.declarations[0];
      if (!isTop(decl)) return;
      const name = topName(decl);
      if (rtNames.has(name)) {
        usesRT = true;
        if (ts.isShorthandPropertyAssignment(p)) edits.push([n.getStart(), n.getEnd(), `${name}:RT.${name}`]);
        else edits.push([n.getStart(), n.getEnd(), 'RT.' + name]);
      } else if (MAP[name] !== s.mod) deps.add(name);
      return;
    }
    ts.forEachChild(n, visit);
  };
  visit(s.st);
  let text = s.st.getText();
  const base = s.st.getStart();
  edits.sort((a, b) => b[0] - a[0]);
  for (const [a, b, t] of edits) text = text.slice(0, a - base) + t + text.slice(b - base);
  return { text, deps, usesRT };
}

const files = {}; // mod -> {body:[], deps:Set, usesRT}
const F = (m) => (files[m] ??= { body: [], deps: new Set(), usesRT: false });
for (const s of stmts) {
  if (s.isLet) continue;
  if (ts.isExportDeclaration(s.st)) continue;
  const r = transform(s);
  const f = F(s.mod);
  f.body.push(s.mod === MAIN ? r.text : 'export ' + r.text);
  r.deps.forEach((d) => f.deps.add(d));
  f.usesRT ||= r.usesRT;
}
// RT: inicializadores no deben depender de otros módulos
for (const [n, init] of RT) if (/[A-Za-z_$]/.test(init) && !/^(null|undefined|true|false|-?\d+|''|"")$/.test(init)) console.warn('RT init no trivial:', n, init);

const rel = (from, to) => {
  let r = path.posix.relative(path.posix.dirname(from), to);
  if (!r.startsWith('.')) r = './' + r;
  return r;
};
const out = {};
for (const [mod, f] of Object.entries(files)) {
  const modPath = mod === MAIN ? 'main' : mod;
  const byMod = {};
  for (const d of f.deps) (byMod[MAP[d]] ??= []).push(d);
  const imports = Object.keys(byMod)
    .sort()
    .map((m) => `import { ${byMod[m].sort().join(', ')} } from '${rel(modPath, m)}';`);
  if (f.usesRT) imports.unshift(`import { RT } from '${rel(modPath, 'core/runtime')}';`);
  out['src/' + modPath + '.ts'] = imports.join('\n') + (imports.length ? '\n\n' : '') + f.body.join('\n') + '\n';
}
out['src/core/runtime.ts'] =
  '// Estado de ejecución mutable compartido entre módulos (antes: `let` globales del script único).\n' +
  'export const RT = {\n' + RT.map(([n, i]) => `  ${n}: ${i},`).join('\n') + '\n};\n';

const outDir = process.argv[3];
for (const [p, c] of Object.entries(out)) {
  const full = path.join(outDir, p);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, c);
}
console.log(Object.keys(out).length, 'archivos');
console.log('RT:', RT.map((r) => r[0] + '=' + r[1]).join(' '));
