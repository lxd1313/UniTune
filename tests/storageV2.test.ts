import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { AppStore } from '../src/electron/storage/appStore';
import { SecretStore } from '../src/electron/storage/secretStore';
import type { Track } from '../src/shared/types';

function makeTrack(id: string, title = `Song ${id}`, artist = 'Artist'): Track {
  return {
    uid: `qq:${id}`,
    source: 'qq',
    sourceTrackId: id,
    title,
    artists: [artist],
    album: 'Album',
    durationSec: 210,
  };
}

describe('AppStore v2 与 SecretStore KV 加密测试', () => {
  const dirs: string[] = [];

  afterEach(() => {
    for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
    dirs.length = 0;
  });

  function createDir() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'unitune-v2-'));
    dirs.push(dir);
    return dir;
  }

  it('1. 播放历史聚合计数、时长累加与清空', () => {
    const dir = createDir();
    const store = new AppStore(dir);
    const t1 = makeTrack('1', '晴天', '周杰伦');
    const t2 = makeTrack('2', '七里香', '周杰伦');

    store.recordPlayHistory(t1, 0);
    store.recordPlayHistory(t1, 45);
    store.recordPlayHistory(t2, 0);

    const list = store.getPlayHistory();
    expect(list).toHaveLength(2);
    expect(list[0].track.uid).toBe('qq:2');
    expect(list[1].track.uid).toBe('qq:1');
    expect(list[1].playCount).toBe(1);
    expect(list[1].totalListenedSec).toBe(45);

    store.clearPlayHistory();
    expect(store.getPlayHistory()).toHaveLength(0);
  });

  it('2. 断点续播会话保存与重载恢复', () => {
    const dir = createDir();
    const store = new AppStore(dir);
    const t1 = makeTrack('10');
    const t2 = makeTrack('20');

    store.savePlaybackSession({
      queue: [t1, t2],
      currentIndex: 1,
      currentTimeSec: 88.5,
      updatedAt: 1700000000000,
    });

    const reloaded = new AppStore(dir).getPlaybackSession();
    expect(reloaded?.currentIndex).toBe(1);
    expect(reloaded?.currentTimeSec).toBe(88.5);
    expect(reloaded?.queue.map((t) => t.uid)).toEqual(['qq:10', 'qq:20']);
  });

  it('3. 自建歌单编辑、拖拽重排、去重与搜索历史', () => {
    const dir = createDir();
    const store = new AppStore(dir);
    const mix = store.createCustomPlaylist('初始歌单', '描述');
    const t1 = makeTrack('1', '稻香', '周杰伦');
    const t2 = makeTrack('2', '青花瓷', '周杰伦');
    const tDup: Track = { ...makeTrack('3', '稻香', '周杰伦'), uid: 'netease:3', source: 'netease' };

    store.addTrackToCustomPlaylist(mix.uid, t1);
    store.addTrackToCustomPlaylist(mix.uid, t2);
    store.addTrackToCustomPlaylist(mix.uid, tDup);

    const updated = store.updateCustomPlaylist(mix.uid, {
      name: '新名称',
      description: '新描述',
    });
    expect(updated.name).toBe('新名称');
    expect(updated.description).toBe('新描述');

    const reordered = store.reorderCustomPlaylistTracks(mix.uid, 0, 2);
    expect(reordered.tracks?.[2].uid).toBe('netease:3');

    const { playlist: deduped, removedCount } = store.deduplicateCustomPlaylist(mix.uid);
    expect(removedCount).toBe(1);
    expect(deduped.trackCount).toBe(2);

    const hist = store.addSearchHistory('周杰伦');
    expect(hist).toEqual(['周杰伦']);
    expect(store.addSearchHistory('陈奕迅')).toEqual(['陈奕迅', '周杰伦']);
    expect(store.clearSearchHistory()).toEqual([]);
  });

  it('4. v2 备份导出包含历史且不含敏感密码，SecretStore KV 加密独立存储', () => {
    const dir = createDir();
    const store = new AppStore(dir);
    store.recordPlayHistory(makeTrack('99'), 30);

    const secrets = new SecretStore(dir, {
      isAvailable: () => true,
      encryptString: (s) => Buffer.from(s, 'utf8'),
      decryptString: (b) => b.toString('utf8'),
    });
    secrets.setSecret('sync:webdav', 'super-secret-password');
    secrets.setSecret('nas:nas_1', 'nas-pass');

    expect(secrets.hasSecret('sync:webdav')).toBe(true);
    expect(secrets.getSecret('sync:webdav')).toBe('super-secret-password');

    const backup = store.exportBackup();
    expect(backup).not.toContain('super-secret-password');
    expect(backup).not.toContain('nas-pass');
    expect(JSON.parse(backup).version).toBe(2);
    expect(JSON.parse(backup).playHistory).toHaveLength(1);

    secrets.deleteSecret('sync:webdav');
    expect(secrets.hasSecret('sync:webdav')).toBe(false);
  });
});
