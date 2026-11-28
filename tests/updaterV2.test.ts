import { describe, expect, it } from 'vitest';
import { pickPreferredAsset } from '../src/electron/updater/updateChecker';

describe('跨平台更新安装包挑选', () => {
  const assets = [
    { name: 'UniTune-Setup-1.2.0.exe', browser_download_url: 'https://github.com/lxd1313/UniTune/releases/download/v1.2.0/UniTune-Setup-1.2.0.exe' },
    { name: 'UniTune-1.2.0.dmg', browser_download_url: 'https://github.com/lxd1313/UniTune/releases/download/v1.2.0/UniTune-1.2.0.dmg' },
    { name: 'UniTune-1.2.0.AppImage', browser_download_url: 'https://github.com/lxd1313/UniTune/releases/download/v1.2.0/UniTune-1.2.0.AppImage' },
    { name: 'UniTune-win-x64.zip', browser_download_url: 'https://github.com/lxd1313/UniTune/releases/download/v1.2.0/UniTune-win-x64.zip' },
  ];

  it('按操作系统平台挑选对应安装资产', () => {
    expect(pickPreferredAsset(assets, 'win32')?.name).toBe('UniTune-Setup-1.2.0.exe');
    expect(pickPreferredAsset(assets, 'darwin')?.name).toBe('UniTune-1.2.0.dmg');
    expect(pickPreferredAsset(assets, 'linux')?.name).toBe('UniTune-1.2.0.AppImage');
  });
});
