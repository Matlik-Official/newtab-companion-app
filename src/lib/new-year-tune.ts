import { getAudio, playBells, type Note } from "./audio";

const BEAT_SECONDS = 0.5;
const VOLUME = 0.1;
const BASS_LEVEL = 0.5;
const RING_SECONDS = 1.8;

const PITCH = {
  Bb3: 233.08, C4: 261.63, F4: 349.23,
  C5: 523.25, D5: 587.33, F5: 698.46, G5: 783.99, A5: 880, C6: 1046.5, D6: 1174.66,
};
type Pitch = keyof typeof PITCH;

/** Auld Lang Syne, a traditional tune that is free to use. Each note has its length in beats. */
const MELODY: [Pitch, number][] = [
  ["C5", 1],
  ["F5", 1.5], ["F5", 0.5], ["F5", 1], ["A5", 1],
  ["G5", 1.5], ["F5", 0.5], ["G5", 1], ["A5", 1],
  ["F5", 1.5], ["F5", 0.5], ["A5", 1], ["C6", 1],
  ["D6", 3], ["D6", 1],
  ["C6", 1.5], ["A5", 0.5], ["A5", 1], ["F5", 1],
  ["G5", 1.5], ["F5", 0.5], ["G5", 1], ["A5", 1],
  ["F5", 1.5], ["D5", 0.5], ["D5", 1], ["C5", 1],
  ["F5", 3],
];
/** One low note under each bar. */
const BASS: Pitch[] = ["F4", "C4", "F4", "Bb3", "F4", "C4", "Bb3", "F4"];

const notes: Note[] = BASS.map((pitch, bar) => [PITCH[pitch], (1 + bar * 4) * BEAT_SECONDS, BASS_LEVEL]);
let beat = 0;
for (const [pitch, beats] of MELODY) {
  notes.push([PITCH[pitch], beat * BEAT_SECONDS]);
  beat += beats;
}
export const NEW_YEAR_TUNE = { notes, volume: VOLUME, ringSeconds: RING_SECONDS };

let playing: AudioNode | null = null;

export function stopNewYearTune() {
  playing?.disconnect();
  playing = null;
}

export async function playNewYearTune(): Promise<void> {
  if (document.visibilityState !== "visible") return;
  try {
    const audio = await getAudio();
    stopNewYearTune();
    playing = playBells(audio, notes, VOLUME, RING_SECONDS);
  } catch (err) {
    // For example, no audio device. The greeting still shows.
    console.warn("[countdown] couldn't play sound", err);
  }
}
