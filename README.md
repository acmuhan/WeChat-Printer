# WeChat Printer

本机运行的微信支付小票机打印工具：网页负责编辑和预览票面，本地 Node.js 服务负责调用打印接口、Telegram 和图床。服务默认只监听 `127.0.0.1`，不对局域网暴露。

## 界面预览

![WeChat Printer 小票编辑页面](docs/screenshot.jpg)

## 功能

- 文本打印：文字、放大文字、空行、图片、二维码、表格。
- 票面预览，支持开发者模式直接编辑请求 JSON。
- 图片处理：1:1 裁剪、缩放、伽马/对比度调整、透明背景处理、280×280 Floyd–Steinberg 黑白化。
- Telegram 转发：私聊文字/图片/WebP sticker（可选 WebM），按消息顺序合并打印，识别粗体/斜体/链接（链接自动生成二维码）。
- 图床：支持 Imgchr、CloudFlare ImgBed。
- 打印保护：过滤已知无法打印的字符。
- 本地日志：控制台输出请求、打印、Telegram、图床与错误信息。

## 系统要求

- Node.js 20.19+ 或 22.12+
- 现代浏览器
- 已绑定微信收款设备的微信小票机
- 如需要处理 Telegram sticker 则需安装 `ffmpeg`（WebM 抽帧还需 `ffprobe`）

前端使用 React + Vite，需要先安装依赖并构建。本地服务仍只用 Node.js 内置模块。

## 快速开始

先克隆本仓库并进入项目目录：

```bash
git clone https://github.com/lemonno2333/WeChat-Printer.git
cd WeChat-Printer
```

先安装依赖并构建前端：

```bash
npm install
npm run build
```

**macOS**：双击 `start-local.command`，或：

```bash
node start-local.js
```

**Windows**：双击 `start-local.bat`，或：
```bat
node start-local.js
```

`start-local.js` 在缺少 `dist/` 时会自动执行 `npm install` 和 `npm run build`。启动后访问 <http://127.0.0.1:4173>。只启动服务（不开浏览器）用 `node server.js`；开发前端可用 `npm run dev`（需同时运行 `node server.js`）。`Ctrl+C` 停止。

若 macOS 阻止脚本运行：`chmod +x start-local.command`。

## 第一次使用

1. “文本打印”的“设备与接口”中填写设备 SN、SID 和 `account_type`；三项都必填。`account_type` 可以是数字（例如 `2`），也可以是抓包得到的字符串（例如 `kAccountTypeWeChat`、`kAccountTypeSJT`）。
2. 也可以点击“从 JSON 导入”，粘贴包含这三项的请求 JSON，自动保存并选中设备。
3. 添加对应节点，检查预览，点击“发送打印”即可。
4. 如需 Telegram 转发：在“消息监听”填写 Bot Token；设备 SN、SID 和 `account_type` 会复用“文本打印”中的唯一 `device`，点击“开始监听”即可。
5. 如需打印 Telegram 图片/sticker：确认“图床设置”可用。

设备和 Telegram 配置可存浏览器，也可在设置中切换为项目目录下的 `config.json`。

首次使用本地配置时，可复制示例并替换其中的占位值：

```bash
cp config.example.json config.json
```

`config.json` 可能包含 Bot Token、代理地址和图床凭据，请勿提交或分享；`config.example.json` 仅包含示例占位值。

示例中的 `device` 是唯一设备配置，包含 SN、SID 和 `accountType`；文本打印、设备保存入口和 Telegram 会复用这组信息，`savedDevices` 以及 `telegram` 下的设备字段不再单独保存。JSON 不支持注释，因此示例中的 `__说明` 字段用于文字说明，程序会忽略它。

## 日志

日志只输出到控制台，不写入本地文件，且不记录查询参数。级别：`INFO`（正常事件）、`WARN`（过滤/限流/非 2xx）、`ERROR`（网络/图床/打印/Telegram 异常）。

## Telegram 监听

普通消息仅处理私聊文字与图片/sticker；群聊和频道会被忽略。配置了 `telegram.adminUserIds` 后，管理员还可以通过私聊指令查看用户、调整限流和管理黑名单。

- 500ms 内的连续消息合并为一批，按 Telegram 消息顺序排列（文字在前则先文字后图，反之亦然），caption 直接打印在图片下方。
- 可限制单批字数、每用户每分钟任务数，并自定义打印中/完成/失败/过滤/限流的回复文案。
- 图片统一缩放到 280×280 白底画布后黑白化；WebM sticker 可选取首帧/第二帧/倒数第二帧/末帧。
- 相同媒体按 `file_unique_id` 缓存处理结果，避免重复处理。Imgchr 默认缓存 7 天；ImgBed 缓存天数可配置（`0` 为永不过期）。

### Telegram 管理员指令

管理员 ID 使用 Telegram 数字 `user_id`，可在网页“消息监听 → 回复与限制”的管理员字段中填写，也可以写入 `config.json` 的 `telegram.adminUserIds` 数组或使用环境变量 `TELEGRAM_ADMIN_USER_IDS`（多个 ID 用逗号分隔）。给 Bot 发送 `/whoami` 可以查看自己的 ID，再将 ID 配置为管理员后重启或重新开始监听。

管理员指令仅在私聊生效，并且不会进入打印队列：

```text
/help                         查看帮助
/users [recent|blocked]       查看用户
/user <用户ID>                查看用户详情
/messages <用户ID>            查看最近消息和处理结果
/limits                       查看全局限流
/limit <用户ID> rpm <数值> [时长]
/limit <用户ID> chars <字数> [时长]
/limit <用户ID> reset         恢复全局限制
/blacklist                    查看黑名单
/block <用户ID> [时长] [原因]  封禁用户（默认永久，时长如 2h/7d）
/unblock <用户ID>              解除封禁
/status                       查看监听、队列和统计
/logs [failed|limited|user <用户ID>] 查看日志
```

用户资料、最近消息、单用户限制、黑名单和管理员审计记录保存在服务端的 `.telegram-admin.json`，与浏览器或本地配置保存模式无关。该文件可能包含用户消息预览，请不要提交到版本库或分享；消息和审计记录会自动限制数量。

## 图床配置

**Imgchr**：无需凭据，需能访问 `imgchr.com`。

**CloudFlare ImgBed**：需填写根地址，可选配置 API Token、上传认证码、上传渠道、缓存天数、自动删除过期图片（需 Token 具备 `upload`+`delete` 权限）。

## 图片打印

图片可以本地上传，也可以直接填写在线 URL 打印。本地上传会依次裁剪、调整参数并生成 280×280 黑白 PNG 后上传取直链；填 URL 则不重新上传，预览通过 `/api/image` 代理。

## 开发者模式

可直接编辑打印请求 JSON；发送前校验根节点、`device_sn`、`sid` 和 `account_type`。

约束：表格最多 16 列且每行列数固定（不支持合并单元格/跨列）；文字用 `text.column[].value`；放大文字/表格支持 `height`/`width` 的 0/1/2 倍率；二维码为 `icon.type = 1`，尺寸由设备固定；已知无法打印字符会统一过滤。

## 配置与运行时文件

| 文件 | 说明 |
| --- | --- |
| `config.json` | 本地配置文件，可能含 Bot Token、代理地址、图床凭据（明文，切勿提交或分享）。 |
| `config.example.json` | 可复制使用的本地配置示例，不含真实凭据；`__说明` 字段包含使用提示。 |
| `.sticker-cache.json` | Telegram 图片/sticker 处理结果缓存。 |
| `.telegram-admin.json` | Telegram 管理员数据、用户资料、消息预览、单用户限制、黑名单和审计记录；包含隐私数据，切勿提交或分享。 |
| `output/` | 已有输出目录，非运行必需。 |

## 环境变量

| 变量 | 默认值 | 用途 |
| --- | --- | --- |
| `HOST` | `127.0.0.1` | 监听地址（非必要不要改为 `0.0.0.0`）。 |
| `PORT` | `4173` | 监听端口。 |
| `WECHAT_PRINTER_FFMPEG` | `ffmpeg` | FFmpeg 路径。 |
| `WECHAT_PRINTER_FFPROBE` | `ffprobe` | FFprobe 路径。 |
| `TELEGRAM_ADMIN_USER_IDS` | 空 | Telegram 数字管理员 ID，多个 ID 用逗号分隔；可替代配置文件中的 `adminUserIds`。 |

## Cloudflare 托管

当前推荐用 Cloudflare Workers 静态资源托管，而不是新建 Pages 项目。本地 `node start-local.js` 仍然可用，不需要密码。

托管站点必须设置 `SITE_PASSWORD`。未登录用户只能看到登录页，不能打印，也不能读取配置。设备 SN、SID、Telegram Bot Token 和图床密钥不会出现在未登录响应里。

```bash
npm install
npx wrangler login
npx wrangler kv namespace create TELEGRAM_STATE
```

把返回的 namespace id 写入 `wrangler.jsonc` 里 `TELEGRAM_STATE` 的 `id`。文件里现在是占位 id `00000000000000000000000000000000`，部署前必须换成真实 id：

```jsonc
"kv_namespaces": [
  { "binding": "TELEGRAM_STATE", "id": "<namespace-id>" }
]
```

然后设置密钥并部署：

```bash
npx wrangler secret put SITE_PASSWORD
npx wrangler secret put SESSION_SECRET
npx wrangler secret put TELEGRAM_WEBHOOK_SECRET
npm run build
npx wrangler deploy
```

`SESSION_SECRET` 和 `TELEGRAM_WEBHOOK_SECRET` 可选。未设置 `SESSION_SECRET` 时，会话密钥由 `HMAC(SITE_PASSWORD, "session")` 派生，不会直接拿站点密码签名。webhook 密钥会在开始监听时生成并保存在 KV。

还需要绑定 Durable Object `LOGIN_THROTTLE`。同一 IP 在 15 分钟内连续输错 5 次会锁定 15 分钟。成功登录只在该 IP 已有失败记录时才写入。

托管限制：

- Workers 不能长轮询 Telegram，因此托管模式在开始监听时调用 `setWebhook`，并用 `X-Telegram-Bot-Api-Secret-Token` 校验。
- Workers 没有 ffmpeg。sticker 和 WebM 会跳过并回复不支持。
- 托管模式打印 Telegram 图片时上传原图，不做本地 Floyd-Steinberg 处理。网页里的本地图片处理不受影响。
- 托管模式用 SQLite Durable Object `TELEGRAM_LISTENER` 串行处理 webhook，并在 500 ms 窗口内合并同一批消息。Workers Free 可用。每条消息的日志、队列和限流计数写在 Durable Object 里，KV 只保存启动配置、黑名单和图床设置。
- `/api/image` 只转发 PNG、JPEG、GIF、WebP 和 BMP，并拒绝 SVG。响应带 `X-Content-Type-Options: nosniff` 和 CSP `default-src 'none'; sandbox`。私网、回环和链路本地地址会被拒绝。
- 托管模式不支持 Telegram HTTP 代理，也不使用 `config.json`。配置保存在浏览器；Telegram 启动配置保存在 KV。
- 托管模式的管理员指令目前只处理 `/start` 和 `/whoami`。完整管理员指令仍只在本地服务中可用。

本地预览 Worker：

```bash
cp .dev.vars.example .dev.vars
npm run build
npx wrangler dev
```

## 开发与测试

```bash
npm test
npm run build
```

## HTTP 接口

| 方法 | 路径 | 用途 |
| --- | --- | --- |
| `GET` | `/` | 网页界面 |
| `POST` | `/api/print?sid=...` | 转发打印请求 |
| `GET/POST/DELETE` | `/api/config` | 读取/保存/清除本地配置 |
| `POST` | `/api/image-host/upload` | 上传处理后的图片 |
| `POST` | `/api/settings/image-host` | 更新图床设置 |
| `POST` | `/api/telegram/start` | 开始 Telegram 监听 |
| `POST` | `/api/telegram/stop` | 停止监听 |
| `GET` | `/api/telegram/status` | 监听状态与日志 |
| `GET` | `/api/telegram/blacklist` | 查看封控用户 |
| `DELETE` | `/api/telegram/blacklist/:userId` | 解除封控 |
| `GET` | `/api/image?url=...` | 图片预览代理，仅允许 PNG、JPEG、GIF、WebP、BMP |

本地 HTTP 接口仍仅供本机网页使用；Telegram 管理员指令通过数字 `user_id` 白名单认证，不要把 Bot Token、设备 SID 或图床凭据放进管理员回复。

## 故障排查

- **端口占用**：`PORT=4174 node start-local.js`
- **页面打不开**：确认终端出现 `local app is running`，手动访问对应端口
- **打印失败**：查看终端 `打印接口请求失败`/`打印失败` 日志，在开发者模式检查 HTTP 状态与响应体；重点排查 SN/SID/网络
- **Telegram 无法连接**：检查 Bot Token、SN、SID、API 地址、代理；`开始监听` 会先校验 Token（`getMe`），轮询失败会显示重试与错误原因
- **sticker 处理失败**：终端运行 `ffmpeg -version` / `ffprobe -version` 确认已安装，或用环境变量指定路径

## 项目结构

```text
.
├── index.html
├── src/
├── server.js
├── printable-text.js
├── telegram-layout.js
├── print-response.js
├── start-local.js
├── start-local.command
└── start-local.bat
```

页面路由：`/` 文本打印，`/developer` 开发者模式，`/listen` 消息监听，`/settings` 设置。

## 延伸阅读

如果想了解小票机更详细的打印能力范围，可以移步至[微信小票机 P4 的不完全折腾笔记](https://lemonno.xyz/archives/P4.html)。

## 许可证

本项目采用 [MIT License](LICENSE)。
