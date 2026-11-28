import { DEFAULT_EQ_CONFIG, EQ_FREQUENCIES, normalizeEqBands } from '@shared/eqPresets';
import type { EqConfig } from '@shared/types';

type AudioWithSinkId = HTMLAudioElement & {
  setSinkId?: (sinkId: string) => Promise<void>;
};

/**
 * 单例 Web Audio + 双通道 HTMLAudioElement 引擎
 * 支持 10 段均衡器、响度均衡（DynamicsCompressor）、切歌 Crossfade 淡入淡出及输出设备切换
 */
class AudioEngine {
  private decks: [HTMLAudioElement, HTMLAudioElement];
  private activeIdx: 0 | 1 = 0;
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private eqFilters: BiquadFilterNode[] = [];
  private deckSources: Array<MediaElementAudioSourceNode | null> = [null, null];
  private deckGains: Array<GainNode | null> = [null, null];

  private freqBuffer: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(128));
  private timeBuffer: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(128));
  private targetVolume = 0.78;
  private playbackRate = 1;
  private eqConfig: EqConfig = { ...DEFAULT_EQ_CONFIG };
  private fadeOutTimer: ReturnType<typeof setTimeout> | null = null;

  private endedCallback: (() => void) | null = null;
  private errorCallback: ((msg: string) => void) | null = null;
  private timeCallback: ((currentTime: number, duration: number) => void) | null = null;
  private stateCallback: ((playing: boolean) => void) | null = null;

  constructor() {
    this.decks = [new Audio(), new Audio()];
    this.decks.forEach((audio, idx) => {
      audio.crossOrigin = 'anonymous';
      audio.preload = 'auto';

      audio.addEventListener('timeupdate', () => {
        if (this.activeIdx !== idx) return;
        this.timeCallback?.(
          audio.currentTime || 0,
          Number.isFinite(audio.duration) ? audio.duration : 0
        );
      });
      audio.addEventListener('ended', () => {
        if (this.activeIdx !== idx) return;
        this.endedCallback?.();
      });
      audio.addEventListener('play', () => {
        if (this.activeIdx !== idx) return;
        this.stateCallback?.(true);
      });
      audio.addEventListener('pause', () => {
        if (this.activeIdx !== idx) return;
        this.stateCallback?.(false);
      });
      audio.addEventListener('error', () => {
        if (this.activeIdx !== idx) return;
        const code = audio.error?.code;
        this.errorCallback?.(
          code ? `音频加载失败 (错误码 ${code})` : '音频流无法加载'
        );
      });
    });
  }

  private get activeAudio(): HTMLAudioElement {
    return this.decks[this.activeIdx];
  }

  private ensureWebAudio(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      this.eqFilters = EQ_FREQUENCIES.map((freq, index) => {
        const filter = this.ctx!.createBiquadFilter();
        filter.frequency.value = freq;
        if (index === 0) {
          filter.type = 'lowshelf';
        } else if (index === EQ_FREQUENCIES.length - 1) {
          filter.type = 'highshelf';
        } else {
          filter.type = 'peaking';
          filter.Q.value = 1.4;
        }
        return filter;
      });

      this.compressor = this.ctx.createDynamicsCompressor();
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.82;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.targetVolume;

      for (let i = 0; i < this.eqFilters.length - 1; i++) {
        this.eqFilters[i].connect(this.eqFilters[i + 1]);
      }
      this.eqFilters[this.eqFilters.length - 1].connect(this.compressor);
      this.compressor.connect(this.analyser);
      this.analyser.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.decks.forEach((audio, idx) => {
        const srcNode = this.ctx!.createMediaElementSource(audio);
        const gainNode = this.ctx!.createGain();
        gainNode.gain.value = idx === this.activeIdx ? 1 : 0;
        srcNode.connect(gainNode);
        gainNode.connect(this.eqFilters[0]);
        this.deckSources[idx] = srcNode;
        this.deckGains[idx] = gainNode;
      });

      this.freqBuffer = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
      this.timeBuffer = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
      this.applyEqNodes();
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private applyEqNodes(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const bands = normalizeEqBands(this.eqConfig.bands);
    this.eqFilters.forEach((filter, idx) => {
      const gainVal = this.eqConfig.enabled ? bands[idx] : 0;
      filter.gain.setTargetAtTime(gainVal, now, 0.02);
    });

    if (this.compressor) {
      if (this.eqConfig.loudnessNormalization) {
        this.compressor.threshold.setTargetAtTime(-18, now, 0.03);
        this.compressor.knee.setTargetAtTime(12, now, 0.03);
        this.compressor.ratio.setTargetAtTime(4, now, 0.03);
        this.compressor.attack.setTargetAtTime(0.005, now, 0.03);
        this.compressor.release.setTargetAtTime(0.2, now, 0.03);
      } else {
        this.compressor.threshold.setTargetAtTime(0, now, 0.03);
        this.compressor.knee.setTargetAtTime(0, now, 0.03);
        this.compressor.ratio.setTargetAtTime(1, now, 0.03);
      }
    }
  }

  setEqConfig(cfg: EqConfig): void {
    this.eqConfig = {
      ...cfg,
      bands: normalizeEqBands(cfg.bands),
    };
    this.applyEqNodes();
  }

  async listOutputDevices(): Promise<Array<{ deviceId: string; label: string }>> {
    if (!navigator.mediaDevices?.enumerateDevices) return [];
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      return devices
        .filter((d) => d.kind === 'audiooutput')
        .map((d, idx) => ({
          deviceId: d.deviceId || 'default',
          label: d.label || `音频输出设备 ${idx + 1}`,
        }));
    } catch {
      return [];
    }
  }

  async setOutputDevice(deviceId: string): Promise<boolean> {
    this.eqConfig = { ...this.eqConfig, outputDeviceId: deviceId || 'default' };
    let applied = false;
    for (const audio of this.decks) {
      const target = audio as AudioWithSinkId;
      if (typeof target.setSinkId === 'function') {
        try {
          await target.setSinkId(deviceId || 'default');
          applied = true;
        } catch {
          // 忽略不支持或权限受限设备
        }
      }
    }
    return applied;
  }

  onTimeUpdate(cb: (currentTime: number, duration: number) => void): void {
    this.timeCallback = cb;
  }

  onEnded(cb: () => void): void {
    this.endedCallback = cb;
  }

  onError(cb: (msg: string) => void): void {
    this.errorCallback = cb;
  }

  onPlayState(cb: (playing: boolean) => void): void {
    this.stateCallback = cb;
  }

  async playUrl(url: string, startAtSec = 0): Promise<void> {
    this.ensureWebAudio();
    if (this.fadeOutTimer) {
      clearTimeout(this.fadeOutTimer);
      this.fadeOutTimer = null;
    }

    const prevIdx = this.activeIdx;
    const prevAudio = this.decks[prevIdx];
    const crossfadeSec = Math.max(0, Math.min(8, this.eqConfig.crossfadeSec || 0));
    const shouldCrossfade = crossfadeSec > 0 && !prevAudio.paused && Boolean(prevAudio.src);

    const nextIdx: 0 | 1 = shouldCrossfade ? (prevIdx === 0 ? 1 : 0) : prevIdx;
    const nextAudio = this.decks[nextIdx];
    this.activeIdx = nextIdx;

    nextAudio.src = url;
    nextAudio.playbackRate = this.playbackRate;

    if (startAtSec > 0) {
      const seekOnReady = () => {
        if (Number.isFinite(nextAudio.duration) && nextAudio.duration > startAtSec) {
          nextAudio.currentTime = startAtSec;
        }
      };
      nextAudio.addEventListener('loadedmetadata', seekOnReady, { once: true });
    } else {
      nextAudio.currentTime = 0;
    }

    if (this.ctx) {
      const now = this.ctx.currentTime;
      const nextGain = this.deckGains[nextIdx];
      const prevGain = this.deckGains[prevIdx];

      if (shouldCrossfade && nextGain && prevGain) {
        prevGain.gain.cancelScheduledValues(now);
        prevGain.gain.setValueAtTime(prevGain.gain.value, now);
        prevGain.gain.linearRampToValueAtTime(0, now + crossfadeSec);

        nextGain.gain.cancelScheduledValues(now);
        nextGain.gain.setValueAtTime(0.01, now);
        nextGain.gain.linearRampToValueAtTime(1, now + crossfadeSec);

        this.fadeOutTimer = setTimeout(() => {
          prevAudio.pause();
          prevAudio.removeAttribute('src');
          prevAudio.load();
        }, crossfadeSec * 1000 + 60);
      } else if (nextGain) {
        nextGain.gain.cancelScheduledValues(now);
        nextGain.gain.setValueAtTime(1, now);
        if (this.masterGain) {
          this.masterGain.gain.cancelScheduledValues(now);
          this.masterGain.gain.setValueAtTime(Math.min(0.02, this.targetVolume), now);
          this.masterGain.gain.linearRampToValueAtTime(this.targetVolume, now + 0.22);
        }
      }
    }

    await nextAudio.play();
  }

  async togglePlay(): Promise<boolean> {
    this.ensureWebAudio();
    if (this.activeAudio.paused) {
      await this.activeAudio.play();
      return true;
    }
    this.activeAudio.pause();
    return false;
  }

  async replayFromStart(): Promise<boolean> {
    if (!this.activeAudio.src) return false;
    this.ensureWebAudio();
    this.activeAudio.currentTime = 0;
    this.activeAudio.playbackRate = this.playbackRate;
    await this.activeAudio.play();
    return true;
  }

  pause(): void {
    this.decks.forEach((d) => d.pause());
  }

  seek(sec: number): void {
    if (Number.isFinite(this.activeAudio.duration) && this.activeAudio.duration > 0) {
      this.activeAudio.currentTime = Math.max(0, Math.min(sec, this.activeAudio.duration));
    }
  }

  setVolume(vol: number): void {
    this.targetVolume = Math.max(0, Math.min(1, vol));
    this.decks.forEach((d) => {
      d.volume = 1;
    });
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.targetVolume, this.ctx.currentTime, 0.03);
    } else {
      this.decks.forEach((d) => {
        d.volume = this.targetVolume;
      });
    }
  }

  setPlaybackRate(rate: number): void {
    this.playbackRate = rate;
    this.decks.forEach((d) => {
      d.playbackRate = rate;
    });
  }

  getFrequencyData(): Uint8Array {
    if (this.analyser) {
      this.analyser.getByteFrequencyData(this.freqBuffer);
    }
    return this.freqBuffer;
  }

  getTimeDomainData(): Uint8Array {
    if (this.analyser) {
      this.analyser.getByteTimeDomainData(this.timeBuffer);
    }
    return this.timeBuffer;
  }
}

export const audioEngine = new AudioEngine();
