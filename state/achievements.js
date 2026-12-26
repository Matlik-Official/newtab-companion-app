/**
 * @typedef {Object} Play
 * @property {string} title
 * @property {string} artist
 * @property {string} album
 * @property {"spotify"|"cider"} source
 * @property {number} durationMs
 * @property {number} startedAt
 * @property {number} utcOffsetMin Minutes ahead of UTC where the song was played,
 *   so a badge earned at night stays earned after changing time zone.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

/** The play's own local time, to be read with the getUTC* methods. */
const localDate = (play) => new Date(play.startedAt + play.utcOffsetMin * 60_000);
const dayNumber = (play) => Math.floor(localDate(play).getTime() / DAY_MS);
const hour = (play) => localDate(play).getUTCHours();
const songKey = (play) => `${play.title}\n${play.artist}`;

/**
 * Each counter makes a function that is given every play in order, and returns
 * how far the user has got.
 */
const total = () => {
  let count = 0;
  return () => ++count;
};

const totalWhere = (matches) => () => {
  let count = 0;
  return (play) => (matches(play) ? ++count : count);
};

/** The most plays that share the same key. */
const mostPer = (keyOf) => () => {
  const counts = new Map();
  return (play) => {
    const key = keyOf(play);
    if (!key) return 0;
    counts.set(key, (counts.get(key) ?? 0) + 1);
    return counts.get(key);
  };
};

/** Different values in a row of plays that belong together. */
const differentWithin = (groupOf, valueOf) => () => {
  let group;
  let values = new Set();
  return (play) => {
    const next = groupOf(play);
    if (next !== group) {
      group = next;
      values = new Set();
    }
    if (next !== null) values.add(valueOf(play));
    return values.size;
  };
};

/** The most different values seen for one key. */
const differentPer = (keyOf, valueOf) => () => {
  const seen = new Map();
  return (play) => {
    const key = keyOf(play);
    if (!seen.has(key)) seen.set(key, new Set());
    return seen.get(key).add(valueOf(play)).size;
  };
};

/** Plays in a row that share the same key. */
const sameInARow = (keyOf) => () => {
  let last;
  let count = 0;
  return (play) => {
    const key = keyOf(play);
    count = key === last ? count + 1 : 1;
    last = key;
    return count;
  };
};

/** Plays in a row without any key coming back. */
const noRepeatsInARow = (keyOf) => () => {
  let run = [];
  return (play) => {
    const key = keyOf(play);
    run = [...run.slice(run.indexOf(key) + 1), key];
    return run.length;
  };
};

/** Days in a row, counted separately for each key. */
const daysInARowPer = (keyOf) => () => {
  const streaks = new Map();
  return (play) => {
    const key = keyOf(play);
    const day = dayNumber(play);
    const { lastDay, days } = streaks.get(key) ?? { lastDay: null, days: 0 };
    const next = day === lastDay ? days : day - 1 === lastDay ? days + 1 : 1;
    streaks.set(key, { lastDay: day, days: next });
    return next;
  };
};

const daysInARow = daysInARowPer(() => "any");

const returnsAfter = (ms) => () => {
  const lastPlayed = new Map();
  let count = 0;
  return (play) => {
    const key = songKey(play);
    if (play.startedAt - lastPlayed.get(key) >= ms) count++;
    lastPlayed.set(key, play.startedAt);
    return count;
  };
};

const SUNDAY = 0, MONDAY = 1, FRIDAY = 5, SATURDAY = 6;
const weekday = (play) => localDate(play).getUTCDay();
const month = (play) => localDate(play).getUTCMonth() + 1;
const isDate = (play, m, d) => month(play) === m && localDate(play).getUTCDate() === d;
const isWeekend = (play) => [SATURDAY, SUNDAY].includes(weekday(play));

const titleHas = (play, pattern) => pattern.test(play.title.replaceAll("’", "'"));
const artistHas = (play, pattern) => pattern.test(play.artist);
const isShouting = ({ title }) =>
  title.replace(/\P{L}/gu, "").length >= 4 && title === title.toUpperCase() && title !== title.toLowerCase();

const everything = () => "all";

/**
 * Icons are chosen by id in src/components/badge-icon.tsx. Hidden badges stay
 * secret until they are unlocked.
 */
const BADGES = [
  // Number of songs
  { id: "first-song", name: "Press play", description: "Listen to your first song", goal: 1, counter: total },
  { id: "songs-100", name: "Warmed up", description: "Listen to 100 songs", goal: 100, counter: total },
  { id: "songs-1000", name: "Music lover", description: "Listen to 1,000 songs", goal: 1000, counter: total },
  { id: "songs-5000", name: "Living soundtrack", description: "Listen to 5,000 songs", goal: 5000, counter: total },
  { id: "songs-10000", name: "Do you ever stop?", description: "Listen to 10,000 songs", goal: 10_000, counter: total },

  // Days in a row
  { id: "streak-7", name: "Full week", description: "Listen to music 7 days in a row", goal: 7, counter: daysInARow },
  { id: "streak-30", name: "Daily habit", description: "Listen to music 30 days in a row", goal: 30, counter: daysInARow },
  { id: "streak-100", name: "Unstoppable", description: "Listen to music 100 days in a row", goal: 100, counter: daysInARow },
  { id: "streak-365", name: "No days off", description: "Listen to music 365 days in a row", goal: 365, counter: daysInARow },
  { id: "loyal", name: "Loyal", description: "Listen to the same artist 7 days in a row", goal: 7, counter: daysInARowPer((play) => play.artist) },

  // Time of day and year
  { id: "night-owl", name: "Night owl", description: "Play a song between 2 and 5 in the morning", goal: 1, counter: totalWhere((play) => hour(play) >= 2 && hour(play) < 5) },
  { id: "early-bird", name: "Early bird", description: "Play a song between 5 and 7 in the morning", goal: 1, counter: totalWhere((play) => hour(play) >= 5 && hour(play) < 7) },
  { id: "lunch-break", name: "Lunch break", description: "Play 10 songs between 12 and 1 in the afternoon", goal: 10, counter: totalWhere((play) => hour(play) === 12) },
  { id: "monday", name: "Monday survivor", description: "Listen to 10 songs before noon on a Monday", goal: 10, counter: mostPer((play) => weekday(play) === MONDAY && hour(play) < 12 && dayNumber(play)) },
  { id: "weekend", name: "Weekend warrior", description: "Listen to 30 songs on a Saturday or Sunday", goal: 30, counter: mostPer((play) => isWeekend(play) && dayNumber(play)) },
  { id: "round-the-clock", name: "Round the clock", description: "Play a song in every hour of the day", goal: 24, counter: differentPer(everything, hour) },
  { id: "all-year", name: "All year round", description: "Play a song in every month of the year", goal: 12, counter: differentPer(everything, month) },
  { id: "new-year", name: "First of the year", description: "Play a song in the first hour of the new year", goal: 1, counter: totalWhere((play) => isDate(play, 1, 1) && hour(play) === 0) },

  // What you listen to
  { id: "on-repeat", name: "On repeat", description: "Play the same song 5 times in a day", goal: 5, counter: mostPer((play) => `${dayNumber(play)}\n${songKey(play)}`) },
  { id: "marathon", name: "Marathon", description: "Listen to 50 songs in a day", goal: 50, counter: mostPer(dayNumber) },
  { id: "explorer", name: "Explorer", description: "Listen to 20 artists in a day", goal: 20, counter: differentWithin(dayNumber, (play) => play.artist) },
  { id: "artists-100", name: "Well travelled", description: "Listen to 100 different artists", goal: 100, counter: differentPer(everything, (play) => play.artist) },
  { id: "artists-500", name: "Festival line-up", description: "Listen to 500 different artists", goal: 500, counter: differentPer(everything, (play) => play.artist) },
  { id: "superfan", name: "Superfan", description: "Listen to 50 songs by one artist", goal: 50, counter: mostPer((play) => play.artist) },
  { id: "front-row", name: "Front row", description: "Listen to 250 songs by one artist", goal: 250, counter: mostPer((play) => play.artist) },
  { id: "deep-dive", name: "Deep dive", description: "Play 8 songs in a row from one album", goal: 8, counter: differentWithin((play) => play.album || null, songKey) },
  { id: "old-friend", name: "Old friend", description: "Return to a song after 30 days without it", goal: 1, counter: returnsAfter(30 * DAY_MS) },
  { id: "deja-vu", name: "Déjà vu", description: "Hear 3 artists' songs with the same name", goal: 3, counter: differentPer((play) => play.title.toLowerCase(), (play) => play.artist) },
  { id: "long-song", name: "Are we there yet?", description: "Listen to a song longer than 10 minutes", goal: 1, counter: totalWhere((play) => play.durationMs > 10 * 60_000) },
  { id: "short-song", name: "Was that it?", description: "Listen to a song shorter than 90 seconds", goal: 1, counter: totalWhere((play) => play.durationMs > 0 && play.durationMs < 90_000) },
  { id: "long-title", name: "Paid by the letter", description: "Play a song with 60 or more characters in its name", goal: 1, counter: totalWhere((play) => play.title.length >= 60) },
  { id: "short-title", name: "Say less", description: "Play a song with a one-character name", goal: 1, counter: totalWhere((play) => [...play.title].length === 1) },
  { id: "both-players", name: "Double agent", description: "Listen in both Spotify and Cider", goal: 2, counter: differentPer(everything, (play) => play.source) },

  // Hidden
  { id: "are-you-okay", hidden: true, name: "Are you okay?", description: "Played the same song 10 times in a row", goal: 10, counter: sameInARow(songKey) },
  { id: "blink-twice", hidden: true, name: "Blink twice if you need help", description: "Played the same song 25 times in a day", goal: 25, counter: mostPer((play) => `${dayNumber(play)}\n${songKey(play)}`) },
  { id: "go-to-bed", hidden: true, name: "Go to bed", description: "Played 15 songs between 2 and 5 in one night", goal: 15, counter: mostPer((play) => hour(play) >= 2 && hour(play) < 5 && dayNumber(play)) },
  { id: "commitment-issues", hidden: true, name: "Commitment issues", description: "Played 30 songs in a row, all by different artists", goal: 30, counter: noRepeatsInARow((play) => play.artist) },
  { id: "shouting", hidden: true, name: "WHY ARE WE SHOUTING", description: "Played 10 SONGS WITH NAMES LIKE THIS", goal: 10, counter: totalWhere(isShouting) },
  { id: "not-found", hidden: true, name: "Song not found", description: "Listened to 404 songs", goal: 404, counter: total },
  { id: "leet", hidden: true, name: "L33t l1st3n3r", description: "Listened to 1,337 songs", goal: 1337, counter: total },
  { id: "witching-hour", hidden: true, name: "Did you hear that?", description: "Started a song at exactly 3:33 in the morning", goal: 1, counter: totalWhere((play) => hour(play) === 3 && localDate(play).getUTCMinutes() === 33) },
  { id: "rickroll", hidden: true, name: "You know the rules", description: "Rickrolled yourself", goal: 1, counter: totalWhere((play) => titleHas(play, /never gonna give you up/i)) },
  { id: "sandstorm", hidden: true, name: "What song is this?", description: "Played Sandstorm by Darude", goal: 1, counter: totalWhere((play) => titleHas(play, /sandstorm/i) && artistHas(play, /darude/i)) },
  { id: "september", hidden: true, name: "Do you remember?", description: "Played September on the 21st of September", goal: 1, counter: totalWhere((play) => isDate(play, 9, 21) && titleHas(play, /^september\b/i) && artistHas(play, /earth,? wind/i)) },
  { id: "wake-me-up", hidden: true, name: "Somebody wake him up", description: "Played Wake Me Up When September Ends on the 1st of October", goal: 1, counter: totalWhere((play) => isDate(play, 10, 1) && titleHas(play, /wake me up when september ends/i)) },
  { id: "too-early", hidden: true, name: "Ho ho no", description: "Played a Christmas song between February and October", goal: 1, counter: totalWhere((play) => month(play) >= 2 && month(play) <= 10 && titleHas(play, /christmas|xmas|jingle bell|santa claus|jõul/i)) },
  { id: "its-time", hidden: true, name: "It's time", description: "Defrosted Mariah Carey for Christmas", goal: 1, counter: totalWhere((play) => month(play) >= 11 && titleHas(play, /all i want for christmas/i) && artistHas(play, /mariah carey/i)) },
  { id: "trick-or-treat", hidden: true, name: "Trick or treat", description: "Played a song on Halloween night", goal: 1, counter: totalWhere((play) => isDate(play, 10, 31) && hour(play) >= 18) },
  { id: "bad-luck", hidden: true, name: "Feeling lucky?", description: "Played 13 songs on a Friday the 13th", goal: 13, counter: mostPer((play) => weekday(play) === FRIDAY && localDate(play).getUTCDate() === 13 && dayNumber(play)) },
  { id: "valentine", hidden: true, name: "Hopeless romantic", description: "Played a song with love in its name on Valentine's Day", goal: 1, counter: totalWhere((play) => isDate(play, 2, 14) && titleHas(play, /\blove/i)) },
  { id: "leap-day", hidden: true, name: "See you in four years", description: "Played a song on the 29th of February", goal: 1, counter: totalWhere((play) => isDate(play, 2, 29)) }
];

/**
 * What the badge screen may know. Hidden badges that are still locked are only
 * counted, so the screen can't give them away.
 */
export function forDisplay(badges) {
  const isSecret = (badge) => badge.hidden && badge.unlockedAt === null;
  return {
    hiddenCount: badges.filter(isSecret).length,
    badges: badges
      .filter((badge) => !isSecret(badge))
      .map(({ id, name, description, goal, best, unlockedAt, hidden = false }) => ({
        id, name, description, goal, unlockedAt, hidden, progress: Math.min(best, goal)
      }))
  };
}

/** Follows the user's progress. Give it every saved play in order, then new ones. */
export function createBadgeTracker() {
  const tracked = BADGES.map(({ counter, ...badge }) => ({
    ...badge,
    count: counter(),
    best: 0,
    unlockedAt: null
  }));

  return {
    /**
     * @param {Play} play
     * @returns {string[]} ids of the badges this play unlocked
     */
    add(play) {
      const unlocked = [];
      for (const badge of tracked) {
        badge.best = Math.max(badge.best, badge.count(play));
        if (badge.unlockedAt === null && badge.best >= badge.goal) {
          badge.unlockedAt = play.startedAt;
          unlocked.push(badge.id);
        }
      }
      return unlocked;
    },
    get: () => forDisplay(tracked)
  };
}
