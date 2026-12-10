import { clamp, sampleHeight, SITES, WORLD, type Heightfield, type SiteId, type Vec3 } from '@cmr/core';

/** Metres from the player to the rim of the compass. */
const RANGE = 120;

const MARKS: Array<{ site: SiteId; label: string; color: string }> = [
  { site: 'summit', label: 'Summit', color: '#e8eefc' },
  { site: 'lake', label: 'Lake', color: '#79b4ff' },
  { site: 'monolith', label: 'Monoliths', color: '#c19bff' },
  { site: 'gate', label: 'Gate', color: '#e3bc6a' },
  { site: 'grove', label: 'Grove', color: '#8fd9b6' },
  { site: 'ruins', label: 'Ruins', color: '#b9c4d6' },
];

export interface Waypoint {
  label: string;
  position: Vec3;
}

/** The astrolabe: a heading-up map of the mountain with landmarks and the active waypoint. */
export class Compass {
  private map: HTMLCanvasElement | null = null;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly size: number;
  private readonly canvas: HTMLCanvasElement;
  private readonly caption: HTMLElement;

  constructor(canvas: HTMLCanvasElement, caption: HTMLElement) {
    this.canvas = canvas;
    this.caption = caption;
    this.ctx = canvas.getContext('2d')!;
    this.size = canvas.width;
  }

  /** Paints the terrain once per build with hill shading. */
  setTerrain(hf: Heightfield, water: number, snowLine: number): void {
    const n = 220;
    const map = document.createElement('canvas');
    map.width = map.height = n;
    const ctx = map.getContext('2d')!;
    const image = ctx.createImageData(n, n);
    const step = WORLD.size / n;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const x = -WORLD.half + (i + 0.5) * step;
        const z = -WORLD.half + (j + 0.5) * step;
        const y = sampleHeight(hf, x, z);
        const shade = clamp(1 + (y - sampleHeight(hf, x - 3, z - 3)) * 0.12, 0.55, 1.45);
        let rgb: [number, number, number];
        if (y < water) rgb = [24, 48, 96];
        else if (y > snowLine) rgb = [150, 162, 196];
        else {
          const t = clamp((y - water) / Math.max(1, snowLine - water), 0, 1);
          rgb = [40 + 50 * t, 28 + 36 * t, 74 + 56 * t];
        }
        image.data.set([rgb[0] * shade, rgb[1] * shade, rgb[2] * shade, 255], (j * n + i) * 4);
      }
    }
    ctx.putImageData(image, 0, 0);
    this.map = map;
  }

  draw(position: Vec3, yaw: number, waypoint: Waypoint | null): void {
    const { ctx, size } = this;
    const r = size / 2;
    const scale = (r - 22) / RANGE;
    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.translate(r, r);

    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r - 22, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#0d0a1e';
    ctx.fillRect(-r, -r, size, size);
    ctx.rotate(yaw);
    if (this.map) {
      ctx.globalAlpha = 0.92;
      ctx.drawImage(
        this.map,
        (-WORLD.half - position.x) * scale,
        (-WORLD.half - position.z) * scale,
        WORLD.size * scale,
        WORLD.size * scale,
      );
      ctx.globalAlpha = 1;
    }
    for (const mark of MARKS) {
      const site = SITES[mark.site];
      this.diamond((site.x - position.x) * scale, (site.z - position.z) * scale, 7, mark.color);
    }
    ctx.restore();

    this.rim(r, yaw);
    if (waypoint) this.pointer(r, yaw, position, waypoint, scale);

    // The player is always at the centre, facing up.
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.lineTo(8, 9);
    ctx.lineTo(0, 4);
    ctx.lineTo(-8, 9);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    const label = waypoint
      ? `${waypoint.label}, ${Math.round(Math.hypot(waypoint.position.x - position.x, waypoint.position.z - position.z))} m`
      : '';
    if (this.caption.textContent !== label) this.caption.textContent = label;
    this.canvas.setAttribute('aria-label', label ? `Compass. Waypoint: ${label}` : 'Compass');
  }

  private rim(r: number, yaw: number): void {
    const { ctx } = this;
    ctx.strokeStyle = 'rgba(227, 188, 106, 0.65)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, r - 22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(185, 196, 214, 0.45)';
    for (let k = 0; k < 48; k++) {
      const a = (k / 48) * Math.PI * 2 + yaw;
      const inner = r - (k % 4 === 0 ? 20 : 17);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
      ctx.lineTo(Math.cos(a) * (r - 13), Math.sin(a) * (r - 13));
      ctx.stroke();
    }
    ctx.font = '600 20px Cinzel, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // North is -Z.
    for (const [letter, angle] of [
      ['N', -Math.PI / 2],
      ['E', 0],
      ['S', Math.PI / 2],
      ['W', Math.PI],
    ] as const) {
      const a = angle + yaw;
      ctx.fillStyle = letter === 'N' ? '#e3bc6a' : '#b9c4d6';
      ctx.fillText(letter, Math.cos(a) * (r - 8), Math.sin(a) * (r - 8));
    }
  }

  private pointer(r: number, yaw: number, position: Vec3, waypoint: Waypoint, scale: number): void {
    const dx = (waypoint.position.x - position.x) * scale;
    const dz = (waypoint.position.z - position.z) * scale;
    let x = dx * Math.cos(yaw) - dz * Math.sin(yaw);
    let y = dx * Math.sin(yaw) + dz * Math.cos(yaw);
    const limit = r - 30;
    const length = Math.hypot(x, y);
    if (length > limit) {
      x *= limit / length;
      y *= limit / length;
    }
    this.diamond(x, y, 11, '#ffd978');
    this.ctx.strokeStyle = '#1a1206';
    this.ctx.stroke();
  }

  private diamond(x: number, y: number, size: number, color: string): void {
    const { ctx } = this;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y - size);
    ctx.lineTo(x + size * 0.75, y);
    ctx.lineTo(x, y + size);
    ctx.lineTo(x - size * 0.75, y);
    ctx.closePath();
    ctx.fill();
  }
}
