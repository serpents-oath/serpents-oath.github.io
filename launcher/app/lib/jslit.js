'use strict';
// A small, strict reader for JavaScript *literals* (objects, arrays, strings, numbers, true/false/null), used to read
// the site's updates.js (window.UPDATES = [...]) as data. Nothing is ever executed: anything that is not a plain
// literal (a function call, a variable, a template with ${...}) is a parse error, and the caller falls back to cache.

class LitError extends Error {}

function parseLiteral(src, start = 0, limits = { depth: 12, nodes: 20000 }) {
  let i = start, nodes = 0;
  const err = (m) => { throw new LitError(`${m} at ${i}`); };
  const ws = () => {
    for (;;) {
      const c = src[i];
      if (c === ' ' || c === '\n' || c === '\r' || c === '\t' || c === '﻿' || c === ' ') { i++; continue; }
      if (c === '/' && src[i + 1] === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
      if (c === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i + 2); if (e < 0) err('open comment'); i = e + 2; continue; }
      return;
    }
  };
  const str = () => {
    const q = src[i++];
    let out = '';
    for (;;) {
      if (i >= src.length) err('open string');
      const c = src[i++];
      if (c === q) return out;
      if (q === '`' && c === '$' && src[i] === '{') err('template expression');
      if ((c === '\n' || c === '\r') && q !== '`') err('newline in string');
      if (c !== '\\') { out += c; continue; }
      const e = src[i++];
      if (e === 'n') out += '\n';
      else if (e === 't') out += '\t';
      else if (e === 'r') out += '\r';
      else if (e === 'b') out += '\b';
      else if (e === 'f') out += '\f';
      else if (e === 'v') out += '\v';
      else if (e === '0' && !/[0-9]/.test(src[i])) out += '\0';
      else if (e === 'u') {
        if (src[i] === '{') { const close = src.indexOf('}', i); if (close < 0 || close - i > 7) err('bad \\u{}'); out += String.fromCodePoint(parseInt(src.slice(i + 1, close), 16)); i = close + 1; }
        else { const h = src.slice(i, i + 4); if (!/^[0-9a-fA-F]{4}$/.test(h)) err('bad \\u'); out += String.fromCharCode(parseInt(h, 16)); i += 4; }
      } else if (e === 'x') { const h = src.slice(i, i + 2); if (!/^[0-9a-fA-F]{2}$/.test(h)) err('bad \\x'); out += String.fromCharCode(parseInt(h, 16)); i += 2; }
      else if (e === '\r') { if (src[i] === '\n') i++; }
      else if (e === '\n') { /* line continuation */ }
      else out += e;
    }
  };
  const ident = () => { const m = /^[A-Za-z_$][A-Za-z0-9_$]*/.exec(src.slice(i, i + 64)); if (!m) err('expected a name'); i += m[0].length; return m[0]; };
  const value = (depth) => {
    if (++nodes > limits.nodes) err('too large');
    if (depth > limits.depth) err('too deep');
    ws();
    const c = src[i];
    if (c === '{') {
      i++; const o = Object.create(null);
      for (;;) {
        ws();
        if (src[i] === '}') { i++; return { ...o }; }
        const k = src[i] === '"' || src[i] === "'" ? str() : /[0-9]/.test(src[i]) ? String(num()) : ident();
        if (k === '__proto__' || k === 'constructor' || k === 'prototype') err('forbidden key');
        ws(); if (src[i] !== ':') err('expected :'); i++;
        o[k] = value(depth + 1);
        ws();
        if (src[i] === ',') { i++; continue; }
        if (src[i] === '}') { i++; return { ...o }; }
        err('expected , or }');
      }
    }
    if (c === '[') {
      i++; const a = [];
      for (;;) {
        ws();
        if (src[i] === ']') { i++; return a; }
        a.push(value(depth + 1));
        ws();
        if (src[i] === ',') { i++; continue; }
        if (src[i] === ']') { i++; return a; }
        err('expected , or ]');
      }
    }
    if (c === '"' || c === "'" || c === '`') return str();
    if (c === '-' || c === '+' || /[0-9.]/.test(c)) return num();
    const w = ident();
    if (w === 'true') return true;
    if (w === 'false') return false;
    if (w === 'null') return null;
    err(`not a literal: ${w}`);
  };
  const num = () => {
    const m = /^[-+]?(0x[0-9a-fA-F]+|(\d[\d_]*)?\.?\d[\d_]*([eE][-+]?\d+)?)/.exec(src.slice(i, i + 40));
    if (!m) err('bad number');
    i += m[0].length;
    const n = Number(m[0].replace(/_/g, ''));
    if (!Number.isFinite(n)) err('bad number');
    return n;
  };
  const v = value(0);
  return { value: v, end: i };
}

// Find `window.NAME =` (or `NAME =`) in a script and read the literal assigned to it.
function readAssigned(src, name) {
  const re = new RegExp(`(?:^|[\\s;])(?:window\\.)?${name}\\s*=\\s*`, 'm');
  const m = re.exec(src);
  if (!m) throw new LitError(`${name} not found`);
  return parseLiteral(src, m.index + m[0].length).value;
}

module.exports = { parseLiteral, readAssigned, LitError };
