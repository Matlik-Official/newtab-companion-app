import { getAudio } from "./audio";

const VOLUME = 0.06;
const LOUD_VOLUME = 0.14;

/** One tick of a clock. Every other one is lower: tick, tock. */
export async function playTick(isTock: boolean, isLoud: boolean): Promise<void> {
  // Nobody expects a clock to tick from an app they can't see.
  if (document.visibilityState !== "visible") return;
  try {
    const audio = await getAudio();
    const start = audio.currentTime + 0.01;
    const pitch = isTock ? 0.75 : 1;

    // A sharp click, and a short knock below it that sounds like wood.
    for (const [frequency, level, seconds] of [[2400, 0.6, 0.03], [820, 1, 0.07]]) {
      const tone = audio.createOscillator();
      const volume = audio.createGain();
      tone.type = "triangle";
      tone.frequency.value = frequency * pitch;
      volume.gain.setValueAtTime(0, start);
      volume.gain.linearRampToValueAtTime((isLoud ? LOUD_VOLUME : VOLUME) * level, start + 0.002);
      volume.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
      tone.connect(volume).connect(audio.destination);
      tone.start(start);
      tone.stop(start + seconds);
    }
  } catch (err) {
    // For example, no audio device. The countdown still shows.
    console.warn("[countdown] couldn't play sound", err);
  }
}
