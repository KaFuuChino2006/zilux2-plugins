# Zilux2 插件仓库

Zilux2 插件生态的公共仓库：**所有插件在这里提交**，Zilux2 客户端的「插件商店」从这里读取索引，搜索并下载插件。

- 主程序：<https://github.com/KaFuuChino2006/Zilux2>
- 插件商店索引（客户端读取）：<https://raw.githubusercontent.com/KaFuuChino2006/zilux2-plugins/main/index.json>

## 仓库结构

| 路径 | 说明 |
| --- | --- |
| `index.json` | 插件商店索引，由脚本聚合生成，客户端只读这个文件 |
| `plugins/<插件 id>.json` | 每个插件一份条目；作者通过 Pull Request 新增或更新自己的文件 |
| `plugins/com.zilux2.sample.hello.json` | 官方示例插件条目（`packages/` 中附带 `.zplug` 包） |
| `packages/` | 可选的插件包存放处；示例插件直接由 raw 地址分发 |
| `examples/plugin-entry.json` | 条目示例（不参与聚合） |
| `examples/plugin-package/` | 示例插件的包内文件：`plugin.json` 与面板入口 `index.html` |
| `schema/index.schema.json` | `index.json` 的 JSON Schema |
| `scripts/build-index.mjs` | 聚合与校验脚本（Node 20，无第三方依赖） |

## 提交插件

1. 把插件打包成 `.zplug`（ZIP：根目录 `plugin.json` + 面板入口 `index.html` 及资源，格式见下节），上传到 GitHub Release（或随本仓库 `packages/` 一起提交），记录 HTTPS 下载地址和文件的 `sha256`。
2. Fork 本仓库，在 `plugins/` 下新增 `<你的插件 id>.json`（字段参考 `examples/plugin-entry.json`）。
3. 运行 `node scripts/build-index.mjs` 重新生成 `index.json`，把 `plugins/<id>.json` 和 `index.json` 一起提交；`node scripts/build-index.mjs --check` 可在本地校验两者一致。
4. 向 `main` 提 Pull Request；合并后插件商店即可搜到。

要求：

- 插件 id 使用反向域名风格（如 `com.example.lyric-rain`），与文件名一致，全局唯一；`zilux2.` 前缀保留给内置插件；
- 每个条目必须提供确切的 `download` 地址与 `sha256`，客户端下载后会校验摘要；
- 更新插件：修改同名 JSON 中的 `version`、`download`、`sha256` 并提 PR；
- 下架插件：删除对应 JSON 或提 Issue；
- 插件不得包含恶意代码，需遵守主程序许可证与适用法律。

## 插件包格式（`.zplug`）

`.zplug` 是一个 ZIP 压缩包（上限 20 MB；解压后 ≤ 10 MB、≤ 500 个文件、单文件 ≤ 5 MB），禁
止符号链接与 `..`/绝对路径。包根目录必须包含 `plugin.json`（也兼容 `manifest.json`）：

```json
{
  "manifestVersion": 1,
  "id": "com.example.hello",
  "name": "示例插件",
  "version": "1.0.0",
  "author": "Your Name",
  "description": "一句话介绍。",
  "license": "MIT",
  "apiVersion": 1,
  "runtime": "web",
  "entry": "index.html",
  "permissions": [],
  "contributions": ["panel"]
}
```

- `id`、`version`、`apiVersion` 必须和商店索引条目对应字段完全一致（`apiVersion` 目前只支持 `1`）；`permissions` 与 `contributions` 也必须与索引条目一致（缺省按空数组比较）；
- `entry` 是包内入口 HTML 的相对路径（最长 100 字符；缺省时依次尝试 `dist/index.html`、`index.html`）；
- 入口页面会在独立虚拟主机（`https://plugin-<hash>.zilux2.local/...`）的 sandbox iframe 中打开，可使用普通的本地 HTML/CSS/JS/模块脚本与相对资源；与主页面不同源，不能读取主程序 DOM；
- 当前版本的面板是纯前端沙箱页面，不会向插件开放播放器/歌词/文件等宿主能力；`permissions` 仅作声明展示（后续 SDK 才会实际授予权限）；

## 条目字段

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `id` | ✓ | 反向域名风格，小写字母、数字、`.`、`-`、`_`（最多 48 字符，不能以 `.` 结尾），须与文件名一致 |
| `name` | ✓ | 展示名称（最多 120 字符） |
| `version` | ✓ | SemVer，如 `1.0.0`（最多 32 字符，不能以 `.` 结尾） |
| `author` | ✓ | 作者或团队（最多 80 字符） |
| `description` | ✓ | 一句话简介（商店卡片与搜索结果展示，最多 2000 字符） |
| `download` | ✓ | `.zplug` 的 HTTPS 下载地址 |
| `sha256` | ✓ | `.zplug` 文件的 SHA-256（64 位小写十六进制） |
| `apiVersion` | ✓ | 插件 API 版本（当前为 `1`） |
| `homepage` |  | 项目主页或源码仓库 |
| `license` |  | 许可证标识，如 `MIT` |
| `size` |  | `.zplug` 字节数 |
| `permissions` |  | 需要的权限列表，如 `lyrics.read`、`storage` |
| `contributions` |  | 贡献类型；当前客户端运行时支持 `panel`（沙箱面板），`effect`/`ui` 为后续版本预留 |
| `tags` |  | 搜索标签 |

## 本地校验

```powershell
node scripts/build-index.mjs --check
```

修改 `plugins/` 后运行它可检查格式；不带参数运行会重写 `index.json`。
