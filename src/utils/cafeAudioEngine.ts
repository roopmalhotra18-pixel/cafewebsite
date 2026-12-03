export interface CafeSoftSong {
  id: 'sera_tranquilla';
  title: string;
  subtitle: string;
}

export const SOFT_BACKGROUND_SONG: CafeSoftSong = {
  id: 'sera_tranquilla',
  title: 'Sera Tranquilla',
  subtitle: 'Soft Background Song',
};

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function createWarmHallImpulse(ctx: AudioContext, durationSec = 2.4, decay = 3.2): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * durationSec);
  const impulse = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const channelData = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      const t = i / length;
      channelData[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay);
    }
  }
  return impulse;
}

interface SoftNote {
  step: number;
  voice: 'feltPiano' | 'warmPad';
  midi: number;
  durationBeats: number;
  velocity: number;
}

// Gentle, soothing 4/4 Fmaj7 -> Dm9 -> Bbmaj7 -> C9sus4 soft background song (72 BPM, 8 bars = 64 eighth-note steps)
const SOFT_SONG_BPM = 72;
const STEPS_PER_BEAT = 2;
const TOTAL_STEPS = 64;

const SOFT_SONG_NOTES: SoftNote[] = [
  // Bar 1: Fmaj7 warm sustained pad + delicate felt-piano arpeggio & melody
  { step: 0, voice: 'warmPad', midi: 53, durationBeats: 4.0, velocity: 0.32 }, // F3
  { step: 0, voice: 'warmPad', midi: 60, durationBeats: 4.0, velocity: 0.28 }, // C4
  { step: 0, voice: 'warmPad', midi: 64, durationBeats: 4.0, velocity: 0.26 }, // E4
  { step: 0, voice: 'feltPiano', midi: 53, durationBeats: 2.5, velocity: 0.42 }, // F3
  { step: 2, voice: 'feltPiano', midi: 60, durationBeats: 2.0, velocity: 0.34 }, // C4
  { step: 4, voice: 'feltPiano', midi: 69, durationBeats: 2.2, velocity: 0.44 }, // A4
  { step: 6, voice: 'feltPiano', midi: 67, durationBeats: 1.5, velocity: 0.38 }, // G4

  // Bar 2: Dm9 gentle sigh
  { step: 8, voice: 'warmPad', midi: 50, durationBeats: 4.0, velocity: 0.32 }, // D3
  { step: 8, voice: 'warmPad', midi: 57, durationBeats: 4.0, velocity: 0.26 }, // A3
  { step: 8, voice: 'warmPad', midi: 64, durationBeats: 4.0, velocity: 0.26 }, // E4
  { step: 8, voice: 'feltPiano', midi: 65, durationBeats: 2.4, velocity: 0.46 }, // F4
  { step: 11, voice: 'feltPiano', midi: 64, durationBeats: 1.6, velocity: 0.38 }, // E4
  { step: 13, voice: 'feltPiano', midi: 62, durationBeats: 1.8, velocity: 0.36 }, // D4

  // Bar 3: Bbmaj7 soft sway
  { step: 16, voice: 'warmPad', midi: 46, durationBeats: 4.0, velocity: 0.3 }, // Bb2
  { step: 16, voice: 'warmPad', midi: 58, durationBeats: 4.0, velocity: 0.26 }, // Bb3
  { step: 16, voice: 'warmPad', midi: 62, durationBeats: 4.0, velocity: 0.26 }, // D4
  { step: 16, voice: 'feltPiano', midi: 58, durationBeats: 2.2, velocity: 0.4 }, // Bb3
  { step: 18, voice: 'feltPiano', midi: 65, durationBeats: 2.0, velocity: 0.38 }, // F4
  { step: 20, voice: 'feltPiano', midi: 69, durationBeats: 2.4, velocity: 0.46 }, // A4
  { step: 22, voice: 'feltPiano', midi: 72, durationBeats: 1.6, velocity: 0.42 }, // C5

  // Bar 4: C7sus4 -> C6 peaceful breath
  { step: 24, voice: 'warmPad', midi: 48, durationBeats: 4.0, velocity: 0.32 }, // C3
  { step: 24, voice: 'warmPad', midi: 58, durationBeats: 4.0, velocity: 0.24 }, // Bb3
  { step: 24, voice: 'warmPad', midi: 65, durationBeats: 4.0, velocity: 0.24 }, // F4
  { step: 24, voice: 'feltPiano', midi: 70, durationBeats: 2.2, velocity: 0.44 }, // Bb4
  { step: 27, voice: 'feltPiano', midi: 69, durationBeats: 1.8, velocity: 0.4 }, // A4
  { step: 30, voice: 'feltPiano', midi: 67, durationBeats: 1.6, velocity: 0.38 }, // G4

  // Bar 5: Fmaj7 (octave higher tender melody)
  { step: 32, voice: 'warmPad', midi: 53, durationBeats: 4.0, velocity: 0.32 },
  { step: 32, voice: 'warmPad', midi: 60, durationBeats: 4.0, velocity: 0.28 },
  { step: 32, voice: 'warmPad', midi: 64, durationBeats: 4.0, velocity: 0.26 },
  { step: 32, voice: 'feltPiano', midi: 77, durationBeats: 2.5, velocity: 0.46 }, // F5
  { step: 35, voice: 'feltPiano', midi: 76, durationBeats: 1.6, velocity: 0.4 }, // E5
  { step: 38, voice: 'feltPiano', midi: 72, durationBeats: 1.8, velocity: 0.38 }, // C5

  // Bar 6: Dm9 quiet warmth
  { step: 40, voice: 'warmPad', midi: 50, durationBeats: 4.0, velocity: 0.32 },
  { step: 40, voice: 'warmPad', midi: 57, durationBeats: 4.0, velocity: 0.26 },
  { step: 40, voice: 'warmPad', midi: 64, durationBeats: 4.0, velocity: 0.26 },
  { step: 40, voice: 'feltPiano', midi: 74, durationBeats: 2.4, velocity: 0.46 }, // D5
  { step: 43, voice: 'feltPiano', midi: 72, durationBeats: 1.6, velocity: 0.4 }, // C5
  { step: 46, voice: 'feltPiano', midi: 69, durationBeats: 1.8, velocity: 0.38 }, // A4

  // Bar 7: Gm7 -> C9 gentle descent
  { step: 48, voice: 'warmPad', midi: 43, durationBeats: 2.0, velocity: 0.3 }, // G2
  { step: 48, voice: 'warmPad', midi: 58, durationBeats: 2.0, velocity: 0.25 }, // Bb3
  { step: 52, voice: 'warmPad', midi: 48, durationBeats: 2.0, velocity: 0.3 }, // C3
  { step: 52, voice: 'warmPad', midi: 62, durationBeats: 2.0, velocity: 0.25 }, // D4
  { step: 48, voice: 'feltPiano', midi: 67, durationBeats: 1.8, velocity: 0.42 }, // G4
  { step: 50, voice: 'feltPiano', midi: 69, durationBeats: 1.5, velocity: 0.4 }, // A4
  { step: 52, voice: 'feltPiano', midi: 70, durationBeats: 1.8, velocity: 0.42 }, // Bb4
  { step: 54, voice: 'feltPiano', midi: 67, durationBeats: 1.5, velocity: 0.36 }, // G4

  // Bar 8: Fmaj9 soft resting cadence
  { step: 56, voice: 'warmPad', midi: 53, durationBeats: 4.0, velocity: 0.3 },
  { step: 56, voice: 'warmPad', midi: 60, durationBeats: 4.0, velocity: 0.26 },
  { step: 56, voice: 'warmPad', midi: 67, durationBeats: 4.0, velocity: 0.24 },
  { step: 56, voice: 'feltPiano', midi: 69, durationBeats: 3.4, velocity: 0.42 }, // A4
  { step: 60, voice: 'feltPiano', midi: 65, durationBeats: 2.6, velocity: 0.34 }, // F4
];

class SoftBackgroundSongEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private reverbBus: ConvolverNode | null = null;
  private dryGain: GainNode | null = null;
  private wetGain: GainNode | null = null;

  private isPlaying = false;
  private volume = 0.42;
  private schedulerId: number | null = null;
  private currentStep = 0;
  private nextStepTime = 0;

  private ensureGraph(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.volume;

      const dry = ctx.createGain();
      dry.gain.value = 0.72;

      const wet = ctx.createGain();
      wet.gain.value = 0.36;

      const reverb = ctx.createConvolver();
      reverb.buffer = createWarmHallImpulse(ctx, 2.4, 3.2);

      dry.connect(master);
      reverb.connect(wet);
      wet.connect(master);
      master.connect(ctx.destination);

      this.masterGain = master;
      this.dryGain = dry;
      this.wetGain = wet;
      this.reverbBus = reverb;
    }
    return this.ctx;
  }

  private routeVoice(node: AudioNode) {
    if (this.dryGain) node.connect(this.dryGain);
    if (this.reverbBus) node.connect(this.reverbBus);
  }

  private playFeltPianoNote(time: number, midi: number, durationSec: number, velocity: number) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const freq = midiToFreq(midi);

    // Mellow sine fundamental + whisper-soft triangle undertone for genuine felt-piano warmth
    const oscCore = ctx.createOscillator();
    oscCore.type = 'sine';
    oscCore.frequency.setValueAtTime(freq, time);

    const oscBody = ctx.createOscillator();
    oscBody.type = 'triangle';
    oscBody.frequency.setValueAtTime(freq, time);

    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.18, time);

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.setValueAtTime(1150 + velocity * 350, time);
    lowpass.frequency.exponentialRampToValueAtTime(420, time + durationSec);

    const env = ctx.createGain();
    const peak = 0.22 * velocity;
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + 0.032);
    env.gain.exponentialRampToValueAtTime(0.0001, time + durationSec + 0.35);

    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-0.35, Math.min(0.35, ((midi - 62) / 28) * 0.35));

    oscCore.connect(lowpass);
    oscBody.connect(bodyGain);
    bodyGain.connect(lowpass);
    lowpass.connect(env);
    env.connect(panner);
    this.routeVoice(panner);

    oscCore.start(time);
    oscBody.start(time);
    oscCore.stop(time + durationSec + 0.45);
    oscBody.stop(time + durationSec + 0.45);
  }

  private playWarmPadNote(time: number, midi: number, durationSec: number, velocity: number) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const freq = midiToFreq(midi);

    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, time);
    osc1.detune.setValueAtTime(-2.5, time);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq, time);
    osc2.detune.setValueAtTime(2.5, time);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(760, time);

    const env = ctx.createGain();
    const peak = 0.11 * velocity;
    const attack = Math.min(0.8, durationSec * 0.25);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + attack);
    env.gain.setValueAtTime(peak * 0.85, Math.max(time + attack, time + durationSec - 0.8));
    env.gain.exponentialRampToValueAtTime(0.0001, time + durationSec + 0.4);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(env);
    this.routeVoice(env);

    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + durationSec + 0.5);
    osc2.stop(time + durationSec + 0.5);
  }

  private scheduleTick = () => {
    if (!this.isPlaying || !this.ctx) return;
    const stepDurationSec = 60 / SOFT_SONG_BPM / STEPS_PER_BEAT;
    const lookaheadSec = 0.18;

    while (this.nextStepTime < this.ctx.currentTime + lookaheadSec) {
      const stepNotes = SOFT_SONG_NOTES.filter((n) => n.step === this.currentStep);
      for (const note of stepNotes) {
        const durSec = note.durationBeats * (60 / SOFT_SONG_BPM);
        if (note.voice === 'feltPiano') {
          this.playFeltPianoNote(this.nextStepTime, note.midi, durSec, note.velocity);
        } else {
          this.playWarmPadNote(this.nextStepTime, note.midi, durSec, note.velocity);
        }
      }
      this.nextStepTime += stepDurationSec;
      this.currentStep = (this.currentStep + 1) % TOTAL_STEPS;
    }
  };

  async play() {
    const ctx = this.ensureGraph();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    if (this.masterGain) {
      this.masterGain.gain.cancelScheduledValues(ctx.currentTime);
      this.masterGain.gain.setValueAtTime(0.001, ctx.currentTime);
      this.masterGain.gain.linearRampToValueAtTime(this.volume, ctx.currentTime + 0.7);
    }
    this.isPlaying = true;
    this.currentStep = 0;
    this.nextStepTime = ctx.currentTime + 0.05;
    if (this.schedulerId !== null) {
      window.clearInterval(this.schedulerId);
    }
    this.scheduleTick();
    this.schedulerId = window.setInterval(this.scheduleTick, 55);
  }

  pause() {
    this.isPlaying = false;
    if (this.schedulerId !== null) {
      window.clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
    if (this.ctx && this.masterGain) {
      const t = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(t);
      this.masterGain.gain.linearRampToValueAtTime(0.0001, t + 0.25);
    }
  }

  setVolume(val: number) {
    this.volume = Math.max(0, Math.min(1, val));
    if (this.ctx && this.masterGain && this.isPlaying) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.08);
    }
  }
}

export const cafeAudioEngine = new SoftBackgroundSongEngine();
