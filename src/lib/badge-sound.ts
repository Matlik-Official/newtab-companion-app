/** A note's pitch in Hz and when it starts, in seconds. */
type Note = [frequency: number, at: number];

// A bright major chord going up.
const NORMAL: Note[] = [[659.25, 0], [830.61, 0.09], [987.77, 0.18], [1318.51, 0.27]];
// Whole tones, which sound dreamy and unresolved, then a high sparkle.
const HIDDEN: Note[] = [[523.25, 0], [587.33, 0.1], [659.25, 0.2], [739.99, 0.3], [830.61, 0.4], [1661.22, 0.58]];

// Quiet enough to sit on top of music.
const VOLUME = 0.12;
const RING_SECONDS = 0.9;

let context: AudioContext | null = null;

/** Plays a short chime. Hidden badges have their own. */
export async function playBadgeSound(hidden: boolean): Promise<void> {
  try {
    context ??= new AudioContext();
    if (context.state === "suspended") await context.resume();
    const start = context.currentTime + 0.05;

    for (const [frequency, at] of hidden ? HIDDEN : NORMAL) {
      // A soft overtone makes it sound like a bell instead of a beep.
      for (const [multiple, level] of [[1, 1], [3, 0.15]]) {
        const tone = context.createOscillator();
        const volume = context.createGain();
        tone.frequency.value = frequency * multiple;
        volume.gain.setValueAtTime(0, start + at);
        volume.gain.linearRampToValueAtTime(VOLUME * level, start + at + 0.01);
        volume.gain.exponentialRampToValueAtTime(0.0001, start + at + RING_SECONDS);
        tone.connect(volume).connect(context.destination);
        tone.start(start + at);
        tone.stop(start + at + RING_SECONDS);
      }
    }
  } catch (err) {
    // For example, no audio device. The popup still shows.
    console.warn("[badges] couldn't play sound", err);
  }
}
