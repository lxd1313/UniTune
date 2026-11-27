/**
 * 单例 Web Audio + HTMLAudioElement 引擎
 * 通过本地代理 CORS 头打通 AnalyserNode，为 4 套可视化动效提供 60fps 真实频谱与波形数据
 */
class AudioEngine {
  private audio: HTMLAudioElement;
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private gainNode: GainNode | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private freqBuffer: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(128));
  private timeBuffer: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(128));
  private targetVolume = 0.78;
  private playbackRate = 1;
  private endedCallback: (() => void) | null = null;
  private errorCallback: ((msg: string) => void) | null = null;
  private timeCallback: ((currentTime: number, duration: number) => void) | null = null;
  private stateCallback: ((playing: boolean) => void) | null = null;

  constructor() {
    this.audio = new Audio();
    this.audio.crossOrigin = 'anonymous';
    this.audio.preload = 'auto';

    this.audio.addEventListener('timeupdate', () => {
      this.timeCallback?.(
        this.audio.currentTime || 0,
        Number.isFinite(this.audio.duration) ? this.audio.duration : 0
      );
    });
    this.audio.addEventListener('ended', () => this.endedCallback?.());
    this.audio.addEventListener('play', () => this.stateCallback?.(true));
    this.audio.addEventListener('pause', () => this.stateCallback?.(false));
    this.audio.addEventListener('error', () => {
      const code = this.audio.error?.code;
      this.errorCallback?.(
        code ? `音频加载失败 (错误码 ${code})` : '音频流无法加载'
      );
    });
  }

  private ensureWebAudio(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.82;

      this.gainNode = this.ctx.createGain();
      this.gainNode.gain.value = this.targetVolume;

      this.sourceNode = this.ctx.createMediaElementSource(this.audio);
      this.sourceNode.connect(this.analyser);
      this.analyser.connect(this.gainNode);
      this.gainNode.connect(this.ctx.destination);

      this.freqBuffer = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
      this.timeBuffer = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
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

  async playUrl(url: string): Promise<void> {
    this.ensureWebAudio();
    this.audio.src = url;
    this.audio.currentTime = 0;
    this.audio.playbackRate = this.playbackRate;
    if (this.gainNode && this.ctx) {
      const now = this.ctx.currentTime;
      this.gainNode.gain.cancelScheduledValues(now);
      this.gainNode.gain.setValueAtTime(0.01, now);
      this.gainNode.gain.linearRampToValueAtTime(this.targetVolume, now + 0.25);
    }
    await this.audio.play();
  }

  async togglePlay(): Promise<boolean> {
    this.ensureWebAudio();
    if (this.audio.paused) {
      await this.audio.play();
      return true;
    }
    this.audio.pause();
    return false;
  }

  async replayFromStart(): Promise<boolean> {
    if (!this.audio.src) return false;
    this.ensureWebAudio();
    this.audio.currentTime = 0;
    this.audio.playbackRate = this.playbackRate;
    await this.audio.play();
    return true;
  }

  pause(): void {
    this.audio.pause();
  }

  seek(sec: number): void {
    if (Number.isFinite(this.audio.duration) && this.audio.duration > 0) {
      this.audio.currentTime = Math.max(0, Math.min(sec, this.audio.duration));
    }
  }

  setVolume(vol: number): void {
    this.targetVolume = Math.max(0, Math.min(1, vol));
    this.audio.volume = 1;
    if (this.gainNode && this.ctx) {
      this.gainNode.gain.setTargetAtTime(this.targetVolume, this.ctx.currentTime, 0.03);
    } else {
      this.audio.volume = this.targetVolume;
    }
  }

  setPlaybackRate(rate: number): void {
    this.playbackRate = rate;
    this.audio.playbackRate = rate;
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
