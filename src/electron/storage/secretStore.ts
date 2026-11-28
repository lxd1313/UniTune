import fs from 'node:fs';
import path from 'node:path';
import type { SourceId } from '../../shared/types';

export interface Encryptor {
  isAvailable: () => boolean;
  encryptString: (plainText: string) => Buffer;
  decryptString: (cipherBuffer: Buffer) => string;
}

export interface StoredCredential {
  cookie: string;
  userId?: string;
  nickname?: string;
  avatarUrl?: string;
  vipLabel?: string;
  updatedAt: number;
}

interface SecretFileShape {
  version: number;
  entries: Partial<Record<SourceId, string>>;
  kv?: Record<string, string>;
}

/**
 * 加密存储各音乐平台的登录态凭证与私有服务密钥，只把系统加密后的 base64 密文写入磁盘
 */
export class SecretStore {
  private readonly filePath: string;
  private readonly encryptor: Encryptor;
  private cache: Partial<Record<SourceId, StoredCredential>> = {};
  private kvCache: Record<string, string> = {};

  constructor(userDataDir: string, encryptor: Encryptor) {
    this.filePath = path.join(userDataDir, 'secrets.enc.json');
    this.encryptor = encryptor;
    this.loadAll();
  }

  private loadAll(): void {
    if (!fs.existsSync(this.filePath)) return;
    if (!this.encryptor.isAvailable()) return;

    try {
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as SecretFileShape;
      if (parsed?.entries) {
        for (const [source, b64] of Object.entries(parsed.entries)) {
          if (!b64) continue;
          try {
            const decrypted = this.encryptor.decryptString(Buffer.from(b64, 'base64'));
            const cred = JSON.parse(decrypted) as StoredCredential;
            if (cred && typeof cred.cookie === 'string') {
              this.cache[source as SourceId] = cred;
            }
          } catch {
            // 单条损坏或更换系统密钥时忽略该条目，避免阻塞应用启动
          }
        }
      }

      if (parsed?.kv && typeof parsed.kv === 'object') {
        for (const [k, b64] of Object.entries(parsed.kv)) {
          if (!b64) continue;
          try {
            const decrypted = this.encryptor.decryptString(Buffer.from(b64, 'base64'));
            this.kvCache[k] = decrypted;
          } catch {
            // 忽略损坏的 KV 条目
          }
        }
      }
    } catch {
      this.cache = {};
      this.kvCache = {};
    }
  }

  private flush(): void {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    if (!this.encryptor.isAvailable()) {
      throw new Error('当前系统安全加密接口不可用，已拒绝明文存储登录凭证');
    }

    const entries: Partial<Record<SourceId, string>> = {};
    for (const [source, cred] of Object.entries(this.cache)) {
      if (!cred) continue;
      const cipher = this.encryptor.encryptString(JSON.stringify(cred));
      entries[source as SourceId] = cipher.toString('base64');
    }

    const kv: Record<string, string> = {};
    for (const [key, val] of Object.entries(this.kvCache)) {
      if (!val) continue;
      const cipher = this.encryptor.encryptString(val);
      kv[key] = cipher.toString('base64');
    }

    const payload: SecretFileShape = { version: 2, entries, kv };
    const tmpPath = `${this.filePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), 'utf8');
    fs.renameSync(tmpPath, this.filePath);
  }

  get(source: SourceId): StoredCredential | undefined {
    return this.cache[source];
  }

  set(source: SourceId, cred: StoredCredential): void {
    this.cache[source] = cred;
    this.flush();
  }

  delete(source: SourceId): void {
    delete this.cache[source];
    this.flush();
  }

  getSecret(key: string): string | undefined {
    return this.kvCache[key];
  }

  setSecret(key: string, value: string): void {
    if (!value) {
      delete this.kvCache[key];
    } else {
      this.kvCache[key] = value;
    }
    this.flush();
  }

  deleteSecret(key: string): void {
    delete this.kvCache[key];
    this.flush();
  }

  hasSecret(key: string): boolean {
    return Boolean(this.kvCache[key]);
  }
}
