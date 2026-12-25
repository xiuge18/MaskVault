import { RedactionRule } from './types';

const DUMMY_SECRET_VALUES = new Set([
  'example',
  'changeme',
  'change_me',
  'change-me',
  'your_key',
  'your_api_key',
  'your-api-key',
  'your_token',
  'your-token',
  'your_password',
  'your-password',
  'placeholder',
  'redacted',
  'none',
  'null',
  'undefined',
  'true',
  'false',
  'test',
  'dummy',
  'xxx',
  'xxxx',
  'xxxxx',
]);

const EXCLUDED_IPS = new Set([
  '127.0.0.1',
  '0.0.0.0',
  '255.255.255.255',
]);

const EXCLUDED_USERNAMES = new Set([
  'public',
  'default',
  'default user',
  'all users',
  'administrator',
  'shared',
  'root',
  'guest',
]);

function isRealSecretValue(val: string): boolean {
  const cleaned = val.trim().replace(/^['"`]|['"`]$/g, '');
  if (cleaned.length < 4) return false;
  if (/^<[^>]+>$/.test(cleaned)) return false;
  if (/^\$\{[^}]+\}$/.test(cleaned)) return false;
  if (/^\$[A-Z_][A-Z0-9_]*$/.test(cleaned)) return false;
  if (DUMMY_SECRET_VALUES.has(cleaned.toLowerCase())) return false;
  if (/^\*+$/.test(cleaned) || /^\.+$/.test(cleaned) || /^x+$/i.test(cleaned)) return false;
  return true;
}

function isValidIpv4(ip: string): boolean {
  if (EXCLUDED_IPS.has(ip)) return false;
  const parts = ip.split('.');
  if (parts.length !== 4) return false;
  for (const part of parts) {
    if (part.length > 1 && part.startsWith('0')) return false;
    const n = Number(part);
    if (!Number.isInteger(n) || n < 0 || n > 255) return false;
  }
  return true;
}

const CN_ID_WEIGHTS = [7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2];
const CN_ID_CHECK_CODES = '10X98765432';

function isValidCnIdCard(id: string): boolean {
  const upper = id.toUpperCase();
  if (!/^\d{17}[\dX]$/.test(upper)) return false;
  const year = Number(upper.slice(6, 10));
  const month = Number(upper.slice(10, 12));
  const day = Number(upper.slice(12, 14));
  if (year < 1900 || year > 2099) return false;
  if (month < 1 || month > 12) return false;
  if (day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return false;
  }
  // GB 11643-1999 MOD 11-2 checksum validation to prevent false positives on random 18-digit IDs
  let sum = 0;
  for (let i = 0; i < 17; i++) {
    sum += Number(upper[i]) * CN_ID_WEIGHTS[i];
  }
  return CN_ID_CHECK_CODES[sum % 11] === upper[17];
}

function isValidLuhnCard(raw: string): boolean {
  const digits = raw.replace(/[\s-]/g, '');
  if (!/^\d{16,19}$/.test(digits)) return false;
  // Reject repeated single-digit placeholders like 0000... or 1111...
  if (/^(\d)\1+$/.test(digits)) return false;
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let digit = Number(digits[i]);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

function isValidUsername(name: string): boolean {
  const trimmed = name.trim();
  if (trimmed.length < 2) return false;
  if (/^<[^>]+>$/.test(trimmed)) return false;
  if (EXCLUDED_USERNAMES.has(trimmed.toLowerCase())) return false;
  return true;
}

export const BUILT_IN_RULES: RedactionRule[] = [
  {
    id: 'private_key',
    prefix: 'PRIVATE_KEY',
    labelZh: '私钥证书块',
    labelEn: 'Private Key Block',
    descriptionZh: '识别 PEM 格式的 RSA / EC / OpenSSH 私钥全文',
    descriptionEn: 'Matches PEM-encoded RSA, EC, and OpenSSH private key blocks',
    example: '-----BEGIN RSA PRIVATE KEY----- ...',
    priority: 10,
    enabledByDefault: true,
    patterns: [
      {
        regex:
          /-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----[\s\S]*?-----END (?:[A-Z0-9 ]+ )?PRIVATE KEY-----/g,
      },
    ],
  },
  {
    id: 'connection_string',
    prefix: 'CONN_STR',
    labelZh: '数据库连接串',
    labelEn: 'Connection String',
    descriptionZh: '识别 Postgres / MySQL / MongoDB / Redis / AMQP / MSSQL 带凭证或主机连接 URI',
    descriptionEn: 'Matches database and broker connection URIs with credentials or hosts',
    example: 'postgres://admin:secret@db.internal:5432/app',
    priority: 20,
    enabledByDefault: true,
    patterns: [
      {
        regex:
          /\b(?:postgres(?:ql)?|mysql|mariadb|mongodb(?:\+srv)?|rediss?|amqps?|mssql|sqlserver):\/\/[^\s"'<>`,;)]+/gi,
      },
    ],
  },
  {
    id: 'webhook_url',
    prefix: 'WEBHOOK',
    labelZh: 'Webhook 机器人地址',
    labelEn: 'Webhook URL',
    descriptionZh: '识别飞书 / 钉钉 / 企业微信 / Slack / Discord 机器人回调地址',
    descriptionEn: 'Matches Feishu, DingTalk, WeCom, Slack, and Discord bot webhook URLs',
    example: 'https://open.feishu.cn/open-apis/bot/v2/hook/...',
    priority: 25,
    enabledByDefault: true,
    patterns: [
      {
        regex:
          /https:\/\/(?:hooks\.slack\.com\/services\/[A-Za-z0-9/_-]+|discord(?:app)?\.com\/api\/webhooks\/\d+\/[A-Za-z0-9._-]+|open\.feishu\.cn\/open-apis\/bot\/v2\/hook\/[A-Za-z0-9-]+|oapi\.dingtalk\.com\/robot\/send\?access_token=[A-Za-z0-9_-]+|qyapi\.weixin\.qq\.com\/cgi-bin\/webhook\/send\?key=[A-Za-z0-9-]+)/gi,
      },
    ],
  },
  {
    id: 'jwt',
    prefix: 'JWT',
    labelZh: 'JWT 令牌',
    labelEn: 'JWT Token',
    descriptionZh: '识别标准三段式 JSON Web Token',
    descriptionEn: 'Matches standard three-segment JSON Web Tokens',
    example: 'eyJhbGciOi...eyJzdWIi...signature',
    priority: 30,
    enabledByDefault: true,
    patterns: [
      {
        regex: /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g,
      },
    ],
  },
  {
    id: 'api_key',
    prefix: 'API_KEY',
    labelZh: 'API 密钥',
    labelEn: 'API Key',
    descriptionZh: '识别 OpenAI / Anthropic / Stripe / GitHub / GitLab / Slack / AWS / 阿里云 / 腾讯云 / Google 密钥',
    descriptionEn: 'Matches OpenAI, Anthropic, Stripe, GitHub, GitLab, Slack, AWS, Aliyun, Tencent, and Google keys',
    example: 'sk-proj-AbCdEf123456...',
    priority: 40,
    enabledByDefault: true,
    patterns: [
      // OpenAI / Anthropic / generic sk- keys
      { regex: /\bsk-(?:proj-|ant-|admin-|svcacct-)?[A-Za-z0-9_-]{16,}\b/g },
      // Stripe live/test keys
      { regex: /\b(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]{16,}\b/g },
      // GitHub tokens
      { regex: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/g },
      { regex: /\bgithub_pat_[A-Za-z0-9_]{22,}\b/g },
      // GitLab tokens
      { regex: /\bglpat-[A-Za-z0-9_-]{16,}\b/g },
      // Slack tokens
      { regex: /\bxox[baprs]-[A-Za-z0-9-]{16,}\b/g },
      // AWS Access Key ID
      { regex: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g },
      // Aliyun AccessKey ID
      { regex: /\bLTAI[A-Za-z0-9]{16,24}\b/g },
      // Tencent Cloud SecretId
      { regex: /\bAKID[A-Za-z0-9]{20,40}\b/g },
      // Google API Key
      { regex: /\bAIza[0-9A-Za-z_-]{30,45}\b/g },
    ],
  },
  {
    id: 'secret_assignment',
    prefix: 'SECRET',
    labelZh: '凭证赋值 / Bearer',
    labelEn: 'Secret Assignment / Bearer',
    descriptionZh: '仅脱敏 Authorization Bearer 令牌或 api_key / secret / token / password 等字段的值，保留键名结构',
    descriptionEn: 'Redacts only the value portion of Bearer headers and secret/token/password assignments',
    example: 'Authorization: Bearer <SECRET_1>',
    priority: 50,
    enabledByDefault: true,
    patterns: [
      {
        regex: /\bAuthorization\s*:\s*Bearer\s+([^\s"'`,;]+)/gi,
        captureGroup: 1,
        validate: isRealSecretValue,
      },
      {
        regex:
          /\b[A-Za-z0-9_-]*(?:api[_-]?key|api[_-]?secret|access[_-]?token|auth[_-]?token|refresh[_-]?token|client[_-]?secret|secret[_-]?key|secret|token|password|passwd|pwd)\b["']?\s*[:=]\s*["']?([^\s"'`,;}\]]{4,})/gi,
        captureGroup: 1,
        validate: isRealSecretValue,
      },
    ],
  },
  {
    id: 'email',
    prefix: 'EMAIL',
    labelZh: '电子邮箱',
    labelEn: 'Email Address',
    descriptionZh: '识别常见电子邮箱地址',
    descriptionEn: 'Matches standard email addresses',
    example: 'alice@company.com',
    priority: 60,
    enabledByDefault: true,
    patterns: [
      {
        regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
      },
    ],
  },
  {
    id: 'id_card_cn',
    prefix: 'ID_CARD_CN',
    labelZh: '中国大陆身份证号',
    labelEn: 'China Resident ID',
    descriptionZh: '识别 18 位中国大陆身份证号码（GB 11643-1999 日期与校验位双重验证）',
    descriptionEn: 'Matches 18-digit Chinese resident ID numbers with GB 11643-1999 checksum validation',
    example: '11010519491231002X',
    priority: 70,
    enabledByDefault: true,
    patterns: [
      {
        regex: /(?<!\d)\d{17}[\dXx](?!\d)/g,
        validate: isValidCnIdCard,
      },
    ],
  },
  {
    id: 'bank_card',
    prefix: 'BANK_CARD',
    labelZh: '银行卡 / 信用卡号',
    labelEn: 'Bank / Credit Card',
    descriptionZh: '识别 16–19 位银行卡号（严格通过 Luhn 校验避免误伤普通订单号）',
    descriptionEn: 'Matches 16–19 digit bank/credit card numbers verified with the Luhn checksum',
    example: '4111-1111-1111-1111',
    priority: 75,
    enabledByDefault: true,
    patterns: [
      {
        regex: /(?<!\d)\d{4}(?:[ -]\d{4}){3}(?:[ -]?\d{1,3})?(?!\d)|(?<!\d)\d{16,19}(?!\d)/g,
        validate: isValidLuhnCard,
      },
    ],
  },
  {
    id: 'phone_cn',
    prefix: 'PHONE_CN',
    labelZh: '中国大陆手机号',
    labelEn: 'China Mobile Phone',
    descriptionZh: '识别 11 位中国大陆手机号（兼容 +86 前缀）',
    descriptionEn: 'Matches Chinese mainland mobile numbers (with optional +86 prefix)',
    example: '13800138000',
    priority: 80,
    enabledByDefault: true,
    patterns: [
      {
        regex: /(?<!\d)(?:\+?86[- ]?)?1[3-9]\d{9}(?!\d)/g,
      },
    ],
  },
  {
    id: 'ip_address',
    prefix: 'IP_ADDR',
    labelZh: 'IPv4 地址',
    labelEn: 'IPv4 Address',
    descriptionZh: '识别 IPv4 地址（自动忽略 127.0.0.1 / 0.0.0.0 / 255.255.255.255）',
    descriptionEn: 'Matches IPv4 addresses (excluding 127.0.0.1, 0.0.0.0, and 255.255.255.255)',
    example: '192.168.10.42',
    priority: 90,
    enabledByDefault: true,
    patterns: [
      {
        regex: /(?<![\d.])(?:\d{1,3}\.){3}\d{1,3}(?![\d.])/g,
        validate: isValidIpv4,
      },
    ],
  },
  {
    id: 'user_path',
    prefix: 'USER_PATH',
    labelZh: '系统用户名路径',
    labelEn: 'System User Path',
    descriptionZh: '仅脱敏 C:\\Users\\<用户名> 或 /home/<用户名> / /Users/<用户名> 中的用户名段',
    descriptionEn: 'Redacts only the username segment in Windows and Unix home paths',
    example: 'C:\\Users\\<USER_PATH_1>\\project',
    priority: 100,
    enabledByDefault: true,
    patterns: [
      {
        regex: /\b[A-Za-z]:\\Users\\([^\\/:*?"<>|\r\n]+)(?=\\|$|[\s"'`,;)\]])/gi,
        captureGroup: 1,
        validate: isValidUsername,
      },
      {
        regex: /(?:^|[\s"'`(=:])\/(?:Users|home)\/([^\\/:*?"<>|\r\n\s]+)(?=\/|$|[\s"'`,;)\]])/g,
        captureGroup: 1,
        validate: isValidUsername,
      },
    ],
  },
];

export const BUILT_IN_RULE_MAP = new Map<string, RedactionRule>(
  BUILT_IN_RULES.map((rule) => [rule.id, rule])
);
