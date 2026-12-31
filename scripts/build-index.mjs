#!/usr/bin/env node
// 聚合 plugins/<id>.json 为插件商店索引 index.json。
// 用法：node scripts/build-index.mjs [--check]
//   --check  只校验不写文件（本地 / 可选 CI 检查用）
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { existsSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const checkOnly = process.argv.includes('--check');
const ID = /^[a-z0-9][a-z0-9._-]*$/;
const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;
const SHA256 = /^[0-9a-f]{64}$/;
const HTTPS_URL = /^https:\/\/\S+$/i;
const HTTP_URL = /^https?:\/\/\S+$/i;
const MAX_PACKAGE_SIZE = 20 * 1024 * 1024;
const REQUIRED = ['id', 'name', 'version', 'author', 'description', 'apiVersion', 'download', 'sha256'];
const ALLOWED = new Set([
  ...REQUIRED, 'homepage', 'license', 'size', 'permissions', 'contributions', 'tags',
]);
const OFFICIAL_PREFIX = 'https://raw.githubusercontent.com/KaFuuChino2006/zilux2-plugins/main/packages/';
// 官方插件使用保留命名空间；只允许随程序分发的官方类别，且包必须提交在本仓库 packages/。
const OFFICIAL_ID = /^zilux2\.(?:(?:lyric\.effect|platform|home)\.[a-z0-9][a-z0-9._-]*|airplay|desktop\.capsule|remote|wallpaper)$/;

const errors = [];
function fail(file, message) {
  errors.push(`${file}: ${message}`);
}

function isBoundedText(value, max) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= max && !/[\r\n]/.test(value);
}

function checkStringList(entry, key, file) {
  const value = entry[key];
  if (value === undefined) return;
  if (!Array.isArray(value) || value.length > 32) {
    fail(file, `${key} 必须是最多 32 项的字符串数组`);
    return;
  }
  if (value.some((item) => !isBoundedText(item, 64))) fail(file, `${key} 含有非法项`);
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
  for (const key of Object.keys(entry)) {
    if (!ALLOWED.has(key)) fail(`plugins/${file}`, `未知字段 ${key}`);
  }

  if (typeof entry.id !== 'string' || !entry.id.trim()) {
    fail(`plugins/${file}`, '缺少必填字段 id');
  } else {
    if (entry.id.length > 48 || !ID.test(entry.id) || entry.id.endsWith('.') || entry.id.includes('..')) {
      fail(`plugins/${file}`, `id 非法：${entry.id}`);
    }
    if (entry.id.startsWith('zilux2.') && !OFFICIAL_ID.test(entry.id)) {
      fail(`plugins/${file}`, `zilux2.* 仅允许官方歌词、平台、首页与功能插件：${entry.id}`);
    }
    if (`${entry.id}.json` !== file) fail(`plugins/${file}`, `文件名必须与 id 一致（应为 ${entry.id}.json）`);
  }
  if (!isBoundedText(entry.name, 120)) fail(`plugins/${file}`, 'name 缺失或过长');
  if (!isBoundedText(entry.version, 32)) {
    fail(`plugins/${file}`, 'version 缺失或过长');
  } else if (!SEMVER.test(entry.version) || entry.version.endsWith('.')) {
    fail(`plugins/${file}`, `version 须为 SemVer：${entry.version}`);
  }
  if (!isBoundedText(entry.author, 80)) fail(`plugins/${file}`, 'author 缺失或过长');
  if (!isBoundedText(entry.description, 2000)) fail(`plugins/${file}`, 'description 缺失或过长');
  if (!Number.isInteger(entry.apiVersion) || entry.apiVersion < 1) {
    fail(`plugins/${file}`, 'apiVersion 必须是正整数');
  }
  if (typeof entry.download !== 'string' || entry.download.length > 2000 || !HTTPS_URL.test(entry.download)) {
    fail(`plugins/${file}`, 'download 必须是 https 地址');
  }
  if (typeof entry.sha256 !== 'string' || !SHA256.test(entry.sha256)) {
    fail(`plugins/${file}`, 'sha256 必须是 64 位小写十六进制');
  }
  if (typeof entry.id === 'string' && entry.id.startsWith('zilux2.')) {
    const filename = `${entry.id}-${entry.version}.zplug`;
    const expectedDownload = `${OFFICIAL_PREFIX}${filename}`;
    if (entry.download !== expectedDownload) {
      fail(`plugins/${file}`, `官方插件只能从官方仓库 ${filename} 下载`);
    } else {
      const packagePath = join(root, 'packages', filename);
      if (!existsSync(packagePath)) {
        fail(`plugins/${file}`, `缺少官方包 packages/${filename}`);
      } else {
        const bytes = readFileSync(packagePath);
        if (createHash('sha256').update(bytes).digest('hex') !== entry.sha256) {
          fail(`plugins/${file}`, 'sha256 与 packages/ 中的实际文件不一致');
        }
        if (entry.size !== bytes.length) fail(`plugins/${file}`, `size 应为 ${bytes.length}`);
        if (statSync(packagePath).size > MAX_PACKAGE_SIZE) fail(`plugins/${file}`, '官方插件包超过 20 MB');
      }
    }
  }
  if (entry.homepage !== undefined && (typeof entry.homepage !== 'string' || entry.homepage.length > 500 || !HTTP_URL.test(entry.homepage))) {
    fail(`plugins/${file}`, 'homepage 必须是 http(s) 地址');
  }
  if (entry.license !== undefined && !isBoundedText(entry.license, 64)) {
    fail(`plugins/${file}`, 'license 必须是非空字符串');
  }
  checkStringList(entry, 'permissions', `plugins/${file}`);
  checkStringList(entry, 'contributions', `plugins/${file}`);
  checkStringList(entry, 'tags', `plugins/${file}`);
  if (entry.size !== undefined && (!Number.isInteger(entry.size) || entry.size < 1 || entry.size > MAX_PACKAGE_SIZE)) {
    fail(`plugins/${file}`, 'size 必须是合法正整数');
  }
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
  const current = JSON.parse(readFileSync(target, 'utf8'));
  if (JSON.stringify(current.plugins) !== JSON.stringify(plugins)) {
    console.error('plugins/ 与 index.json 不一致：请运行 node scripts/build-index.mjs 后一并提交。');
    process.exit(1);
  }
  console.log(`OK：${plugins.length} 个插件条目校验通过`);
} else {
  writeFileSync(target, output);
  console.log(`已写入 index.json：${plugins.length} 个插件`);
}
