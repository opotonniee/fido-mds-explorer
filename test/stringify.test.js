'use strict';
// Checks how the details view renders values. `stringify` and the `type` helper it
// uses are plain functions in browser scripts, so they are loaded into a vm context
// without running the page startup. Run with: node --test test/
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const jsDir = path.join(__dirname, '..', 'js');
const utils = fs.readFileSync(path.join(jsDir, 'utils.js'), 'utf8');
const explorer = fs.readFileSync(path.join(jsDir, 'mds-explorer.js'), 'utf8');

function extract(source, name) {
  const start = source.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, `function ${name} not found`);
  const end = source.indexOf('\n}\n', start);
  return source.slice(start, end + 3);
}

const context = {
  // Only used for ArrayBuffer values, which these tests do not render.
  cpy: '',
  getVendor: () => '??',
  imageTag: () => '',
  dottedCamelCaseToWords: (key) => key,
  certificate: () => '',
};
vm.createContext(context);
vm.runInContext(`${extract(utils, 'type')}\n${extract(explorer, 'stringify')}`, context);
const stringify = (expr) => vm.runInContext(`stringify(${expr})`, context);

test('boolean values are rendered as true or false', () => {
  assert.equal(stringify('true'), true);
  assert.equal(stringify('false'), false);
});

test('boolean options in the details view are not shown as undefined', () => {
  const html = stringify('{options:{rk:true, up:true, uv:false}}');
  assert.match(html, /<strong>rk<\/strong>: true/);
  assert.match(html, /<strong>uv<\/strong>: false/);
  assert.doesNotMatch(html, /undefined/);
});

test('other value types keep their rendering', () => {
  assert.equal(stringify('undefined'), '<span>undefined</span>');
  assert.equal(stringify('null'), '<span>null</span>');
  assert.equal(stringify('42'), 42);
  assert.equal(stringify('"abc"'), '"abc"');
});
