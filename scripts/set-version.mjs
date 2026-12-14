#!/usr/bin/env node
/** Поднять версию проекта во всех трёх местах разом: package.json, tauri.conf.json, Cargo.toml (+ Cargo.lock, если есть) */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const v = process.argv[2];
if (!/^\d+\.\d+\.\d+(-[\w.]+)?$/.test(v ?? '')) {
  console.error('usage: npm run ver -- 0.2.0');
  process.exit(1);
}

const edit = (file, re) => {
  const s = readFileSync(file, 'utf8');
  if (!re.test(s)) { console.error(`версия не найдена в ${file}`); process.exit(1); }
  writeFileSync(file, s.replace(re, `$1${v}$2`));
};

edit('package.json', /("version": ")[^"]+(")/);
edit('src-tauri/tauri.conf.json', /("version": ")[^"]+(")/);
edit('src-tauri/Cargo.toml', /(^\s*version = ")[^"]+(")/m);
if (existsSync('src-tauri/Cargo.lock')) {
  edit('src-tauri/Cargo.lock', /(name = "mirea-infomap"\nversion = ")[^"]+(")/);
}

console.log(`версия → ${v}`);
console.log(`дальше: git add -A && git commit -m "release: v${v}" && git tag v${v} && git push origin main --follow-tags`);
