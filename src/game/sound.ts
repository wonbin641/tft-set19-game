/**
 * 세트 19: 프리즘 투어 다성부 폴리포닉 Web Audio 신디사이저 + 필터링 노이즈 타격음 + 무대 BGM 루프 엔진
 */
class HextechSoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  public muted = false;
  public bgmPlaying = false;
  public volume = 0.38;

  /** 모바일(iOS Safari / Android Chrome) 첫 터치 시 오디오 컨텍스트 잠금 해제 */
  public unlock(): void {
    this.ensureContext();
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
    }
    if (!this.noiseBuf && this.ctx) {
      const sampleRate = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, Math.floor(sampleRate * 0.4), sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuf = buf;
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = "triangle",
    delay = 0,
    gainScale = 1,
    endFreq?: number,
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(25, endFreq), now + duration);
    }
    const peak = Math.max(0.001, this.volume * gainScale * 0.24);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peak, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  /** 밴드패스/로우패스 노이즈 타격 퍼커션 (검격, 화살 바람, 치명타 파열음, 모루 단조음) */
  private playFilteredNoise(
    filterType: BiquadFilterType,
    centerFreq: number,
    q: number,
    duration: number,
    delay = 0,
    gainScale = 1,
  ) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuf) return;
    const now = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(centerFreq, now);
    filter.Q.setValueAtTime(q, now);

    const gain = ctx.createGain();
    const peak = Math.max(0.001, this.volume * gainScale * 0.22);
    gain.gain.setValueAtTime(peak, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  /** 세트 19 프리즘 투어 신스웨이브 무대 앰비언트 BGM 온/오프 */
  toggleBgm(): boolean {
    if (this.bgmPlaying) {
      this.stopBgm();
      return false;
    }
    this.bgmPlaying = true;
    this.bgmStep = 0;
    const bassNotes = [110, 110, 130.81, 146.83, 164.81, 164.81, 146.83, 130.81];
    const arpNotes = [440, 523.25, 659.25, 783.99, 659.25, 523.25, 587.33, 659.25];

    this.bgmTimer = window.setInterval(() => {
      if (this.muted || !this.bgmPlaying) return;
      const step = this.bgmStep % 8;
      this.bgmStep++;
      this.playTone(bassNotes[step], 0.26, "sawtooth", 0, 0.2, bassNotes[step] * 0.98);
      this.playTone(arpNotes[step], 0.18, "sine", 0.02, 0.16);
      if (step % 2 === 0) {
        this.playTone(65, 0.09, "sine", 0, 0.35, 32); // 킥 드럼
      } else {
        this.playFilteredNoise("highpass", 4200, 1.2, 0.05, 0, 0.15); // 하이햇
      }
    }, 280);
    return true;
  }

  stopBgm() {
    this.bgmPlaying = false;
    if (this.bgmTimer !== null) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  buy() {
    // 금속 골드 코인 클링크 + 크리스탈 벨
    this.playFilteredNoise("bandpass", 3600, 4, 0.045, 0, 0.45);
    this.playTone(783.99, 0.08, "triangle", 0, 0.75);
    this.playTone(1174.66, 0.14, "sine", 0.045, 0.9);
  }

  sell() {
    // 동전 주머니 드롭 사운드
    this.playFilteredNoise("bandpass", 2800, 3, 0.06, 0, 0.5);
    this.playTone(987.77, 0.07, "triangle", 0, 0.7);
    this.playTone(659.25, 0.11, "sine", 0.045, 0.75);
    this.playTone(523.25, 0.14, "triangle", 0.09, 0.65);
  }

  reroll() {
    // 카드 셔플 스윕 + 헥스테크 시안 우시
    this.playFilteredNoise("bandpass", 1800, 1.5, 0.09, 0, 0.55);
    this.playTone(280, 0.1, "sine", 0, 0.5, 660);
    this.playTone(440, 0.09, "triangle", 0.035, 0.45, 820);
  }

  levelUp() {
    // 풍성한 3화음 레벨업 브라스 코드
    const chord = [440, 554.37, 659.25, 880];
    chord.forEach((f, idx) => {
      this.playTone(f, 0.24, idx === 3 ? "sine" : "triangle", idx * 0.055, 0.95);
    });
    this.playFilteredNoise("highpass", 3200, 2, 0.12, 0.15, 0.35);
  }

  starUp(star: 2 | 3) {
    if (star === 2) {
      this.playFilteredNoise("highpass", 3800, 2, 0.12, 0, 0.45);
      this.playTone(523.25, 0.16, "triangle", 0, 1.0);
      this.playTone(659.25, 0.16, "triangle", 0.07, 1.0);
      this.playTone(1046.5, 0.34, "sine", 0.14, 1.25);
      this.playTone(523.25, 0.34, "sine", 0.14, 0.7);
    } else {
      // 3성 달성 오케스트라 황금 팡파르 화음!
      this.playFilteredNoise("bandpass", 2600, 1.5, 0.22, 0, 0.65);
      const melody = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
      melody.forEach((n, idx) => {
        this.playTone(n, 0.32, idx >= 3 ? "sine" : "triangle", idx * 0.068, 1.25);
        this.playTone(n * 0.5, 0.32, "triangle", idx * 0.068, 0.65);
      });
    }
  }

  craftItem() {
    // 대장간 모루 금속 망치 타격 + 마법공학 공명음
    this.playFilteredNoise("bandpass", 2400, 5, 0.08, 0, 0.9);
    this.playTone(220, 0.09, "square", 0, 0.6, 110);
    this.playTone(1046.5, 0.24, "sine", 0.05, 1.0);
    this.playTone(1567.98, 0.3, "triangle", 0.1, 0.95);
  }

  combatStart() {
    // 전장 개막 북소리 + 뿔피리 화음
    this.playTone(82.41, 0.25, "sine", 0, 1.1, 41);
    this.playFilteredNoise("lowpass", 420, 1, 0.16, 0, 0.8);
    this.playTone(196, 0.28, "sawtooth", 0.06, 0.5);
    this.playTone(293.66, 0.36, "triangle", 0.14, 0.8);
  }

  skillCast() {
    // 마력 응축 후 방출 공명
    this.playFilteredNoise("bandpass", 2100, 2.5, 0.1, 0, 0.35);
    this.playTone(380, 0.14, "sine", 0, 0.45, 920);
    this.playTone(570, 0.12, "triangle", 0.03, 0.35, 1140);
  }

  hit(isCrit = false) {
    if (isCrit) {
      // 치명타 묵직한 서브베이스 + 날카로운 슬래시 파열음!
      this.playFilteredNoise("bandpass", 2200, 2, 0.08, 0, 0.75);
      this.playTone(185, 0.1, "sawtooth", 0, 0.65, 58);
      this.playTone(620, 0.06, "triangle", 0, 0.45, 240);
    } else {
      this.playFilteredNoise("bandpass", 1500, 2.5, 0.045, 0, 0.35);
      this.playTone(160, 0.05, "triangle", 0, 0.24, 95);
    }
  }

  victory() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this.playTone(f, 0.24, "triangle", i * 0.085, 1.0);
      this.playTone(f * 0.5, 0.24, "sine", i * 0.085, 0.55);
    });
  }

  defeat() {
    [392, 349.23, 311.13, 261.63].forEach((f, i) => {
      this.playTone(f, 0.24, "sawtooth", i * 0.095, 0.5);
    });
  }
}

export const sfx = new HextechSoundEngine();
