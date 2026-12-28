import { createRequire } from 'node:module';
import { describe, it, expect } from 'vitest';

const require = createRequire(import.meta.url);
const { isAllowedExternal } = require('../../src/main/links');

describe('isAllowedExternal', () => {
  it('apre solo https verso huggingface.co e xtremepc.it', () => {
    expect(isAllowedExternal('https://huggingface.co/unsloth/Qwen3-8B-GGUF')).toBe(true);
    expect(isAllowedExternal('https://huggingface.co/models?search=qwen&other=gguf')).toBe(true);
    expect(isAllowedExternal('https://xtremepc.it/download#xtreme-ai-advisor')).toBe(true);
  });

  it('rifiuta http, altri siti, credenziali, porte e siti che somigliano', () => {
    for (const url of [
      'http://huggingface.co/x',
      'https://www.huggingface.co/x',
      'https://example.com/',
      'https://huggingface.co.evil.com/x',
      'https://evilhuggingface.co/x',
      'https://xtremepc.it.example.com/',
      'https://user:pw@huggingface.co/x',
      'https://user@xtremepc.it/',
      'https://huggingface.co:8443/x',
      'file:///etc/passwd',
      'javascript:alert(1)',
      'non un link',
      '',
      null,
      42,
    ]) expect(isAllowedExternal(url), String(url)).toBe(false);
  });
});
