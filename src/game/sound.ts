/** 외부 오디오 에셋 없이 Web Audio API로 즉시 합성하는 헥스테크 사운드 엔진 */
class HextechSoundEngine {
  private ctx: AudioContext | null = null;
  public muted = false;
  public volume = 0.35;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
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
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + duration);
    }
    const peak = Math.max(0.001, this.volume * gainScale * 0.25);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  buy() {
    this.playTone(587.33, 0.09, "triangle", 0, 0.8);
    this.playTone(880, 0.13, "sine", 0.05, 0.9);
  }

  sell() {
    this.playTone(784, 0.08, "triangle", 0, 0.7);
    this.playTone(523.25, 0.12, "sine", 0.05, 0.7);
  }

  reroll() {
    this.playTone(320, 0.09, "sine", 0, 0.55, 640);
    this.playTone(480, 0.08, "triangle", 0.04, 0.45, 720);
  }

  levelUp() {
    this.playTone(440, 0.12, "triangle", 0, 0.9);
    this.playTone(554.37, 0.12, "triangle", 0.07, 0.9);
    this.playTone(659.25, 0.2, "sine", 0.14, 1.1);
  }

  starUp(star: 2 | 3) {
    if (star === 2) {
      this.playTone(523.25, 0.14, "triangle", 0, 1.0);
      this.playTone(659.25, 0.14, "triangle", 0.08, 1.0);
      this.playTone(1046.5, 0.28, "sine", 0.16, 1.2);
    } else {
      // 3성 황금 팡파르!
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      notes.forEach((n, idx) => {
        this.playTone(n, 0.26, idx >= 3 ? "sine" : "triangle", idx * 0.075, 1.25);
      });
    }
  }

  craftItem() {
    this.playTone(240, 0.07, "square", 0, 0.55, 160);
    this.playTone(987.77, 0.22, "sine", 0.05, 1.0);
    this.playTone(1318.5, 0.26, "triangle", 0.11, 0.9);
  }

  combatStart() {
    this.playTone(196, 0.24, "sawtooth", 0, 0.55);
    this.playTone(293.66, 0.32, "triangle", 0.12, 0.75);
  }

  skillCast() {
    this.playTone(420, 0.12, "sine", 0, 0.4, 860);
  }

  hit(isCrit = false) {
    if (isCrit) {
      this.playTone(210, 0.07, "sawtooth", 0, 0.35, 95);
    } else {
      this.playTone(165, 0.045, "triangle", 0, 0.2, 110);
    }
  }

  victory() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this.playTone(f, 0.22, "triangle", i * 0.09, 1.0);
    });
  }

  defeat() {
    [392, 349.23, 311.13, 261.63].forEach((f, i) => {
      this.playTone(f, 0.22, "sawtooth", i * 0.1, 0.55);
    });
  }
}

export const sfx = new HextechSoundEngine();
