let context: AudioContext | null = null;

/** The app's shared audio output, ready to play. */
export async function getAudio(): Promise<AudioContext> {
  context ??= new AudioContext();
  if (context.state === "suspended") await context.resume();
  return context;
}

/** A note's pitch in Hz, when it starts in seconds, and how loud it is (1 is normal). */
export type Note = [frequency: number, at: number, level?: number];

/** Plays notes on bells. Disconnect the returned node to stop them. */
export function playBells(audio: BaseAudioContext, notes: Note[], volume: number, ringSeconds: number): AudioNode {
  const output = audio.createGain();
  output.connect(audio.destination);
  const start = audio.currentTime + 0.05;

  for (const [frequency, at, noteLevel = 1] of notes) {
    // A soft overtone makes it sound like a bell instead of a beep.
    for (const [multiple, level] of [[1, 1], [3, 0.15]]) {
      const tone = audio.createOscillator();
      const gain = audio.createGain();
      tone.frequency.value = frequency * multiple;
      gain.gain.setValueAtTime(0, start + at);
      gain.gain.linearRampToValueAtTime(volume * noteLevel * level, start + at + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + at + ringSeconds);
      tone.connect(gain).connect(output);
      tone.start(start + at);
      tone.stop(start + at + ringSeconds);
    }
  }
  return output;
}
