import { describe, expect, it } from 'vitest';
import { MaskVaultEngine } from '../src/core/vault';

describe('MaskVaultEngine', () => {
  it('redacts and losslessly restores all built-in categories', () => {
    const engine = new MaskVaultEngine();
    // Assemble synthetic test tokens at runtime to avoid secret-scanner false positives
    const pemHeader = ['-----BEGIN', 'RSA PRIVATE KEY-----'].join(' ');
    const pemFooter = ['-----END', 'RSA PRIVATE KEY-----'].join(' ');
    const pemKey = [
      pemHeader,
      'MIIEowIBAAKCAQEA0fakeTestKeyData1234567890',
      pemFooter,
    ].join('\n');
    const fakeOpenAi = ['sk', 'proj', 'AbCdEf1234567890xyz987654'].join('-');
    const fakeGh = ['ghp', '1234567890abcdefghijklmnopqrstuv'].join('_');
    const fakeAli = ['LTAI', '5tAbCdEf1234567890ab'].join('');
    const fakeTx = ['AKID', 'AbCdEf1234567890AbCdEf123456'].join('');
    const fakeGoogle = ['AIza', 'SyAbCdEf1234567890AbCdEf1234567890'].join('');

    const input = [
      pemKey,
      'DB=postgres://admin:s3cr3t@192.168.10.22:5432/prod',
      'TOKEN=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abc123def456',
      `OPENAI=${fakeOpenAi}`,
      `GH=${fakeGh}`,
      `ALI=${fakeAli}`,
      `TX=${fakeTx}`,
      `GKEY=${fakeGoogle}`,
      'Authorization: Bearer myCustomBearerToken99',
      'password=SuperSecretPassword1!',
      'Email: alice.wang@acme-corp.com',
      'ID: 11010519491231002X',
      'Phone: +86-13800138000',
      'Server: 10.24.8.15',
      'WinPath: C:\\Users\\alex_dev\\repo\\app.ts',
      'UnixPath: /home/bob_dev/work/main.py',
    ].join('\n');

    const result = engine.redact(input);
    expect(result.matchesFound).toBeGreaterThanOrEqual(16);

    // Originals must not leak
    expect(result.redactedText).not.toContain(pemHeader);
    expect(result.redactedText).not.toContain('postgres://admin:s3cr3t@');
    expect(result.redactedText).not.toContain(fakeOpenAi);
    expect(result.redactedText).not.toContain(fakeGh);
    expect(result.redactedText).not.toContain('myCustomBearerToken99');
    expect(result.redactedText).not.toContain('SuperSecretPassword1!');
    expect(result.redactedText).not.toContain('alice.wang@acme-corp.com');
    expect(result.redactedText).not.toContain('11010519491231002X');
    expect(result.redactedText).not.toContain('13800138000');
    expect(result.redactedText).not.toContain('10.24.8.15');
    expect(result.redactedText).not.toContain('alex_dev');
    expect(result.redactedText).not.toContain('bob_dev');

    // Structural labels/paths preserved via capture-group redaction
    expect(result.redactedText).toContain('Authorization: Bearer <SECRET_');
    expect(result.redactedText).toContain('password=<SECRET_');
    expect(result.redactedText).toContain('C:\\Users\\<USER_PATH_');
    expect(result.redactedText).toContain('\\repo\\app.ts');
    expect(result.redactedText).toContain('/home/<USER_PATH_');
    expect(result.redactedText).toContain('/work/main.py');

    // Round-trip restore is 100% lossless
    const restored = engine.restore(result.redactedText);
    expect(restored.restoredText).toBe(input);
    expect(restored.unresolvedPlaceholders).toEqual([]);
  });

  it('reuses placeholders deterministically and stays idempotent', () => {
    const engine = new MaskVaultEngine();
    const text = 'Contact alice@example.com or CC alice@example.com and bob@example.com';
    const r1 = engine.redact(text);

    expect(r1.redactedText).toBe('Contact <EMAIL_1> or CC <EMAIL_1> and <EMAIL_2>');
    expect(r1.newEntries).toBe(2);
    expect(r1.reusedEntries).toBe(1);

    // Running redact again does not double-wrap placeholders
    const r2 = engine.redact(r1.redactedText);
    expect(r2.redactedText).toBe(r1.redactedText);
    expect(r2.matchesFound).toBe(0);
  });

  it('ignores localhost IPs, dummy secret values, and Public/Default user dirs', () => {
    const engine = new MaskVaultEngine();
    const text = [
      'localhost=127.0.0.1 bind=0.0.0.0 mask=255.255.255.255',
      'password=changeme token=example api_key=<YOUR_KEY>',
      'C:\\Users\\Public\\Documents C:\\Users\\Default\\AppData',
    ].join('\n');

    const res = engine.redact(text);
    expect(res.matchesFound).toBe(0);
    expect(res.redactedText).toBe(text);
  });

  it('supports custom watchwords with highest priority and custom prefix', () => {
    const engine = new MaskVaultEngine({
      customTerms: [
        {
          id: 't1',
          term: 'StarlightCorp',
          prefix: 'COMPANY',
          caseSensitive: false,
          enabled: true,
        },
      ],
    });
    const r = engine.redact('Report for starlightcorp and STARLIGHTCORP.');
    expect(r.redactedText).toBe('Report for <COMPANY_1> and <COMPANY_2>.');
    expect(engine.restore(r.redactedText).restoredText).toBe(
      'Report for starlightcorp and STARLIGHTCORP.'
    );
  });

  it('handles AI-edited replies, unresolved placeholders, remove, and clear', () => {
    const engine = new MaskVaultEngine();
    const fakeKey = ['sk', 'proj', 'AbCdEf1234567890xyz9'].join('-');
    const r = engine.redact(`Email alice@corp.io with key ${fakeKey}`);
    expect(r.redactedText).toContain('<EMAIL_1>');
    expect(r.redactedText).toContain('<API_KEY_1>');

    const aiReply = 'Please send <EMAIL_1> the rotated key <API_KEY_1> (old: <API_KEY_9>).';
    const restored = engine.restore(aiReply);
    expect(restored.restoredText).toBe(
      `Please send alice@corp.io the rotated key ${fakeKey} (old: <API_KEY_9>).`
    );
    expect(restored.unresolvedPlaceholders).toEqual(['<API_KEY_9>']);

    expect(engine.removePlaceholder('<EMAIL_1>')).toBe(true);
    expect(engine.getSnapshot().totalEntries).toBe(1);

    engine.clear();
    expect(engine.getSnapshot().totalEntries).toBe(0);
    expect(engine.restore('<API_KEY_1>').restoredText).toBe('<API_KEY_1>');
  });

  it('respects rule enable/disable toggles', () => {
    const engine = new MaskVaultEngine({
      ruleOverrides: { email: false },
    });
    const res = engine.redact('alice@example.com 13800138000');
    expect(res.redactedText).toBe('alice@example.com <PHONE_CN_1>');
  });

  it('catches prefixed env/config secrets while preserving key names', () => {
    const engine = new MaskVaultEngine();
    const input = [
      'MYSQL_PASSWORD=MyFakeDbPass99',
      'JWT_SECRET=anotherFakeJwtSecret88',
      'REDIS_TOKEN=redisFakeTokenValue77',
      'GITHUB_API_KEY=ghFakeEnvKeyValue66',
    ].join('\n');
    const res = engine.redact(input);
    expect(res.matchesFound).toBe(4);
    expect(res.redactedText).toContain('MYSQL_PASSWORD=<SECRET_');
    expect(res.redactedText).toContain('JWT_SECRET=<SECRET_');
    expect(res.redactedText).toContain('REDIS_TOKEN=<SECRET_');
    expect(res.redactedText).toContain('GITHUB_API_KEY=<SECRET_');
    expect(engine.restore(res.redactedText).restoredText).toBe(input);
  });

  it('validates CN ID checksum and Luhn bank card numbers to avoid false positives', () => {
    const engine = new MaskVaultEngine();
    const input = [
      'ValidID=11010519491231002X',
      'FakeID=110101199001011234',
      'ValidCard=4111-1111-1111-1111',
      'InvalidCard=4111-1111-1111-1112',
    ].join('\n');
    const res = engine.redact(input);
    expect(res.redactedText).toContain('ValidID=<ID_CARD_CN_1>');
    expect(res.redactedText).toContain('FakeID=110101199001011234');
    expect(res.redactedText).toContain('ValidCard=<BANK_CARD_1>');
    expect(res.redactedText).toContain('InvalidCard=4111-1111-1111-1112');
    expect(engine.restore(res.redactedText).restoredText).toBe(input);
  });

  it('redacts bot webhook URLs cleanly', () => {
    const engine = new MaskVaultEngine();
    const feishu = ['https://open.feishu.cn', 'open-apis/bot/v2/hook', '11111111-2222-3333-4444-555555555555'].join('/');
    const dingtalk = 'https://oapi.dingtalk.com/robot/send?access_token=abcdef1234567890';
    const wecom = 'https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=12345678-aaaa-bbbb-cccc-123456789012';
    const slack = ['https://hooks.slack.com', 'services', 'T00000000', 'B00000000', 'XXXXXXXXXXXXXXXXXXXXXXXX'].join('/');
    const discord = ['https://discord.com', 'api/webhooks', '123456789012345678', 'fakeDiscordWebhookToken12345'].join('/');
    const input = [feishu, dingtalk, wecom, slack, discord].join('\n');
    const res = engine.redact(input);
    expect(res.matchesFound).toBe(5);
    expect(res.countsByCategory.webhook_url).toBe(5);
    expect(engine.restore(res.redactedText).restoredText).toBe(input);
  });
});
