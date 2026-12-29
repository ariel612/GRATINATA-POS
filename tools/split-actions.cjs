/**
 * Codemod de una sola vez: convierte el switch de act() (src/ui/actions.ts) en
 * handlers registrados por feature (src/features/<f>/handlers.ts).
 *   node tools/split-actions.cjs
 * - Cada `case` (o grupo de cases que caen juntos) → una función handler.
 * - `break` del switch → `return`.
 * - Solo se desestructuran del contexto las variables que el cuerpo usa (a, d, el, k, o).
 * - Los imports se copian completos y luego se podan con organizeImports.
 */
const ts = require('typescript');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src/ui/actions.ts');

const GROUPS = {
  login: ['pin', 'logout'],
  nav: ['mod', 'sub', 'reload', 'desel'],
  orders: [
    'newo', 'cancelnew', 'selo', 'fav', 'sug', 'item', 'cxi', 'send', 'pagando', 'precuenta',
    'editinfo', 'disc', 'dst', 'delempty',
  ],
  mesas: ['zone', 'tmenu', 'addtbl', 'addzone', 'tbl'],
  catalog: ['catalog', 'ccat', 'cpick', 'cunpick', 'ccont'],
  clientes: ['wa', 'csel', 'addrider', 'edrider', 'delrider'],
  productos: ['addzone2', 'delzone', 'addgrp', 'edgrp', 'addmi', 'delmi', 'pcat', 'addprod', 'delprod'],
  extras: ['ext', 'extt', 'exok'],
  split: ['split', 'spm', 'spq', 'spall', 'spgo'],
  cobro: ['close', 'paidnow', 'cpm', 'cpq', 'cpadd', 'cpdel', 'cpok', 'tipm'],
  cocina: ['tst', 'treprint'],
  ventas: ['vsel', 'vdesel', 'vprint', 'void', 'csv', 'cierre', 'backup', 'hsel', 'hcsv'],
  fudo: ['hretry', 'hsel2', 'hdesel', 'hmore', 'hcsvf'],
  usuarios: ['adduser', 'userpin', 'deluser'],
};
const DIR = { nav: 'nav', orders: 'orders' };
const groupOf = {};
for (const [g, names] of Object.entries(GROUPS)) for (const n of names) groupOf[n] = g;

const program = ts.createProgram([SRC], { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, strict: true, moduleResolution: ts.ModuleResolutionKind.Bundler });
const checker = program.getTypeChecker();
const sf = program.getSourceFile(SRC);
const text = sf.getFullText();

let actFn;
ts.forEachChild(sf, (n) => {
  if (ts.isFunctionDeclaration(n) && n.name && n.name.text === 'act') actFn = n;
});
if (!actFn) throw new Error('act() no encontrado');
const ctxDecls = new Map(); // símbolo → nombre de contexto
for (const p of actFn.parameters) ctxDecls.set(checker.getSymbolAtLocation(p.name), p.name.text);
const sw = actFn.body.statements.find((s) => ts.isSwitchStatement(s));
for (const s of actFn.body.statements) {
  if (ts.isVariableStatement(s))
    for (const d of s.declarationList.declarations) ctxDecls.set(checker.getSymbolAtLocation(d.name), d.name.text);
}

const imports = sf.statements.filter((s) => ts.isImportDeclaration(s)).map((s) => s.getText(sf));

const out = {}; // grupo → [{names, src}]
let pendingNames = [];
for (const clause of sw.caseBlock.clauses) {
  if (!ts.isCaseClause(clause)) throw new Error('default no soportado');
  pendingNames.push(clause.expression.text);
  if (!clause.statements.length) continue;
  const names = pendingNames;
  pendingNames = [];
  let stmts = clause.statements;
  if (stmts.length === 1 && ts.isBlock(stmts[0])) stmts = stmts[0].statements;
  // quitar `break` final y reemplazar los demás `break` del switch por `return`
  const edits = [];
  const used = new Set();
  const visit = (n, insideOwnBreakable) => {
    if (ts.isBreakStatement(n) && !n.label && !insideOwnBreakable) edits.push([n.getStart(sf), n.getEnd(), 'return;']);
    if (ts.isIdentifier(n)) {
      const sym = checker.getSymbolAtLocation(n);
      if (sym && ctxDecls.has(sym)) used.add(ctxDecls.get(sym));
    }
    const own = insideOwnBreakable || ts.isIterationStatement(n, false) || ts.isSwitchStatement(n) || ts.isFunctionLike(n);
    ts.forEachChild(n, (c) => visit(c, own));
  };
  for (const s of stmts) visit(s, false);
  const start = stmts[0].getFullStart();
  const end = stmts[stmts.length - 1].getEnd();
  let body = text.slice(start, end);
  for (const [a, b, r] of edits.sort((x, y) => y[0] - x[0])) body = body.slice(0, a - start) + r + body.slice(b - start);
  body = body.replace(/\s*return;\s*$/, '');
  const g = groupOf[names[0]];
  if (!g) throw new Error('sin grupo: ' + names[0]);
  for (const n of names) if (groupOf[n] !== g) throw new Error('grupo mixto: ' + names);
  const isAsync = /\bawait\b/.test(body);
  const args = ['a', 'd', 'el', 'k', 'o'].filter((x) => used.has(x));
  const sig = `${isAsync ? 'async ' : ''}(${args.length ? '{ ' + args.join(', ') + ' }' : ''}) => {${body}\n}`;
  (out[g] ??= []).push({ names, sig });
}
const all = Object.values(out).flat().flatMap((x) => x.names);
const missing = Object.keys(groupOf).filter((n) => !all.includes(n));
if (missing.length) throw new Error('faltan: ' + missing);

const files = [];
for (const [g, hs] of Object.entries(out)) {
  const dir = path.join(ROOT, 'src/features', DIR[g] || g);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'handlers.ts');
  const rel = (p) => {
    let r = path.relative(dir, path.join(ROOT, 'src/ui', p)).replace(/\\/g, '/');
    return r.startsWith('.') ? r : './' + r;
  };
  const fixImport = (imp) =>
    imp.replace(/from '(\.[^']+)'/, (_, p) => {
      let r = path.relative(dir, path.resolve(path.join(ROOT, 'src/ui'), p)).replace(/\\/g, '/');
      if (!r.startsWith('.')) r = './' + r;
      return `from '${r}'`;
    });
  const body = [
    ...imports.map(fixImport),
    `import type { Handlers } from '${rel('actions')}';`,
    '',
    `/** Acciones data-act de ${g}. */`,
    `export const handlers: Handlers = {`,
    ...hs.flatMap(({ names, sig }) => {
      const [first, ...rest] = names;
      return [`  ${first}: ${sig.replace(/\n/g, '\n  ')},`, ...rest.map((n) => `  ${n}: (c) => handlers.${first}(c),`)];
    }),
    `};`,
    '',
  ].join('\n');
  fs.writeFileSync(file, body);
  files.push(file);
}

// podar imports no usados
const host = {
  getScriptFileNames: () => files,
  getScriptVersion: () => '1',
  getScriptSnapshot: (f) => (fs.existsSync(f) ? ts.ScriptSnapshot.fromString(fs.readFileSync(f, 'utf8')) : undefined),
  getCurrentDirectory: () => ROOT,
  getCompilationSettings: () => ({ target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, strict: true }),
  getDefaultLibFileName: (o) => ts.getDefaultLibFilePath(o),
  fileExists: ts.sys.fileExists,
  readFile: ts.sys.readFile,
  readDirectory: ts.sys.readDirectory,
};
const ls = ts.createLanguageService(host);
for (const f of files) {
  const changes = ls.organizeImports({ type: 'file', fileName: f }, { mode: ts.OrganizeImportsMode?.RemoveUnused ?? 'RemoveUnused' }, undefined);
  let s = fs.readFileSync(f, 'utf8');
  for (const c of changes) for (const t of [...c.textChanges].sort((a, b) => b.span.start - a.span.start))
    s = s.slice(0, t.span.start) + t.newText + s.slice(t.span.start + t.span.length);
  fs.writeFileSync(f, s);
}
process.stdout.write(Object.entries(out).map(([g, h]) => `${g}: ${h.length}`).join('\n') + '\n');
