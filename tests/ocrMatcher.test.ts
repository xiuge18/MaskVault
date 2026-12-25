import { describe, expect, it } from 'vitest';
import { MaskVaultEngine } from '../src/core/vault';
import { matchOcrRegions } from '../src/core/ocrMatcher';
import { OcrLine } from '../src/core/types';

function word(text: string, x: number, y: number, width: number, height = 20) {
  return { text, x, y, width, height };
}

describe('matchOcrRegions', () => {
  it('detects split-token email and phone from zh-Hans-CN OCR output and unions bounds', () => {
    const engine = new MaskVaultEngine();
    const lines: OcrLine[] = [
      {
        text: '联 系 人 : alice @ example . com',
        x: 10,
        y: 10,
        width: 300,
        height: 24,
        words: [
          word('联', 10, 10, 20),
          word('系', 32, 10, 20),
          word('人', 54, 10, 20),
          word(':', 76, 10, 8),
          word('alice', 90, 10, 48),
          word('@', 142, 10, 16),
          word('example', 162, 10, 68),
          word('.', 232, 10, 8),
          word('com', 242, 10, 38),
        ],
      },
      {
        text: '手 机 138 0013 8000',
        x: 10,
        y: 50,
        width: 220,
        height: 24,
        words: [
          word('手', 10, 50, 20),
          word('机', 32, 50, 20),
          word('138', 60, 50, 36),
          word('0013', 100, 50, 48),
          word('8000', 152, 50, 48),
        ],
      },
    ];

    const regions = matchOcrRegions(lines, engine, {
      imageWidth: 600,
      imageHeight: 400,
      padding: 4,
    });

    const email = regions.find((r) => r.category === 'email');
    expect(email).toBeDefined();
    expect(email!.matchedText).toBe('alice@example.com');
    expect(email!.x).toBe(86);
    expect(email!.x + email!.width).toBe(284);

    const phone = regions.find((r) => r.category === 'phone_cn');
    expect(phone).toBeDefined();
    expect(phone!.matchedText).toBe('13800138000');
    expect(phone!.x).toBe(56);
    expect(phone!.x + phone!.width).toBe(204);
  });

  it('detects fragmented API keys and Chinese custom watchwords', () => {
    const engine = new MaskVaultEngine({
      customTerms: [
        {
          id: 'c1',
          term: '测试公司机密',
          prefix: 'SECRET_TERM',
          caseSensitive: false,
          enabled: true,
        },
      ],
    });
    const prefix = ['sk', 'proj', ''].join('-');
    const lines: OcrLine[] = [
      {
        text: `${prefix} TestKey123456 7890abcdef`,
        x: 10,
        y: 10,
        width: 320,
        height: 24,
        words: [
          word(prefix, 10, 10, 70),
          word('TestKey123456', 84, 10, 120),
          word('7890abcdef', 208, 10, 96),
        ],
      },
      {
        text: '测 试 公 司 机 密',
        x: 10,
        y: 50,
        width: 150,
        height: 24,
        words: [
          word('测', 10, 50, 20),
          word('试', 32, 50, 20),
          word('公', 54, 50, 20),
          word('司', 76, 50, 20),
          word('机', 98, 50, 20),
          word('密', 120, 50, 20),
        ],
      },
    ];

    const regions = matchOcrRegions(lines, engine, { imageWidth: 800, imageHeight: 400 });
    expect(regions.some((r) => r.category === 'api_key')).toBe(true);
    expect(regions.some((r) => r.category === 'custom' && r.matchedText === '测试公司机密')).toBe(
      true
    );
  });
});
