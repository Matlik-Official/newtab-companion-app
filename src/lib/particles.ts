import type { Effect } from "./season";

/** One frame of an effect. Sizes are in CSS pixels, `dt` is in seconds. */
export type Scene = (ctx: CanvasRenderingContext2D, width: number, height: number, dt: number) => void;

const between = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];

interface Particle {
  x: number;
  y: number;
  size: number;
  /** Pixels per second. */
  vx: number;
  vy: number;
  /** How far it swings sideways, in pixels per second. */
  sway: number;
  angle: number;
  spin: number;
  /** Its own time in seconds, so they don't all move together. */
  age: number;
  alpha: number;
  color: string;
}

interface Drift {
  /** Particles in a 1280 × 720 window. */
  count: number;
  create: () => Omit<Particle, "x" | "y" | "age" | "angle">;
  draw: (ctx: CanvasRenderingContext2D, particle: Particle) => void;
}

/** Particles that float across the window and come back on the other side. */
function drift({ count, create, draw }: Drift): Scene {
  const particles: Particle[] = [];

  return (ctx, width, height, dt) => {
    const wanted = Math.round((count * width * height) / (1280 * 720));
    while (particles.length < wanted) {
      particles.push({
        ...create(),
        x: between(0, width),
        y: between(0, height),
        age: between(0, 100),
        angle: between(0, Math.PI * 2),
      });
    }
    particles.length = wanted;

    for (const p of particles) {
      p.age += dt;
      p.angle += p.spin * dt;
      p.x += (p.vx + Math.sin(p.age) * p.sway) * dt;
      p.y += p.vy * dt;

      const edge = p.size * 2;
      if (p.y > height + edge || p.y < -edge) {
        p.y = p.y < 0 ? height + edge : -edge;
        p.x = between(0, width);
      }
      if (p.x > width + edge) p.x = -edge;
      else if (p.x < -edge) p.x = width + edge;

      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      ctx.translate(p.x, p.y);
      draw(ctx, p);
      ctx.restore();
    }
  };
}

function dot(ctx: CanvasRenderingContext2D, radius: number) {
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();
}

/** A dot with a soft light around it. */
function glow(ctx: CanvasRenderingContext2D, { size, color }: Particle) {
  const light = ctx.createRadialGradient(0, 0, 0, 0, 0, size * 4);
  light.addColorStop(0, color);
  light.addColorStop(1, "transparent");
  dot(ctx, size);
  ctx.globalAlpha *= 0.4;
  ctx.fillStyle = light;
  dot(ctx, size * 4);
}

/** Turns a flat shape as if it tumbles through the air. */
function tumble(ctx: CanvasRenderingContext2D, { angle, age }: Particle) {
  ctx.rotate(angle);
  ctx.scale(1, 0.35 + 0.65 * Math.abs(Math.cos(age * 1.3)));
}

const LEAF = new Path2D("M0 -10 C7 -6 7 4 0 10 C-7 4 -7 -6 0 -10 Z M-0.4 8 L0.4 8 L0.4 15 L-0.4 15 Z");
const PETAL = new Path2D("M0 9 C-9 3 -7 -8 -1.5 -9 L0 -6.5 L1.5 -9 C7 -8 9 3 0 9 Z");
const HEART = new Path2D("M0 9 C-14 -1 -8 -11 0 -5 C8 -11 14 -1 0 9 Z");
// Wings, scalloped along the bottom, with two ears in the middle.
const BAT = new Path2D("M0 -3 L1.5 -6 L2.5 -3 C6 -7 12 -8 18 -5 C15 -4 14 -1 14 2 C11 0 8 1 7 4 C5 2 2 3 0 7 C-2 3 -5 2 -7 4 C-8 1 -11 0 -14 2 C-14 -1 -15 -4 -18 -5 C-12 -8 -6 -7 -2.5 -3 L-1.5 -6 Z");

function fireworks(isParty: () => boolean): Scene {
  type Rocket = { x: number; y: number; vy: number; explodeAt: number; hue: number };
  type Spark = { x: number; y: number; vx: number; vy: number; age: number; life: number; hue: number };
  const rockets: Rocket[] = [];
  let sparks: Spark[] = [];
  let nextIn = 0.3;

  return (ctx, width, height, dt) => {
    nextIn -= dt;
    if (nextIn <= 0) {
      nextIn = isParty() ? between(0.15, 0.45) : between(1, 2.5);
      rockets.push({ x: between(0.1, 0.9) * width, y: height, vy: -height * between(0.55, 0.7), explodeAt: height * between(0.12, 0.45), hue: between(0, 360) });
    }

    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";

    for (let i = rockets.length - 1; i >= 0; i--) {
      const rocket = rockets[i];
      rocket.y += rocket.vy * dt;
      ctx.strokeStyle = "hsl(45 100% 80% / 0.8)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(rocket.x, rocket.y);
      ctx.lineTo(rocket.x, rocket.y + 16);
      ctx.stroke();
      if (rocket.y > rocket.explodeAt) continue;

      rockets.splice(i, 1);
      const power = height * between(0.28, 0.55);
      const secondHue = rocket.hue + between(30, 120);
      for (let n = 0; n < 90; n++) {
        const angle = between(0, Math.PI * 2);
        const speed = power * Math.sqrt(between(0.15, 1));
        sparks.push({
          x: rocket.x, y: rocket.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
          age: 0, life: between(1.1, 2), hue: n % 3 ? rocket.hue : secondHue,
        });
      }
    }

    sparks = sparks.filter((s) => (s.age += dt) < s.life);
    for (const s of sparks) {
      // Air slows them down while gravity pulls.
      const drag = Math.exp(-1.4 * dt);
      s.vx *= drag;
      s.vy = s.vy * drag + 60 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      ctx.strokeStyle = `hsl(${s.hue} 100% 70% / ${1 - s.age / s.life})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x - s.vx * 0.07, s.y - s.vy * 0.07);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = "source-over";
  };
}

const scaled = (path: Path2D, unit: number) => (ctx: CanvasRenderingContext2D, p: Particle) => {
  tumble(ctx, p);
  ctx.scale(p.size / unit, p.size / unit);
  ctx.fill(path);
};

export function createScene(effect: Effect, isParty: () => boolean): Scene {
  switch (effect) {
    case "snow":
      return drift({
        count: 170,
        create: () => {
          // Bigger flakes look closer, so they fall faster.
          const size = between(1, 4);
          return { size, vx: between(-6, 10), vy: 14 + size * 14, sway: between(4, 16), spin: 0, alpha: between(0.4, 0.9), color: "#fff" };
        },
        draw: (ctx, p) => dot(ctx, p.size),
      });
    case "petals":
      return drift({
        count: 28,
        create: () => ({ size: between(5, 9), vx: between(8, 26), vy: between(20, 42), sway: between(10, 30), spin: between(-0.8, 0.8), alpha: between(0.6, 0.9), color: pick(["#fbcfe8", "#f9a8d4", "#fce7f3"]) }),
        draw: scaled(PETAL, 9),
      });
    case "leaves":
      return drift({
        count: 24,
        create: () => ({ size: between(8, 14), vx: between(6, 30), vy: between(28, 55), sway: between(16, 44), spin: between(-1, 1), alpha: between(0.65, 0.95), color: pick(["#ea580c", "#d97706", "#b91c1c", "#ca8a04", "#92400e"]) }),
        draw: scaled(LEAF, 10),
      });
    case "hearts":
      return drift({
        count: 22,
        create: () => ({ size: between(6, 14), vx: 0, vy: -between(16, 38), sway: between(8, 22), spin: 0, alpha: between(0.4, 0.8), color: pick(["#fb7185", "#f43f5e", "#f9a8d4"]) }),
        draw: (ctx, p) => {
          ctx.rotate(Math.sin(p.age) * 0.25);
          ctx.scale(p.size / 10, p.size / 10);
          ctx.fill(HEART);
        },
      });
    case "embers":
      return drift({
        count: 70,
        create: () => ({ size: between(1, 2.8), vx: between(-4, 12), vy: -between(24, 70), sway: between(8, 30), spin: 0, alpha: between(0.5, 1), color: pick(["#fb923c", "#f97316", "#fbbf24"]) }),
        draw: (ctx, p) => {
          ctx.globalAlpha *= 0.6 + 0.4 * Math.sin(p.age * 6);
          glow(ctx, p);
        },
      });
    case "fireflies":
      return drift({
        count: 40,
        create: () => ({ size: between(1.5, 3), vx: between(-10, 10), vy: between(-7, 7), sway: between(8, 24), spin: 0, alpha: 1, color: pick(["#d9f99d", "#fde68a"]) }),
        draw: (ctx, p) => {
          // They blink slowly and are dark in between.
          ctx.globalAlpha = Math.max(0, Math.sin(p.age * 0.9)) * 0.9;
          glow(ctx, p);
        },
      });
    case "bats":
      return drift({
        count: 9,
        create: () => ({ size: between(12, 26), vx: pick([-1, 1]) * between(50, 110), vy: between(-8, 8), sway: between(10, 40), spin: 0, alpha: between(0.75, 0.95), color: "#0b0712" }),
        draw: (ctx, p) => {
          // Outlined, so they also show on dark wallpapers.
          ctx.translate(0, Math.sin(p.age * 2) * 14);
          ctx.scale((p.size / 18) * (0.65 + 0.35 * Math.sin(p.age * 11)), p.size / 18);
          ctx.fill(BAT);
          ctx.strokeStyle = "rgb(192 132 252 / 0.55)";
          ctx.lineWidth = 0.6;
          ctx.stroke(BAT);
        },
      });
    case "fireworks":
      return fireworks(isParty);
  }
}
