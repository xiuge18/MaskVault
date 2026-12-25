# MaskVault

**100% offline Windows desktop station for reversible text redaction & intelligent screenshot masking — before you paste into any AI tool.**

[简体中文](./README.zh-CN.md) | **English**

---

## Why MaskVault?

Every day developers and office workers paste logs, configs, code snippets, and screenshots into AI assistants. One careless paste can leak API keys, database passwords, client emails, phone numbers, internal IPs, or local user paths.

Existing open-source tools are mostly CLI scripts or single-purpose utilities. **MaskVault** combines both workflows into one clean, offline Windows desktop app:

1. **Reversible Text Vault** — replaces sensitive values with deterministic placeholders like `<API_KEY_1>` or `<EMAIL_1>` so AI still understands structure, then **losslessly restores** the AI's reply back to the real values in one click.
2. **Offline Screenshot Redactor** — calls Windows 11's built-in `Windows.Media.Ocr` engine (zero model downloads, zero uploads) to detect sensitive regions on screenshots, lets you click any box to toggle masking or draw manual boxes, and copies/exports clean PNGs with Gaussian Blur, Mosaic, or Solid Bars.

## Privacy & Offline Architecture

- **Zero network requests**: production Content-Security-Policy enforces `connect-src 'none'` — no telemetry, no cloud APIs, no external fonts or CDNs.
- **Volatile RAM vault**: original secret mappings live strictly in memory and are wiped when you click **Destroy Vault** or close the app. Only non-sensitive preferences (rule toggles, custom watchwords, hotkeys, language, mask style) are saved to `settings.json`.
- **Auto-cleaned OCR temp files**: temporary images passed to `Windows.Media.Ocr` are deleted inside a `finally` block immediately after recognition.
- **Hardened Electron shell**: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`, typed IPC preload only.

## Built-in Detection Rules

| Rule | Placeholder | What it catches |
| :--- | :--- | :--- |
| Private Key Block | `<PRIVATE_KEY_N>` | PEM RSA / EC / OpenSSH private keys |
| Connection String | `<CONN_STR_N>` | `postgres://`, `mysql://`, `mongodb://`, `redis://`, `amqp://`, `mssql://` |
| JWT Token | `<JWT_N>` | Three-segment JSON Web Tokens |
| API Key | `<API_KEY_N>` | OpenAI, Anthropic, Stripe, GitHub, GitLab, Slack, AWS, Aliyun, Tencent, Google |
| Secret Assignment | `<SECRET_N>` | `Authorization: Bearer <val>` and `api_key`/`token`/`password` values (keys preserved) |
| Email Address | `<EMAIL_N>` | Standard email addresses |
| China Resident ID | `<ID_CARD_CN_N>` | 18-digit ID numbers with date validation |
| China Mobile Phone | `<PHONE_CN_N>` | 11-digit mobile numbers (`+86` optional) |
| IPv4 Address | `<IP_ADDR_N>` | IPv4 addresses (ignores `127.0.0.1`, `0.0.0.0`, `255.255.255.255`) |
| System User Path | `<USER_PATH_N>` | Username segment only in `C:\Users\<name>`, `/Users/<name>`, `/home/<name>` |
| Custom Watchwords | `<CUSTOM_N>` | User-defined company names, codenames, or internal domains |

## Global Shortcuts (Windows)

| Shortcut | Action |
| :--- | :--- |
| `Ctrl + Alt + M` | Redact clipboard text in place |
| `Ctrl + Alt + R` | Restore placeholders in clipboard text |
| `Ctrl + Alt + S` | Open clipboard image in Screenshot Redactor |

*(Can be toggled off anytime in **Rules & Keys** if a shortcut conflicts with another app.)*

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
