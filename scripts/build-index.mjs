#!/usr/bin/env node
// 聚合 plugins/<id>.json 为插件商店索引 index.json。
// 用法：node scripts/build-index.mjs [--check]
//   --check  只校验不写文件（Pull Request / 本地检查用）
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const checkOnly = process.argv.includes('--check');
const ID = /^[a-z0-9][a-z0-9._-]*$/;
const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const SHA256 = /^[0-9a-f]{64}$/;
const REQUIRED = ['id', 'name', 'version', 'author', 'description', 'apiVersion', 'download', 'sha256'];
const ALLOWED = new Set([
  ...REQUIRED, 'homepage', 'license', 'size', 'permissions', 'contributions', 'tags',
]);

const errors = [];
function fail(file, message) {
  errors.push(`${file}: ${message}`);
}

const dir = join(root, 'plugins');
const files = readdirSync(dir).filter((name) => name.endsWith('.json')).sort();
const plugins = [];
for (const file of files) {
  const text = readFileSync(join(dir, file), 'utf8');
  let entry;
  try {
    entry = JSON.parse(text);
  } catch (error) {
    fail(`plugins/${file}`, `JSON 解析失败：${error.message}`);
    continue;
  }
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
    fail(`plugins/${file}`, '条目必须是 JSON 对象');
    continue;
  }
  for (const key of REQUIRED) {
    if (entry[key] === undefined || entry[key] === null || entry[key] === '') fail(`plugins/${file}`, `缺少必填字段 ${key}`);
  }
  for (const key of Object.keys(entry)) {
    if (!ALLOWED.has(key)) fail(`plugins/${file}`, `未知字段 ${key}`);
  }
  if (typeof entry.id === 'string') {
    if (!ID.test(entry.id)) fail(`plugins/${file}`, `id 非法：${entry.id}`);
    if (`${entry.id}.json` !== file) fail(`plugins/${file}`, `文件名必须与 id 一致（应为 ${entry.id}.json）`);
  }
  if (typeof entry.version === 'string' && !SEMVER.test(entry.version)) fail(`plugins/${file}`, `version 须为 SemVer：${entry.version}`);
  if (entry.apiVersion !== undefined && (!Number.isInteger(entry.apiVersion) || entry.apiVersion < 1)) {
    fail(`plugins/${file}`, 'apiVersion 必须是正整数');
  }
  if (typeof entry.download === 'string' && !/^https:\/\//.test(entry.download)) fail(`plugins/${file}`, 'download 必须是 https 地址');
  if (typeof entry.sha256 === 'string' && !SHA256.test(entry.sha256)) fail(`plugins/${file}`, 'sha256 必须是 64 位小写十六进制');
  for (const key of ['permissions', 'contributions', 'tags']) {
    if (entry[key] !== undefined && (!Array.isArray(entry[key]) || entry[key].some((item) => typeof item !== 'string'))) {
      fail(`plugins/${file}`, `${key} 必须是字符串数组`);
    }
  }
  if (entry.homepage !== undefined && (typeof entry.homepage !== 'string' || !/^https?:\/\//.test(entry.homepage))) {
    fail(`plugins/${file}`, 'homepage 必须是 http(s) 地址');
  }
  if (entry.size !== undefined && (!Number.isInteger(entry.size) || entry.size < 1)) fail(`plugins/${file}`, 'size 必须是正整数');
  plugins.push(entry);
}

if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}

plugins.sort((a, b) => a.id.localeCompare(b.id));
const index = { schemaVersion: 1, updatedAt: plugins.length ? new Date().toISOString() : null, plugins };
const output = JSON.stringify(index, null, 2) + '\n';
const target = join(root, 'index.json');

if (checkOnly) {
  const current = readFileSync(target, 'utf8');
  const actual = JSON.parse(current);
  if (JSON.stringify(actual.plugins) !== JSON.stringify(plugins)) {
    console.error('plugins/ 与 index.json 不一致：请运行 node scripts/build-index.mjs 后一并提交。');
    process.exit(1);
  }
  console.log(`OK：${plugins.length} 个插件条目校验通过`);
} else {
  writeFileSync(target, output);
  console.log(`已写入 index.json：${plugins.length} 个插件`);
}
