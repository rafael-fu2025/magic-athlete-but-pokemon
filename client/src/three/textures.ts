import cardBackUrl from '../assets/card-back.jpg';
import * as THREE from 'three';
import {
  getPokemonArtworkUrl,
  RACERS,
  TRACKS,
  type RacerId,
  type TrackSide,
} from '@magic-athlete-pokemon/shared';

const TILE_HEX: Record<string, string> = {
  pink: '#FF5C93',
  yellow: '#FFD43B',
  green: '#37C871',
  blue: '#38A1F3',
  red: '#FF5252',
  start: '#2DD4BF',
  finish: '#1E293B',
};

const textureCache = new Map<string, THREE.CanvasTexture>();
const imageCache = new Map<string, HTMLImageElement>();

export function loadPokemonImage(
  dexNumber: number,
  onLoad?: (img: HTMLImageElement) => void
): HTMLImageElement | null {
  const url = getPokemonArtworkUrl(dexNumber);
  const existing = imageCache.get(url);
  if (existing && existing.complete && existing.naturalWidth > 0) {
    return existing;
  }
  if (!existing) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      onLoad?.(img);
    };
    img.src = url;
    imageCache.set(url, img);
  } else if (onLoad) {
    existing.addEventListener('load', () => onLoad(existing), { once: true });
  }
  return null;
}

/** Procedural lush tropical meadow grass texture for the 3D tabletop */
export function createGrassTexture(): THREE.CanvasTexture {
  const key = 'grass_tabletop';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Rich tropical Alolan grass base
  ctx.fillStyle = '#246B2E';
  ctx.fillRect(0, 0, size, size);

  // Subtle organic patches
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let i = 0; i < 450; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 10 + rand() * 26;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(48, 128, 52, 0.22)' : 'rgba(22, 74, 30, 0.22)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp grass blades
  for (let i = 0; i < 5500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const h = 4 + rand() * 9;
    const lean = (rand() - 0.5) * 4;
    const g = 105 + Math.floor(rand() * 58);
    ctx.strokeStyle = `rgba(${28 + Math.floor(rand() * 28)}, ${g}, ${34 + Math.floor(rand() * 22)}, 0.65)`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + lean, y - h);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 10);
  tex.colorSpace = THREE.SRGBColorSpace;
  textureCache.set(key, tex);
  return tex;
}

/** High-res Nano Banana generated Alolan Athlete card back texture (razor sharp with mipmaps & anisotropy) */
export function createCardBackTexture(): THREE.Texture {
  const key = 'card_back_starburst_hd';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const loader = new THREE.TextureLoader();
  const tex = loader.load(cardBackUrl);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 16;
  textureCache.set(key, tex as unknown as THREE.CanvasTexture);
  return tex;
}

/** High-res 2048x1536 pop-art Alola Island board texture */
export function createIslandBoardTexture(trackSide: TrackSide): THREE.CanvasTexture {
  const key = `board_${trackSide}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const track = TRACKS[trackSide];
  const w = 2048;
  const h = 1536;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const toPx = (nx: number, nz: number): [number, number] => [
    w * 0.5 + nx * (w * 0.455),
    h * 0.5 + nz * (h * 0.445),
  ];

  // Clear transparent background around the island board silhouette
  ctx.clearRect(0, 0, w, h);

  // Island outer dark ink board base
  const boardGrad = ctx.createRadialGradient(w * 0.5, h * 0.5, 120, w * 0.5, h * 0.5, 920);
  if (trackSide === 'melemele') {
    boardGrad.addColorStop(0, '#FEF08A');
    boardGrad.addColorStop(0.6, '#38BDF8');
    boardGrad.addColorStop(1, '#0284C7');
  } else if (trackSide === 'akala') {
    boardGrad.addColorStop(0, '#FCA5A5');
    boardGrad.addColorStop(0.55, '#34D399');
    boardGrad.addColorStop(1, '#047857');
  } else if (trackSide === 'ula_ula') {
    boardGrad.addColorStop(0, '#E0E7FF');
    boardGrad.addColorStop(0.55, '#F59E0B');
    boardGrad.addColorStop(1, '#991B1B');
  } else {
    boardGrad.addColorStop(0, '#DDD6FE');
    boardGrad.addColorStop(0.55, '#A855F7');
    boardGrad.addColorStop(1, '#4C1D95');
  }

  // Thick rounded board card
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.roundRect(24, 24, w - 48, h - 48, 86);
  ctx.fill();

  ctx.fillStyle = boardGrad;
  ctx.beginPath();
  ctx.roundRect(48, 48, w - 96, h - 96, 68);
  ctx.fill();

  // Subtle decorative tropical island water/topo rings in center
  ctx.save();
  ctx.globalAlpha = 0.22;
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 10;
  for (let r = 180; r <= 540; r += 120) {
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.5, r * 1.25, r * 0.88, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // Draw connecting track rail lines underneath tiles (including branches!)
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const sp of track.spaces) {
    const [x1, y1] = toPx(sp.x, sp.z);
    const targets: number[] = [];
    if (sp.branchOptions) {
      for (const b of sp.branchOptions) targets.push(b.nextSpace);
    } else if (sp.nextIndex !== undefined) {
      targets.push(sp.nextIndex);
    } else if (sp.index < 30) {
      targets.push(sp.index + 1);
    }
    for (const tid of targets) {
      const next = track.spaces[tid];
      if (!next) continue;
      const [x2, y2] = toPx(next.x, next.z);
      // Thick black backing
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 136;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      // Subtle golden directional chevron at segment midpoint
      const mx = (x1 + x2) * 0.5;
      const my = (y1 + y2) * 0.5;
      const ang = Math.atan2(y2 - y1, x2 - x1);
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(ang);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(-10, -14);
      ctx.lineTo(10, 0);
      ctx.lineTo(-10, 14);
      ctx.stroke();
      ctx.restore();
    }
  }
  ctx.restore();

  // Island title emblem placed in a verified unobstructed pocket (zero tile overlap!)
  const plaqueX = trackSide === 'melemele' ? w * 0.5 : w * 0.81;
  const plaqueY = trackSide === 'melemele' ? h * 0.535 : h * 0.905;
  const plaqueW = 420;
  const plaqueH = 96;
  ctx.save();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
  ctx.beginPath();
  ctx.roundRect(plaqueX - plaqueW / 2, plaqueY - plaqueH / 2, plaqueW, plaqueH, 26);
  ctx.fill();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 6;
  ctx.stroke();

  ctx.fillStyle = track.themeColor;
  ctx.font = '900 34px "Archivo Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(track.name.toUpperCase(), plaqueX, plaqueY - 14);

  ctx.fillStyle = '#E2E8F0';
  ctx.font = '700 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`${track.badge}  ${track.islandName.toUpperCase()}`, plaqueX, plaqueY + 22);
  ctx.restore();

  // Draw every individual tile with large, generous tabletop box sizing (~65% larger area)
  const tileW = 164;
  const tileH = 144;
  for (const sp of track.spaces) {
    const [cx, cy] = toPx(sp.x, sp.z);
    const x = cx - tileW / 2;
    const y = cy - tileH / 2;

    // Outer black tile border
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.roundRect(x - 10, y - 10, tileW + 20, tileH + 20, 26);
    ctx.fill();

    // Tile fill with crisp top-left glossy bevel highlight
    ctx.fillStyle = TILE_HEX[sp.color] ?? '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(x, y, tileW, tileH, 20);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.beginPath();
    ctx.roundRect(x + 6, y + 6, tileW - 12, tileH * 0.36, 14);
    ctx.fill();

    // Finish checkerboard pattern
    if (sp.type === 'finish') {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x, y, tileW, tileH, 20);
      ctx.clip();
      const sq = 26;
      for (let gx = 0; gx < tileW; gx += sq) {
        for (let gy = 0; gy < tileH; gy += sq) {
          ctx.fillStyle = ((gx / sq + gy / sq) | 0) % 2 === 0 ? '#FFFFFF' : '#111827';
          ctx.fillRect(x + gx, y + gy, sq, sq);
        }
      }
      ctx.restore();
      ctx.fillStyle = '#EF4444';
      ctx.beginPath();
      ctx.roundRect(cx - 66, cy - 28, 132, 56, 12);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 30px "Archivo Black", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('FINISH', cx, cy + 1);
      continue;
    }

    if (sp.type === 'start') {
      ctx.fillStyle = '#EF4444';
      ctx.font = '900 40px "Archivo Black", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 10;
      ctx.strokeText('START', cx, cy);
      ctx.fillText('START', cx, cy);
      continue;
    }

    // Space index badge in corner
    ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
    ctx.beginPath();
    ctx.roundRect(x + 8, y + 8, 46, 32, 10);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 22px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(sp.index), x + 31, y + 25);

    // Special space graphics
    if (sp.type === 'arrow' && sp.arrowDelta) {
      const isPos = sp.arrowDelta > 0;
      ctx.fillStyle = isPos ? '#16A34A' : '#DC2626';
      ctx.beginPath();
      ctx.roundRect(cx - 44, cy - 12, 88, 52, 12);
      ctx.fill();
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 30px "Archivo Black", sans-serif';
      ctx.fillText(isPos ? `▲+${sp.arrowDelta}` : `▼${sp.arrowDelta}`, cx, cy + 15);
    } else if (sp.type === 'faint') {
      ctx.fillStyle = '#7E22CE';
      ctx.beginPath();
      ctx.roundRect(cx - 50, cy - 10, 100, 50, 12);
      ctx.fill();
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.fillStyle = '#FEF08A';
      ctx.font = '900 22px "Archivo Black", sans-serif';
      ctx.fillText('FAINT!', cx, cy + 16);
    } else if (sp.type === 'z_crystal') {
      // Faceted golden Z-Crystal diamond
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 24);
      ctx.lineTo(cx + 34, cy + 14);
      ctx.lineTo(cx, cy + 48);
      ctx.lineTo(cx - 34, cy + 14);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 22px "Archivo Black", sans-serif';
      ctx.fillText('Z+1', cx, cy + 15);
    } else if (sp.type === 'mountain') {
      // Snow-capped mountain peak with 6+ TO PASS
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 28);
      ctx.lineTo(cx + 50, cy + 44);
      ctx.lineTo(cx - 50, cy + 44);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 5;
      ctx.stroke();
      // Snow cap
      ctx.fillStyle = '#F8FAFC';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 24);
      ctx.lineTo(cx + 20, cy + 4);
      ctx.lineTo(cx - 20, cy + 4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FDE047';
      ctx.font = '900 22px "Archivo Black", sans-serif';
      ctx.fillText('6+ PASS', cx, cy + 28);
    } else if (sp.type === 'branch') {
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.roundRect(cx - 48, cy - 10, 96, 48, 12);
      ctx.fill();
      ctx.fillStyle = '#F472B6';
      ctx.font = '900 24px "Archivo Black", sans-serif';
      ctx.fillText('◀ SPLIT ▶', cx, cy + 15);
    } else if (sp.milestone) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
      ctx.font = '900 44px "Archivo Black", sans-serif';
      ctx.fillText(String(sp.milestone), cx, cy + 16);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/** Upright Pokémon standee sticker texture with official artwork + thick comic cutout border */
export function createStandeeTexture(racerId: RacerId, playerColor: string): THREE.CanvasTexture {
  const key = `standee_${racerId}_${playerColor}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const racer = RACERS[racerId];
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  const draw = (img: HTMLImageElement | null) => {
    ctx.clearRect(0, 0, size, size);

    // Colored acrylic standee backing shield with thick black outline
    ctx.save();
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.roundRect(36, 20, size - 72, size - 36, 68);
    ctx.fill();

    const bgGrad = ctx.createLinearGradient(0, 20, 0, size - 20);
    bgGrad.addColorStop(0, '#FFFFFF');
    bgGrad.addColorStop(0.75, racer.accent + '44');
    bgGrad.addColorStop(1, playerColor);
    ctx.fillStyle = bgGrad;
    ctx.beginPath();
    ctx.roundRect(50, 34, size - 100, size - 64, 56);
    ctx.fill();

    // Colored player rim
    ctx.strokeStyle = playerColor;
    ctx.lineWidth = 14;
    ctx.stroke();

    if (img) {
      // Draw official Pokémon artwork centered cleanly inside standee
      const pad = 74;
      const drawW = size - pad * 2;
      const drawH = size - pad * 2 - 20;
      ctx.drawImage(img, pad, pad - 18, drawW, drawH);
    } else {
      // Instant fallback badge while image loads
      ctx.font = '180px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(racer.badge, size / 2, size / 2 - 24);
    }

    // Bottom name pill
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.roundRect(66, size - 104, size - 132, 64, 20);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 28px "Archivo Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = racer.name.length > 15 ? racer.name.slice(0, 14) + '…' : racer.name;
    ctx.fillText(label.toUpperCase(), size / 2, size - 72);
    ctx.restore();

    tex.needsUpdate = true;
  };

  const readyImg = loadPokemonImage(racer.dexNumber, (loaded) => draw(loaded));
  draw(readyImg);

  textureCache.set(key, tex);
  return tex;
}

/** Face-up 3D tabletop Pokémon card texture (Hakamo-o pop-art card layout) */
export function createCardFaceTexture(racerId: RacerId): THREE.CanvasTexture {
  const key = `card_face_${racerId}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const racer = RACERS[racerId];
  const w = 360;
  const h = 500;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  const draw = (img: HTMLImageElement | null) => {
    // Thick black card outer border
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, w, h);

    // Accent card frame
    ctx.fillStyle = racer.accent;
    ctx.beginPath();
    ctx.roundRect(14, 14, w - 28, h - 28, 16);
    ctx.fill();

    // Top name banner
    ctx.fillStyle = '#0F172A';
    ctx.font = '900 26px "Archivo Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(racer.name, w / 2, 46);

    // Rounded artwork window
    ctx.fillStyle = '#FFFDF7';
    ctx.beginPath();
    ctx.roundRect(26, 70, w - 52, 224, 16);
    ctx.fill();
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 6;
    ctx.stroke();

    if (img) {
      ctx.drawImage(img, 76, 78, 208, 208);
    } else {
      ctx.font = '104px sans-serif';
      ctx.fillText(racer.badge, w / 2, 184);
    }

    // Power title box
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(26, 308, w - 52, 42, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0F172A';
    ctx.font = '900 18px "Archivo Black", sans-serif';
    ctx.fillText(racer.powerTitle, w / 2, 330);

    // Power rules text box
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(26, 358, w - 52, 114, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#1E293B';
    ctx.font = '700 15px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    const words = racer.powerText.split(' ');
    const lines: string[] = [];
    let cur = '';
    for (const word of words) {
      const test = cur ? `${cur} ${word}` : word;
      if (ctx.measureText(test).width > w - 78) {
        lines.push(cur);
        cur = word;
      } else {
        cur = test;
      }
    }
    if (cur) lines.push(cur);
    lines.slice(0, 4).forEach((ln, idx) => {
      ctx.fillText(ln, w / 2, 382 + idx * 22);
    });

    tex.needsUpdate = true;
  };

  const readyImg = loadPokemonImage(racer.dexNumber, (loaded) => draw(loaded));
  draw(readyImg);

  textureCache.set(key, tex);
  return tex;
}

const DIE_PIP_POS: Record<number, Array<[number, number]>> = {
  1: [[0.5, 0.5]],
  2: [[0.27, 0.27], [0.73, 0.73]],
  3: [[0.25, 0.25], [0.5, 0.5], [0.75, 0.75]],
  4: [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]],
  5: [[0.25, 0.25], [0.75, 0.25], [0.5, 0.5], [0.25, 0.75], [0.75, 0.75]],
  6: [[0.27, 0.23], [0.73, 0.23], [0.27, 0.5], [0.73, 0.5], [0.27, 0.77], [0.73, 0.77]],
};

const bumpCache = new Map<number, THREE.CanvasTexture>();

/** Recessed-pip height/bump map for realistic molded acrylic dice */
export function createDieBumpTexture(pips: number): THREE.CanvasTexture {
  const cached = bumpCache.get(pips);
  if (cached) return cached;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Smooth raised acrylic surface
  ctx.fillStyle = '#EAEAEA';
  ctx.fillRect(0, 0, size, size);

  // Subtle rounded edge falloff
  const edgeGrad = ctx.createRadialGradient(size / 2, size / 2, size * 0.34, size / 2, size / 2, size * 0.68);
  edgeGrad.addColorStop(0, 'rgba(255,255,255,0)');
  edgeGrad.addColorStop(1, 'rgba(90,90,90,0.45)');
  ctx.fillStyle = edgeGrad;
  ctx.fillRect(0, 0, size, size);

  // Deep concave recessed pips
  for (const [px, py] of DIE_PIP_POS[pips] ?? DIE_PIP_POS[1]) {
    const cx = px * size;
    const cy = py * size;
    const r = size * 0.095;
    const grad = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
    grad.addColorStop(0, '#101010');
    grad.addColorStop(0.75, '#353535');
    grad.addColorStop(1, '#E0E0E0');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  bumpCache.set(pips, tex);
  return tex;
}

/** High-res 512x512 glossy acrylic 3D die face texture with recessed ivory pips */
export function createDieFaceTexture(pips: number, color: string): THREE.CanvasTexture {
  const key = `die_pbr_${pips}_${color}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Rich base resin color with gentle center-to-corner sheen
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, size, size);

  const sheen = ctx.createRadialGradient(size * 0.38, size * 0.34, size * 0.06, size * 0.5, size * 0.5, size * 0.72);
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0.28)');
  sheen.addColorStop(0.55, 'rgba(255, 255, 255, 0.0)');
  sheen.addColorStop(1, 'rgba(0, 0, 0, 0.22)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, size, size);

  // Subtle recessed inner bevel frame
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.roundRect(22, 22, size - 44, size - 44, 52);
  ctx.stroke();

  // Concave glossy ivory pips with soft inner occlusion rim
  for (const [px, py] of DIE_PIP_POS[pips] ?? DIE_PIP_POS[1]) {
    const cx = px * size;
    const cy = py * size;
    const r = size * 0.088;

    // Outer recessed rim shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.12, 0, Math.PI * 2);
    ctx.fill();

    // Concave ivory paint fill
    const pipGrad = ctx.createRadialGradient(cx - r * 0.22, cy - r * 0.22, r * 0.12, cx, cy, r);
    pipGrad.addColorStop(0, '#FFFFFF');
    pipGrad.addColorStop(0.7, '#F1F5F9');
    pipGrad.addColorStop(1, '#CBD5E1');
    ctx.fillStyle = pipGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    // Crisp specular pinpoint highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.beginPath();
    ctx.arc(cx - r * 0.28, cy - r * 0.28, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = 16;
  textureCache.set(key, tex);
  return tex;
}

/** Floating player nameplate canvas texture for 3D table seats */
export function createNameplateTexture(
  name: string,
  color: string,
  points: number,
  isTurn: boolean
): THREE.CanvasTexture {
  const key = `plate_${name}_${color}_${points}_${isTurn ? 1 : 0}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const w = 512;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = isTurn ? '#FDE047' : '#0F172A';
  ctx.beginPath();
  ctx.roundRect(8, 8, w - 16, h - 16, 28);
  ctx.fill();

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(16, 16, w - 32, h - 32, 22);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 40px "Archivo Black", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const shortName = name.length > 12 ? name.slice(0, 11) + '…' : name;
  ctx.fillText(shortName, 36, h / 2 + 2);

  // Score pill on right
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.roundRect(w - 148, 28, 118, 72, 18);
  ctx.fill();
  ctx.fillStyle = '#FDE047';
  ctx.font = '900 36px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`${points}pt`, w - 89, h / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  textureCache.set(key, tex);
  return tex;
}

/** Sunlit Alola tropical sky dome gradient texture */
export function createSkyDomeTexture(): THREE.CanvasTexture {
  const key = 'alola_sky_dome';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#0284C7');
  grad.addColorStop(0.42, '#38BDF8');
  grad.addColorStop(0.72, '#BAE6FD');
  grad.addColorStop(0.92, '#FEF3C7');
  grad.addColorStop(1.0, '#FDE68A');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  textureCache.set(key, tex);
  return tex;
}

/** Crisp pop-art 1ST / 2ND / 3RD podium label texture */
export function createPodiumLabelTexture(
  rank: string,
  subLabel: string,
  bgColor: string,
  heightScale = 1
): THREE.CanvasTexture {
  const key = `podium_${rank}_${subLabel}_${bgColor}_${heightScale.toFixed(2)}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const w = 512;
  const h = Math.round(512 * heightScale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = bgColor;
  ctx.beginPath();
  ctx.roundRect(18, 18, w - 36, h - 36, 26);
  ctx.fill();

  // Top glossy sheen
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.beginPath();
  ctx.roundRect(28, 28, w - 56, Math.min(86, h * 0.24), 18);
  ctx.fill();

  // Bold rank circle badge
  const cx = w / 2;
  const cy = h * 0.48;
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 14;
  const rad = Math.min(115, h * 0.31);
  ctx.beginPath();
  ctx.arc(cx, cy, rad, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#0F172A';
  ctx.font = `900 ${Math.round(rad * 1.18)}px "Archivo Black", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(rank, cx, cy + 4);

  // Bottom 1ST / 2ND / 3RD ribbon
  if (h >= 300) {
    ctx.fillStyle = '#0F172A';
    ctx.font = '900 48px "Archivo Black", sans-serif';
    ctx.fillText(subLabel, cx, h - 62);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}
