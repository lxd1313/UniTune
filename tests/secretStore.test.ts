import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SecretStore, type Encryptor } from '../src/electron/storage/secretStore';

const xorEncryptor: Encryptor = {
  isAvailable: () => true,
  encryptString: (text) => Buffer.from(Buffer.from(text, 'utf8').map((b) => b ^ 0x5a)),
  decryptString: (buf) => Buffer.from(buf.map((b) => b ^ 0x5a)).toString('utf8'),
};

describe('SecretStore', () => {
  const dirs: string[] = [];

  afterEach(() => {
    for (const d of dirs) {
      fs.rmSync(d, { recursive: true, force: true });
    }
    dirs.length = 0;
  });

  it('密文落盘且不明文暴露 Cookie，重新加载可还原', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'unitune-secret-'));
    dirs.push(dir);

    const store1 = new SecretStore(dir, xorEncryptor);
    store1.set('netease', {
      cookie: 'MUSIC_U=super_secret_token_999',
      nickname: '测试用户',
      updatedAt: 1000,
    });

    const rawFile = fs.readFileSync(path.join(dir, 'secrets.enc.json'), 'utf8');
    expect(rawFile).not.toContain('super_secret_token_999');

    const store2 = new SecretStore(dir, xorEncryptor);
    expect(store2.get('netease')?.cookie).toBe('MUSIC_U=super_secret_token_999');
    expect(store2.get('netease')?.nickname).toBe('测试用户');

    store2.delete('netease');
    const store3 = new SecretStore(dir, xorEncryptor);
    expect(store3.get('netease')).toBeUndefined();
  });
});
