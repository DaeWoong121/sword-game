import test from 'node:test';
import assert from 'node:assert/strict';
import { stripModule, checkDuplicates, bundle, topLevelNames } from '../build.mjs';

test('strips single- and multi-line imports', () => {
  const src = "import { a } from './a.js';\nimport {\n  b,\n  c,\n} from \"./b.js\";\nimport './side.js';\nconst x = a + b + c;\n";
  const out = stripModule(src);
  assert.ok(!/import/.test(out));
  assert.match(out, /const x = a \+ b \+ c;/);
});

test('strips export keywords and export lists, keeps declarations', () => {
  const src = 'export const A = 1;\nexport let B = 2;\nexport function f() {}\nexport async function g() {}\nexport class C {}\nconst d = 1;\nexport { d };\nexport {\n  d as e,\n};\n';
  const out = stripModule(src);
  assert.ok(!/export/.test(out));
  for (const s of ['const A = 1;', 'let B = 2;', 'function f() {}', 'async function g() {}', 'class C {}', 'const d = 1;']) assert.ok(out.includes(s), s);
});

test('does not touch the word export/import inside code', () => {
  const out = stripModule("const s = 'export me';\nfunction importer() { return 1; }\n");
  assert.ok(out.includes("'export me'") && out.includes('function importer()'));
});

test('rejects unsupported module syntax (export default)', () => {
  assert.throws(() => stripModule('export default 3;\n', 'x.js'), /unsupported module syntax in x\.js/);
});

test('detects duplicate top-level identifiers across modules', () => {
  assert.throws(() => checkDuplicates([{ file: 'a.js', src: 'export const foo = 1;\n' }, { file: 'b.js', src: 'function foo() {}\n' }]),
    /"foo" in a\.js and b\.js/);
  assert.throws(() => checkDuplicates([{ file: 'a.js', src: 'let x;\nconst x = 2;\n' }]), /twice in a\.js/);
  // nested (indented) names are not top level
  assert.doesNotThrow(() => checkDuplicates([{ file: 'a.js', src: 'function f() {\n  const foo = 1;\n}\n' }, { file: 'b.js', src: 'const foo = 2;\n' }]));
});

test('bundle concatenates in order without import/export', () => {
  const code = bundle([{ file: 'a.js', src: 'export const A = 1;\n' }, { file: 'b.js', src: "import { A } from './a.js';\nexport const B = A + 1;\n" }]);
  assert.ok(code.indexOf('const A') < code.indexOf('const B'));
  assert.ok(!/^\s*(import|export)\b/m.test(code));
  assert.deepEqual(topLevelNames(code), ['A', 'B']);
});
