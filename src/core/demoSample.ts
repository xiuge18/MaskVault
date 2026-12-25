// Assemble synthetic demo API key at runtime to avoid false-positive secret-scanner alerts
const FAKE_DEMO_API_KEY = ['sk', 'proj', 'DemoFakeKey9876543210abcdefXYZ'].join('-');

export const DEMO_SAMPLE_ZH = `# 示例：发给 AI 排查报错前的配置与日志片段（均为虚构演示数据）
OPENAI_API_KEY=${FAKE_DEMO_API_KEY}
DATABASE_URL=postgres://app_admin:SuperFakePass!@192.168.10.42:5432/prod_orders
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkRlbW8ifQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c

[ERROR] 2026-12-25 01:12:08 Worker crashed at C:\\Users\\alex_dev\\projects\\order-service\\src\\db.ts:44
联系人邮箱: alice.wang@example-corp.cn
紧急联系电话: 13800138000
客户端IP: 10.24.8.15 (本地回环 127.0.0.1 会被自动保留)
备注：再次出现 alice.wang@example-corp.cn 时会复用同一个占位符！`;

export const DEMO_SAMPLE_EN = `# Sample config & crash log before pasting to an AI (all fake data)
OPENAI_API_KEY=${FAKE_DEMO_API_KEY}
DATABASE_URL=postgres://app_admin:SuperFakePass!@192.168.10.42:5432/prod_orders
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkRlbW8ifQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c

[ERROR] 2026-12-25 01:12:08 Worker crashed at C:\\Users\\alex_dev\\projects\\order-service\\src\\db.ts:44
Owner email: alice.wang@example-corp.cn
Phone: 13800138000
Client IP: 10.24.8.15 (localhost 127.0.0.1 stays untouched)
Note: Repeating alice.wang@example-corp.cn reuses the exact same placeholder.`;
