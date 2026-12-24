(() => {
  const SIZES = ["bar", "card", "list"];
  const MAX_RECENT = 3;
  // A missed reading or an app restart shouldn't make the overlay blink on stream.
  const HIDE_AFTER_MS = 12_000;
  // Show a new song without its cover rather than keep the old song up longer.
  const COVER_WAIT_MS = 1_500;
  const TEXT_FADE_MS = 200;
  const SCROLL_PX_PER_SECOND = 40;

  const requested = new URLSearchParams(location.search).get("size");
  const size = SIZES.includes(requested) ? requested : "bar";
  document.body.dataset.size = size;

  const $ = (id) => document.getElementById(id);
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const keyOf = (song) => `${song.title}\n${song.artist}`;

  let latest = null; // newest reading from the app
  let receivedAt = 0;
  let recent = [];
  let wantedKey = null; // song being switched to
  let shownKey = null; // song on screen
  let coverUrl = null;
  let recentKey = "";
  let hideTimer = null;

  /** @returns {Promise<HTMLImageElement|null>} null if there is no usable image */
  function loadImage(url) {
    return new Promise((resolve) => {
      if (!url) return resolve(null);
      const img = new Image();
      img.alt = "";
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = url;
    });
  }

  /** Fades the new image in over the old one. */
  function swapImage(box, img) {
    const old = [...box.children];
    if (img) box.append(img);
    setTimeout(() => old.forEach((node) => node.remove()), img ? 500 : 0);
  }

  function setCover(img) {
    swapImage($("cover"), img);
    swapImage($("backdrop"), img?.cloneNode() ?? null);
  }

  /** Scrolls a title that doesn't fit back and forth, resting at both ends. */
  function setTitle(text) {
    const title = $("title");
    const span = title.firstElementChild;
    span.getAnimations().forEach((animation) => animation.cancel());
    title.classList.remove("long");
    span.textContent = text;
    const overflow = span.offsetWidth - title.clientWidth;
    if (overflow <= 0) return;

    title.classList.add("long");
    // Go a little further, so the end clears the faded edge.
    const distance = overflow + 28;
    const travel = (distance / SCROLL_PX_PER_SECOND) * 1000;
    const [restStart, restEnd] = [3000, 2000];
    const duration = restStart + restEnd + travel * 2;
    const end = `translateX(${-distance}px)`;
    span.animate(
      [
        { transform: "none", offset: 0 },
        { transform: "none", offset: restStart / duration },
        { transform: end, offset: (restStart + travel) / duration },
        { transform: end, offset: (restStart + travel + restEnd) / duration },
        { transform: "none", offset: 1 }
      ],
      { duration, iterations: Infinity }
    );
  }

  function renderRecent() {
    if (size !== "list") return;
    const songs = recent.slice(0, MAX_RECENT);
    const key = songs.map((song) => song.endedAt).join();
    if (key === recentKey) return;
    recentKey = key;
    $("recent").hidden = songs.length === 0;
    $("songs").replaceChildren(
      ...songs.map((song) => {
        const row = document.createElement("li");
        const cover = document.createElement("div");
        cover.className = "cover";
        loadImage(song.artworkUrl).then((img) => img && cover.append(img));
        const line = document.createElement("p");
        line.className = "line";
        const title = document.createElement("b");
        title.textContent = song.title;
        const artist = document.createElement("span");
        artist.textContent = song.artist;
        line.append(title, artist);
        row.append(cover, line);
        return row;
      })
    );
  }

  function clock(ms) {
    const seconds = Math.floor(ms / 1000);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  }

  function renderProgress() {
    // While switching songs, the old one stays as it was.
    if (!latest || shownKey !== keyOf(latest)) return;
    const { isPlaying, progressMs, durationMs } = latest;
    const position = progressMs + (isPlaying ? Date.now() - receivedAt : 0);
    const elapsed = durationMs ? Math.min(position, durationMs) : position;
    $("bar").style.width = durationMs ? `${(elapsed / durationMs) * 100}%` : "0";
    $("elapsed").textContent = clock(elapsed);
    $("total").textContent = !isPlaying ? "Paused" : durationMs ? clock(durationMs) : "";
    $("overlay").classList.toggle("paused", !isPlaying);
  }

  async function switchTo(song) {
    const key = keyOf(song);
    wantedKey = key;
    const isCurrent = () => wantedKey === key;

    const loading = loadImage(song.artworkUrl);
    const cover = await Promise.race([loading, wait(COVER_WAIT_MS)]);
    if (!isCurrent()) return;
    if (shownKey !== null) {
      $("text").classList.add("changing");
      await wait(TEXT_FADE_MS);
      if (!isCurrent()) return;
    }

    setTitle(song.title);
    $("artist").textContent = song.artist;
    coverUrl = song.artworkUrl;
    setCover(cover ?? null);
    shownKey = key;
    renderRecent();
    renderProgress();
    $("text").classList.remove("changing");
    $("overlay").classList.add("visible");

    if (!cover) {
      const late = await loading;
      if (late && isCurrent() && coverUrl === song.artworkUrl) setCover(late);
    }
  }

  function hideSoon() {
    hideTimer ??= setTimeout(() => {
      $("overlay").classList.remove("visible");
      latest = wantedKey = shownKey = null;
    }, HIDE_AFTER_MS);
  }

  async function update({ nowPlaying, recent: songs }) {
    if (!nowPlaying?.title) return hideSoon();
    clearTimeout(hideTimer);
    hideTimer = null;
    latest = nowPlaying;
    recent = songs ?? [];
    receivedAt = Date.now() - (nowPlaying.ageMs ?? 0);

    const key = keyOf(latest);
    if (key !== wantedKey) return switchTo(latest);
    if (key !== shownKey) return;
    renderRecent();
    renderProgress();
    // Players sometimes report the cover a moment after the song.
    const url = latest.artworkUrl;
    if (url !== coverUrl) {
      coverUrl = url;
      const img = await loadImage(url);
      if (coverUrl === url && shownKey === key) setCover(img);
    }
  }

  function connect() {
    const ws = new WebSocket(`ws://${location.host}/overlay/ws`);
    ws.onmessage = (event) => update(JSON.parse(event.data));
    ws.onclose = () => {
      hideSoon();
      setTimeout(connect, 2_000);
    };
  }

  connect();
  setInterval(renderProgress, 250);
})();
