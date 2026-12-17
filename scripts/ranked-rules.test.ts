import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { renderRulesFile, rulesPath } from './ranked-rules.ts';

describe('กฎ Firebase ของแรงก์', () => {
  it('database.rules.json ตรงกับสูตรใน rank.ts (แก้สูตรแล้วรัน npm run ranked-rules + วางกฎใน Firebase Console)', () => {
    const cur = readFileSync(rulesPath, 'utf8').replace(/\r\n/g, '\n');
    expect(renderRulesFile(cur)).toBe(cur);
  });
});
