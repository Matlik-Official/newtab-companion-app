import { getAudio, playBells, type Note } from "./audio";

// A bright major chord going up.
const NORMAL: Note[] = [[659.25, 0], [830.61, 0.09], [987.77, 0.18], [1318.51, 0.27]];
// Whole tones, which sound dreamy and unresolved, then a high sparkle.
const HIDDEN: Note[] = [[523.25, 0], [587.33, 0.1], [659.25, 0.2], [739.99, 0.3], [830.61, 0.4], [1661.22, 0.58]];

// Quiet enough to sit on top of music.
const VOLUME = 0.12;
const RING_SECONDS = 0.9;

/** Plays a short chime. Hidden badges have their own. */
export async function playBadgeSound(hidden: boolean): Promise<void> {
  try {
    playBells(await getAudio(), hidden ? HIDDEN : NORMAL, VOLUME, RING_SECONDS);
  } catch (err) {
    // For example, no audio device. The popup still shows.
    console.warn("[badges] couldn't play sound", err);
  }
}
