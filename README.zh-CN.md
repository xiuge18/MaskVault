# MaskVault

[![CI](https://github.com/xiuge18/MaskVault/actions/workflows/ci.yml/badge.svg)](https://github.com/xiuge18/MaskVault/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/xiuge18/MaskVault)](https://github.com/xiuge18/MaskVault/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
![Platform](https://img.shields.io/badge/Platform-Windows%2010%2F11-0078D4)
![Offline](https://img.shields.io/badge/Runtime-100%25%20Offline-059669)

**100% 离线的 Windows 桌面可逆隐私脱敏站 —— 文本/代码一键脱敏与无损还原 + 截图原生离线 OCR 智能打码。**

**简体中文** | [English](./README.md)

---

## 界面预览

| 浅色模式（默认） | 石墨深色模式 |
| :---: | :---: |
| ![MaskVault Light Mode](./docs/screenshots/light-text-vault.png) | ![MaskVault Dark Mode](./docs/screenshots/dark-text-vault.png) |

## 为什么做 MaskVault？

每天把报错日志、配置文件、代码片段或截图发给 AI 时，一不小心就可能泄露 API Key、数据库密码、Webhook 机器人地址、银行卡号、邮箱、手机号、内网 IP 或本地用户名路径（例如 `C:\Users\你的名字\...`）。

现有开源方案多是命令行脚本或单一功能小工具。**MaskVault** 把两个最高频场景收进了一个开箱即用的清爽 Windows 桌面应用：

1. **可逆文本脱敏台**：将敏感值确定性地替换为 `<API_KEY_1>`、`<EMAIL_1>` 等占位符（保留键名和路径结构，方便 AI 理解），拿到 AI 回复后再**一键无损还原**。支持 `Ctrl+Enter` 快速脱敏、直接拖入本地文件（`.env` / `.log` / `.json` / 代码，最大 2 MB）、**回填左侧**一键串联验证和会话映射表实时检索。
2. **截图离线智能打码**：内置**系统截图**按钮（一键唤起 Windows `ms-screenclip:` 框选并自动回传），直接调用 Windows 11 系统原生 `Windows.Media.Ocr` 离线引擎（免下载大模型、零上传），点击任意框切换打码/放行，支持手动补框与单独删除，提供**双通道高斯模糊 / 像素马赛克 / 纯黑遮罩**导出干净 PNG。
3. **清爽 Fluent / Linear 界面**：支持**浅色 / 石墨深色 / 跟随系统**三模式无缝切换，内置中文与英文界面。

## 隐私与离线承诺

- **零网络请求**：生产环境 CSP 强制锁定 `connect-src 'none'`，不含任何遥测、统计或外部 CDN 字体。
- **仅存易失内存 + 空闲自动销毁**：脱敏映射表（原文 ↔ 占位符）只驻留在 RAM 中，退出即毁，也可设置空闲 `15 / 30 / 60` 分钟自动清空；本地 `settings.json` 仅保存规则开关、自定义词库、快捷键、主题和语言等非敏感配置。
- **临时文件即用即删**：送入 Windows OCR 引擎的临时图片在 `finally` 块中强制立即删除。
- **安全沙箱**：Electron 开启 `contextIsolation: true`、`nodeIntegration: false`、`sandbox: true`、`webSecurity: true`，通过强类型 Preload 暴露最小 IPC 接口。

## 内置识别规则（12 类）

| 规则 | 占位符 | 识别内容 |
| :--- | :--- | :--- |
| 私钥证书块 | `<PRIVATE_KEY_N>` | PEM 格式 RSA / EC / OpenSSH 私钥全文 |
| 数据库连接串 | `<CONN_STR_N>` | `postgres://`、`mysql://`、`mongodb://`、`redis://`、`amqp://`、`mssql://` |
| Webhook 机器人地址 | `<WEBHOOK_N>` | 飞书 / 钉钉 / 企业微信 / Slack / Discord 机器人回调地址 |
| JWT 令牌 | `<JWT_N>` | 标准三段式 JSON Web Token |
| API 密钥 | `<API_KEY_N>` | OpenAI、Anthropic、Stripe、GitHub、GitLab、Slack、AWS、阿里云、腾讯云、Google |
| 凭证赋值 / Bearer | `<SECRET_N>` | 仅脱敏 `Authorization: Bearer` 与带前缀的 `.env`/JSON 字段值（如 `MYSQL_PASSWORD=`、`JWT_SECRET=`、`REDIS_TOKEN=`） |
| 电子邮箱 | `<EMAIL_N>` | 常见电子邮箱地址 |
| 中国大陆身份证号 | `<ID_CARD_CN_N>` | 18 位身份证号码（GB 11643-1999 日期与 MOD 11-2 校验位双重验证） |
| 银行卡 / 信用卡号 | `<BANK_CARD_N>` | 16–19 位银行卡号（严格 Luhn 校验避免误伤普通订单号） |
| 中国大陆手机号 | `<PHONE_CN_N>` | 11 位手机号（兼容 `+86` 前缀） |
| IPv4 地址 | `<IP_ADDR_N>` | IPv4 地址（自动忽略 `127.0.0.1`、`0.0.0.0`、`255.255.255.255`） |
| 系统用户名路径 | `<USER_PATH_N>` | 仅脱敏 `C:\Users\<用户名>`、`/Users/<用户名>`、`/home/<用户名>` 中的用户名 |
| 自定义敏感词 | `<CUSTOM_N>` | 用户自定义公司名、项目代号、内部域名（最高优先级） |

## 全局快捷键（支持自定义录制）

| 默认快捷键 | 功能 |
| :--- | :--- |
| `Ctrl + Alt + M` | 一键脱敏剪贴板文本 |
| `Ctrl + Alt + R` | 一键还原剪贴板中的占位符 |
| `Ctrl + Alt + S` | 把剪贴板图片直接导入截图打码页 |

（在「规则与快捷键」页面点击任意快捷键键帽即可录制新组合键，也支持一键恢复默认。）

## 本地开发与打包

**环境要求**：Windows 10/11（自带 Windows OCR 语言包）、Node.js 20+。

```powershell
# 安装依赖
npm install

# 启动开发模式（Vite + Electron）
npm run dev

# 类型检查、单元测试与真实 WinRT OCR 验证
npm run typecheck
npm test
npm run verify:ocr

# 构建渲染进程与 Electron 主进程
npm run build

# 打包 Windows 应用目录版 / 单文件便携版
npm run package:dir
npm run package:portable
```

## 开源协议

MIT License — 详见 [LICENSE](./LICENSE)。
