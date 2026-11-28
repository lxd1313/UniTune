import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AudioProxyServer } from '../electron/proxy/audioProxy';
import { MobileBridgeServer } from '../electron/server/mobileServer';
import { SourceRegistry } from '../electron/sources/registry';
import { AppStore } from '../electron/storage/appStore';
import { SecretStore, type Encryptor } from '../electron/storage/secretStore';
import { CloudSyncService } from '../electron/sync/cloudSync';

function createNodeAesEncryptor(dataDir: string): Encryptor {
  fs.mkdirSync(dataDir, { recursive: true });
  const keyPath = path.join(dataDir, '.master.key');
  let key: Buffer;
  if (fs.existsSync(keyPath)) {
    key = Buffer.from(fs.readFileSync(keyPath, 'utf8').trim(), 'hex');
    if (key.length !== 32) {
      key = crypto.randomBytes(32);
      fs.writeFileSync(keyPath, key.toString('hex'), { mode: 0o600 });
    }
  } else {
    key = crypto.randomBytes(32);
    fs.writeFileSync(keyPath, key.toString('hex'), { mode: 0o600 });
  }

  return {
    isAvailable: () => true,
    encryptString: (plainText: string) => {
      const iv = crypto.randomBytes(12);
      const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
      const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
      const tag = cipher.getAuthTag();
      return Buffer.concat([iv, tag, encrypted]);
    },
    decryptString: (cipherBuffer: Buffer) => {
      const iv = cipherBuffer.subarray(0, 12);
      const tag = cipherBuffer.subarray(12, 28);
      const payload = cipherBuffer.subarray(28);
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
      decipher.setAuthTag(tag);
      return Buffer.concat([decipher.update(payload), decipher.final()]).toString('utf8');
    },
  };
}

async function main() {
  const dataDir =
    process.env.UNITUNE_DATA_DIR || path.join(os.homedir(), '.unitune-server');
  const distDir = path.resolve(process.cwd(), 'dist');
  const pkgPath = path.resolve(process.cwd(), 'package.json');
  const appVersion = fs.existsSync(pkgPath)
    ? (JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { version?: string }).version || '1.1.0'
    : '1.1.0';

  const appStore = new AppStore(dataDir);
  const secretStore = new SecretStore(dataDir, createNodeAesEncryptor(dataDir));
  const audioProxy = new AudioProxyServer({
    cacheDir: path.join(dataDir, 'audio-cache'),
    getCacheConfig: () => appStore.getConfig().cache ?? { enabled: true, maxSizeMb: 512 },
  });
  await audioProxy.start();

  const registry = new SourceRegistry({ audioProxy, secretStore, appStore });
  const cloudSync = new CloudSyncService();

  const envPort = process.env.PORT ? Number.parseInt(process.env.PORT, 10) : undefined;
  const mobileServer = new MobileBridgeServer({
    appStore,
    secretStore,
    audioProxy,
    registry,
    cloudSync,
    distDir,
    appVersion,
  });

  const status = await mobileServer.start(envPort);
  if (!status.running) {
    console.error('合声 UniTune 独立服务端启动失败:', status.error);
    process.exit(1);
  }

  console.log('==============================================');
  console.log(`合声 UniTune 手机版独立服务端已启动 (v${appVersion})`);
  console.log(`监听端口: ${status.port}`);
  console.log(`访问口令: ${status.token}`);
  for (const url of status.urls) {
    console.log(`手机配对链接: ${url}`);
  }
  console.log('==============================================');

  const shutdown = async () => {
    await mobileServer.stop();
    await audioProxy.stop();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

void main();
