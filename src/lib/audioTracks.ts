import type { AudioTrackId } from '../shared/types';

export interface AudioTrackMeta {
  id: AudioTrackId;
  title: string;
  artist: string;
  bpm: number;
  notes: number[];
  waveform: OscillatorType;
  mood: string;
}

export const AUDIO_TRACKS: AudioTrackMeta[] = [
  { id: 'none', title: 'Original Audio', artist: 'Creator', bpm: 0, notes: [], waveform: 'sine', mood: 'Voice' },
  {
    id: 'midnight-pulse',
    title: 'Midnight Pulse',
    artist: 'Meridian Audio',
    bpm: 96,
    notes: [220, 261.63, 329.63, 392, 329.63, 293.66],
    waveform: 'triangle',
    mood: 'Focus Synth',
  },
  {
    id: 'skyline-lofi',
    title: 'Skyline Lo-Fi',
    artist: 'Meridian Audio',
    bpm: 82,
    notes: [261.63, 329.63, 392, 493.88, 392, 329.63],
    waveform: 'sine',
    mood: 'Warm Chill',
  },
  {
    id: 'horizon-drift',
    title: 'Horizon Drift',
    artist: 'Meridian Audio',
    bpm: 74,
    notes: [196, 246.94, 293.66, 369.99, 293.66, 246.94],
    waveform: 'sine',
    mood: 'Ambient',
  },
  {
    id: 'solar-warmth',
    title: 'Solar Warmth',
    artist: 'Meridian Audio',
    bpm: 104,
    notes: [293.66, 369.99, 440, 587.33, 440, 369.99],
    waveform: 'triangle',
    mood: 'Upbeat',
  },
  {
    id: 'focus-beats',
    title: 'Focus Beats',
    artist: 'Meridian Audio',
    bpm: 112,
    notes: [174.61, 220, 261.63, 349.23, 261.63, 220],
    waveform: 'sine',
    mood: 'Minimal',
  },
];

export function getAudioTrackMeta(id?: AudioTrackId): AudioTrackMeta {
  return AUDIO_TRACKS.find((t) => t.id === id) || AUDIO_TRACKS[0];
}

class MeridianAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private timer: number | null = null;
  private activeTrack: AudioTrackId = 'none';
  private step = 0;

  private ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.08;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  play(trackId: AudioTrackId, volume = 0.35) {
    if (trackId === 'none') {
      this.stop();
      return;
    }
    if (this.activeTrack === trackId && this.timer !== null) {
      this.setVolume(volume);
      return;
    }
    this.stop();
    const meta = getAudioTrackMeta(trackId);
    if (!meta.notes.length) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    this.activeTrack = trackId;
    this.step = 0;
    this.setVolume(volume);

    const intervalMs = Math.max(280, Math.round((60_000 / meta.bpm) * 0.75));
    const triggerNote = () => {
      if (!this.ctx || !this.masterGain) return;
      const freq = meta.notes[this.step % meta.notes.length];
      this.step += 1;

      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;

      osc.type = meta.waveform;
      osc.frequency.value = freq;

      const now = this.ctx.currentTime;
      const dur = intervalMs / 1000;
      env.gain.setValueAtTime(0.0001, now);
      env.gain.exponentialRampToValueAtTime(0.42, now + 0.06);
      env.gain.exponentialRampToValueAtTime(0.0001, now + dur * 0.95);

      osc.connect(filter);
      filter.connect(env);
      env.connect(this.masterGain);

      osc.start(now);
      osc.stop(now + dur);

      // Soft bass pulse every 3rd step
      if (this.step % 3 === 1) {
        const bass = this.ctx.createOscillator();
        const bassEnv = this.ctx.createGain();
        bass.type = 'sine';
        bass.frequency.value = freq / 2;
        bassEnv.gain.setValueAtTime(0.0001, now);
        bassEnv.gain.exponentialRampToValueAtTime(0.32, now + 0.04);
        bassEnv.gain.exponentialRampToValueAtTime(0.0001, now + dur * 1.15);
        bass.connect(bassEnv);
        bassEnv.connect(this.masterGain);
        bass.start(now);
        bass.stop(now + dur * 1.2);
      }
    };

    triggerNote();
    this.timer = window.setInterval(triggerNote, intervalMs);
  }

  setVolume(volume: number) {
    if (!this.masterGain || !this.ctx) return;
    const clamped = Math.max(0, Math.min(1, volume)) * 0.14;
    this.masterGain.gain.setTargetAtTime(clamped, this.ctx.currentTime, 0.06);
  }

  stop() {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    this.activeTrack = 'none';
  }
}

export const audioEngine = new MeridianAudioEngine();
