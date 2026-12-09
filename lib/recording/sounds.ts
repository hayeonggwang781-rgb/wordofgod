"use client";

/** 눈을 감고 있어도 알 수 있게 소리로 알려 준다. 사용자 터치(시작 버튼) 안에서 만들어야 한다. */
export class Cues {
  private ctx: AudioContext | null;

  constructor() {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    this.ctx = Ctx ? new Ctx() : null;
    void this.ctx?.resume();
  }

  private tone(freq: number, startSec: number, durSec: number) {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const t0 = this.ctx.currentTime + startSec;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(0.3, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durSec);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + durSec + 0.05);
  }

  /** 녹음 시작: 높은 '띵' */
  start() { this.tone(880, 0, 0.25); }
  /** 녹음 끝: '띵-동' */
  end() { this.tone(880, 0, 0.2); this.tone(660, 0.25, 0.35); }
  /** 다시 도전: 낮은 소리 두 번 */
  warn() { this.tone(330, 0, 0.25); this.tone(330, 0.35, 0.25); }
  /** 준비 완료(눈 감기 확인) */
  ready() { this.tone(523, 0, 0.15); this.tone(784, 0.18, 0.2); }

  close() { void this.ctx?.close(); this.ctx = null; }
}
