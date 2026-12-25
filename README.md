# MaskVault

[![CI](https://github.com/xiuge18/MaskVault/actions/workflows/ci.yml/badge.svg)](https://github.com/xiuge18/MaskVault/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/xiuge18/MaskVault)](https://github.com/xiuge18/MaskVault/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
![Platform](https://img.shields.io/badge/Platform-Windows%2010%2F11-0078D4)
![Offline](https://img.shields.io/badge/Runtime-100%25%20Offline-059669)

**100% offline Windows desktop station for reversible text redaction & intelligent screenshot masking — before you paste into any AI tool.**

[简体中文](./README.zh-CN.md) | **English**

---

## Screenshots

| Light Mode (Default) | Graphite Dark Mode |
| :---: | :---: |
| ![MaskVault Light Mode](./docs/screenshots/light-text-vault.png) | ![MaskVault Dark Mode](./docs/screenshots/dark-text-vault.png) |

## Why MaskVault?

Every day developers and office workers paste logs, configs, code snippets, and screenshots into AI assistants. One careless paste can leak API keys, database passwords, bot webhooks, bank cards, client emails, phone numbers, internal IPs, or local user paths.

Existing open-source tools are mostly CLI scripts or single-purpose utilities. **MaskVault** combines both workflows into one clean, offline Windows desktop app:

1. **Reversible Text Vault** — replaces sensitive values with deterministic placeholders like `<API_KEY_1>` or `<EMAIL_1>` so AI still understands structure, then **losslessly restores** the AI's reply back to the real values in one click. Supports `Ctrl+Enter` quick redaction, drag-and-drop local files (`.env`, `.log`, `.json`, code up to 2 MB), one-click **Use as Input** chaining, and live vault search filtering.
2. **Offline Screenshot Redactor** — includes a one-click **Snip Screen** launcher (`ms-screenclip:`) and calls Windows 11's built-in `Windows.Media.Ocr` engine (zero model downloads, zero uploads) to detect sensitive regions. Click any box to toggle masking, draw/delete manual boxes, and copy/export clean PNGs with true two-pass Gaussian Blur, Mosaic, or Solid Bars.
3. **Calm Fluent / Linear UI** — Light, Graphite Dark, and Auto-follow-system theme modes with instant switching, plus Chinese / English localization.

## Privacy & Offline Architecture

- **Zero network requests**: production Content-Security-Policy enforces `connect-src 'none'` — no telemetry, no cloud APIs, no external fonts or CDNs.
- **Volatile RAM vault + Idle auto-wipe**: original secret mappings live strictly in memory, wipe on exit or **Destroy Vault**, and can optionally auto-destroy after `15 / 30 / 60` minutes of inactivity. Only non-sensitive preferences (rule toggles, custom watchwords, hotkeys, language, theme, mask style) are saved to `settings.json`.
- **Auto-cleaned OCR temp files**: temporary images passed to `Windows.Media.Ocr` are deleted inside a `finally` block immediately after recognition.
- **Hardened Electron shell**: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`, typed IPC preload only.

## Built-in Detection Rules (12)

| Rule | Placeholder | What it catches |
| :--- | :--- | :--- |
| Private Key Block | `<PRIVATE_KEY_N>` | PEM RSA / EC / OpenSSH private keys |
| Connection String | `<CONN_STR_N>` | `postgres://`, `mysql://`, `mongodb://`, `redis://`, `amqp://`, `mssql://` |
| Webhook URL | `<WEBHOOK_N>` | Feishu, DingTalk, WeCom, Slack, and Discord bot webhook URLs |
| JWT Token | `<JWT_N>` | Three-segment JSON Web Tokens |
| API Key | `<API_KEY_N>` | OpenAI, Anthropic, Stripe, GitHub, GitLab, Slack, AWS, Aliyun, Tencent, Google |
| Secret Assignment | `<SECRET_N>` | `Authorization: Bearer <val>` and prefixed `.env` / JSON secrets like `MYSQL_PASSWORD=`, `JWT_SECRET=`, `REDIS_TOKEN=` (key names preserved) |
| Email Address | `<EMAIL_N>` | Standard email addresses |
| China Resident ID | `<ID_CARD_CN_N>` | 18-digit ID numbers with GB 11643-1999 date & MOD 11-2 checksum validation |
| Bank / Credit Card | `<BANK_CARD_N>` | 16–19 digit card numbers strictly validated with the Luhn checksum |
| China Mobile Phone | `<PHONE_CN_N>` | 11-digit mobile numbers (`+86` optional) |
| IPv4 Address | `<IP_ADDR_N>` | IPv4 addresses (ignores `127.0.0.1`, `0.0.0.0`, `255.255.255.255`) |
| System User Path | `<USER_PATH_N>` | Username segment only in `C:\Users\<name>`, `/Users/<name>`, `/home/<name>` |
| Custom Watchwords | `<CUSTOM_N>` | User-defined company names, codenames, or internal domains (highest priority) |

## Global Shortcuts (Customizable)

| Default Shortcut | Action |
| :--- | :--- |
| `Ctrl + Alt + M` | Redact clipboard text in place |
| `Ctrl + Alt + R` | Restore placeholders in clipboard text |
| `Ctrl + Alt + S` | Open clipboard image in Screenshot Redactor |

*(Click any keycap in **Rules & Keys** to record a custom shortcut, or reset to defaults anytime.)*

## Development & Build

**Requirements**: Windows 10/11 (with a Windows OCR language pack installed), Node.js 20+.

```powershell
# Install dependencies
npm install

# Run in development mode (Vite + Electron)
npm run dev

# Run typecheck, unit tests, and real Windows WinRT OCR check
npm run typecheck
npm test
npm run verify:ocr

# Build renderer + Electron bundles
npm run build

# Package Windows unpacked app / portable executable
npm run package:dir
npm run package:portable
```

## License

MIT — see [LICENSE](./LICENSE).
