import * as THREE from 'three';

function makeCanvas(size = 64): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(canvas: HTMLCanvasElement, maxAniso: number): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function seededRandom(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function paintNoiseBlock(
  ctx: CanvasRenderingContext2D,
  size: number,
  grid: number,
  palette: string[],
  seed: number,
  mortarColor?: string,
) {
  const rng = seededRandom(seed);
  const cell = size / grid;
  for (let y = 0; y < grid; y++) {
    for (let x = 0; x < grid; x++) {
      ctx.fillStyle = palette[Math.floor(rng() * palette.length)];
      ctx.fillRect(x * cell, y * cell, cell, cell);
    }
  }
  if (mortarColor) {
    ctx.strokeStyle = mortarColor;
    ctx.lineWidth = Math.max(1, Math.floor(size / 32));
    ctx.strokeRect(0, 0, size, size);
  }
}

export interface BiomeTextures {
  floorA: THREE.CanvasTexture;
  floorB: THREE.CanvasTexture;
  wall: THREE.CanvasTexture;
  wallTop: THREE.CanvasTexture;
  secretWall: THREE.CanvasTexture;
  pillar: THREE.CanvasTexture;
  accentTile: THREE.CanvasTexture;
  railTile: THREE.CanvasTexture;
  water: THREE.CanvasTexture;
  lava: THREE.CanvasTexture;
  spikePlate: THREE.CanvasTexture;
  crate: THREE.CanvasTexture;
  chestSide: THREE.CanvasTexture;
  chestTop: THREE.CanvasTexture;
  chestLegSide: THREE.CanvasTexture;
  chestLegTop: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

export function createBiomeTextures(floorId: number, maxAniso: number): BiomeTextures {
  const disposables: THREE.CanvasTexture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    disposables.push(t);
    return t;
  };

  // Floor Tile A
  const [fAC, fA] = makeCanvas(64);
  if (floorId === 1) {
    paintNoiseBlock(fA, 64, 16, ['#3a444d', '#404b55', '#343e47', '#45515c'], 101, '#262e35');
    fA.fillStyle = 'rgba(255,255,255,0.06)';
    fA.fillRect(2, 2, 60, 4);
    fA.fillRect(2, 2, 4, 60);
    fA.fillStyle = '#3f6e49';
    fA.fillRect(4, 4, 12, 8);
    fA.fillRect(4, 12, 8, 8);
    fA.fillStyle = '#4e8a58';
    fA.fillRect(8, 4, 8, 4);
    fA.fillRect(48, 48, 12, 12);
    fA.fillStyle = '#3f6e49';
    fA.fillRect(44, 52, 8, 8);
  } else if (floorId === 2) {
    // Abandoned mines rough stone + dirt flecks
    paintNoiseBlock(fA, 64, 16, ['#403932', '#474038', '#36302a', '#4d443a'], 151, '#24201b');
    fA.fillStyle = '#5c4b39';
    fA.fillRect(10, 12, 12, 8);
    fA.fillRect(40, 40, 14, 10);
    fA.fillStyle = 'rgba(96,165,250,0.22)';
    fA.fillRect(24, 18, 4, 4);
    fA.fillRect(48, 14, 4, 4);
  } else if (floorId === 3) {
    paintNoiseBlock(fA, 64, 16, ['#3d3531', '#453c37', '#352d29', '#4d423b'], 201, '#251e1b');
    fA.fillStyle = '#29211d';
    fA.fillRect(30, 0, 4, 64);
    fA.fillRect(0, 30, 64, 4);
    fA.fillStyle = 'rgba(245,158,11,0.32)';
    fA.fillRect(14, 14, 4, 4);
    fA.fillRect(46, 42, 4, 4);
  } else {
    paintNoiseBlock(fA, 64, 16, ['#282330', '#2e2838', '#221d2a', '#352d3f'], 301, '#16121c');
    fA.fillStyle = 'rgba(192,132,252,0.14)';
    fA.fillRect(2, 2, 60, 4);
    fA.fillStyle = '#1b1623';
    fA.fillRect(2, 30, 60, 4);
    fA.fillRect(30, 2, 4, 60);
  }
  const floorA = track(finalizeTexture(fAC, maxAniso));

  // Floor Tile B (patterned/inlay)
  const [fBC, fB] = makeCanvas(64);
  if (floorId === 1) {
    paintNoiseBlock(fB, 64, 16, ['#46525c', '#3c464f', '#4e5b66', '#38414a'], 102, '#252d34');
    fB.fillStyle = '#2b333a';
    fB.fillRect(0, 30, 64, 4);
    fB.fillRect(30, 0, 4, 30);
    fB.fillRect(14, 34, 4, 30);
    fB.fillStyle = 'rgba(16,185,129,0.22)';
    fB.fillRect(26, 26, 12, 12);
  } else if (floorId === 2) {
    paintNoiseBlock(fB, 64, 16, ['#4c4239', '#413830', '#54493f'], 152, '#26201a');
    // Timber plank slats
    fB.fillStyle = '#6b4728';
    fB.fillRect(6, 6, 52, 12);
    fB.fillRect(6, 26, 52, 12);
    fB.fillRect(6, 46, 52, 12);
    fB.fillStyle = '#3b2514';
    fB.fillRect(6, 18, 52, 2);
    fB.fillRect(6, 38, 52, 2);
  } else if (floorId === 3) {
    paintNoiseBlock(fB, 64, 16, ['#4a3f38', '#3e352f', '#54473e', '#38302b'], 202, '#241c19');
    fB.strokeStyle = '#78522d';
    fB.lineWidth = 4;
    fB.strokeRect(10, 10, 44, 44);
    fB.fillStyle = '#221712';
    fB.fillRect(14, 14, 36, 36);
    fB.fillStyle = '#f59e0b';
    fB.fillRect(18, 22, 28, 4);
    fB.fillRect(18, 38, 28, 4);
  } else {
    paintNoiseBlock(fB, 64, 16, ['#2c2536', '#342c40', '#241e2c', '#3b3148'], 302, '#141019');
    fB.strokeStyle = '#6b2737';
    fB.lineWidth = 3;
    fB.strokeRect(14, 14, 36, 36);
    fB.fillStyle = 'rgba(245,158,11,0.38)';
    fB.fillRect(28, 28, 8, 8);
  }
  const floorB = track(finalizeTexture(fBC, maxAniso));

  // Wall Bricks
  const [wC, w] = makeCanvas(64);
  const wallBase =
    floorId === 1
      ? ['#535d66', '#4a545d', '#5c6770', '#444e56']
      : floorId === 2
        ? ['#574b40', '#4c4138', '#615447', '#423930']
        : floorId === 3
          ? ['#574941', '#4c3f38', '#615147', '#423630']
          : ['#3a3145', '#31293b', '#443952', '#292231'];
  paintNoiseBlock(w, 64, 16, wallBase, 401 + floorId);
  w.fillStyle = floorId === 4 ? '#17121e' : '#24201c';
  for (let row = 0; row < 4; row++) {
    w.fillRect(0, row * 16, 64, 2);
    const offset = row % 2 === 0 ? 0 : 16;
    w.fillRect(offset, row * 16, 2, 16);
    w.fillRect((offset + 32) % 64, row * 16, 2, 16);
    w.fillStyle = 'rgba(255,255,255,0.08)';
    w.fillRect(0, row * 16 + 2, 64, 2);
    w.fillStyle = floorId === 4 ? '#17121e' : '#24201c';
  }
  if (floorId === 1) {
    w.fillStyle = '#3f7649';
    w.fillRect(6, 0, 12, 10);
    w.fillRect(10, 10, 6, 8);
    w.fillRect(42, 0, 10, 14);
  } else if (floorId === 2) {
    // Timber mining cross-beam + iron ore speck
    w.fillStyle = '#6b4226';
    w.fillRect(0, 12, 64, 8);
    w.fillStyle = '#38bdf8';
    w.fillRect(14, 38, 6, 6);
    w.fillRect(44, 42, 6, 6);
  } else if (floorId === 3) {
    w.fillStyle = '#b45309';
    w.fillRect(0, 28, 64, 6);
    w.fillStyle = '#f59e0b';
    w.fillRect(8, 29, 8, 4);
    w.fillRect(40, 29, 8, 4);
  } else {
    w.fillStyle = '#991b1b';
    w.fillRect(0, 30, 64, 4);
    w.fillStyle = '#c084fc';
    w.fillRect(14, 14, 6, 6);
    w.fillRect(42, 44, 6, 6);
  }
  const wall = track(finalizeTexture(wC, maxAniso));

  // Secret Cracked Wall (clear visual hint with fractures + warm rune glint!)
  const [swC, sw] = makeCanvas(64);
  sw.drawImage(wC, 0, 0);
  sw.strokeStyle = '#090b0f';
  sw.lineWidth = 4;
  sw.beginPath();
  sw.moveTo(10, 8);
  sw.lineTo(28, 26);
  sw.lineTo(20, 42);
  sw.lineTo(44, 58);
  sw.moveTo(28, 26);
  sw.lineTo(52, 20);
  sw.stroke();
  sw.strokeStyle = 'rgba(245,158,11,0.75)';
  sw.lineWidth = 2;
  sw.beginPath();
  sw.moveTo(12, 10);
  sw.lineTo(29, 27);
  sw.lineTo(22, 42);
  sw.stroke();
  const secretWall = track(finalizeTexture(swC, maxAniso));

  // Wall top cap
  const [wtC, wt] = makeCanvas(64);
  paintNoiseBlock(wt, 64, 16, ['#222730', '#282e38', '#1d222a'], 501 + floorId, '#0d0f14');
  const wallTop = track(finalizeTexture(wtC, maxAniso));

  // Carved Pillar
  const [pC, p] = makeCanvas(64);
  paintNoiseBlock(
    p,
    64,
    16,
    floorId === 1
      ? ['#65707a', '#59636c', '#717d87']
      : floorId === 2
        ? ['#78522d', '#6b4523', '#875c34']
        : floorId === 3
          ? ['#6e5c50', '#5f4f45', '#7d695b']
          : ['#493d57', '#3f344c', '#544663'],
    601 + floorId,
    '#1f242c',
  );
  p.fillStyle = 'rgba(0,0,0,0.22)';
  p.fillRect(14, 6, 4, 52);
  p.fillRect(30, 6, 4, 52);
  p.fillRect(46, 6, 4, 52);
  p.fillStyle = floorId === 1 ? '#10b981' : floorId === 2 ? '#38bdf8' : floorId === 3 ? '#f59e0b' : '#ef4444';
  p.fillRect(0, 6, 64, 4);
  p.fillRect(0, 54, 64, 4);
  const pillar = track(finalizeTexture(pC, maxAniso));

  // Accent Runner / Ancient Temple Tile
  const [acC, ac] = makeCanvas(64);
  paintNoiseBlock(
    ac,
    64,
    16,
    floorId === 1
      ? ['#245242', '#285c4a', '#1f4739']
      : floorId === 2
        ? ['#3b4958', '#33404d', '#445464']
        : floorId === 3
          ? ['#6e3b14', '#7a4217', '#5c3110']
          : ['#591b27', '#661f2d', '#4a1620'],
    701 + floorId,
  );
  ac.strokeStyle = '#eab308';
  ac.lineWidth = 4;
  ac.strokeRect(4, 4, 56, 56);
  ac.strokeRect(20, 20, 24, 24);
  const accentTile = track(finalizeTexture(acC, maxAniso));

  // Abandoned Mine Rail Tile
  const [rC, r] = makeCanvas(64);
  paintNoiseBlock(r, 64, 16, ['#3a332c', '#433b33', '#332c26'], 777);
  // Wooden ties
  r.fillStyle = '#6b4226';
  for (let y = 4; y < 64; y += 16) {
    r.fillRect(6, y, 52, 8);
  }
  // Iron rails
  r.fillStyle = '#94a3b8';
  r.fillRect(14, 0, 6, 64);
  r.fillRect(44, 0, 6, 64);
  r.fillStyle = '#cbd5e1';
  r.fillRect(16, 0, 2, 64);
  r.fillRect(46, 0, 2, 64);
  const railTile = track(finalizeTexture(rC, maxAniso));

  // Underground Lake Water
  const [waC, wa] = makeCanvas(64);
  paintNoiseBlock(wa, 64, 16, ['#0ea5e9', '#0284c7', '#0369a1', '#38bdf8'], 811);
  wa.fillStyle = 'rgba(224,242,254,0.35)';
  wa.fillRect(8, 12, 16, 4);
  wa.fillRect(36, 28, 18, 4);
  wa.fillRect(14, 48, 20, 4);
  const water = track(finalizeTexture(waC, maxAniso));

  // Glowing Lava
  const [laC, la] = makeCanvas(64);
  paintNoiseBlock(la, 64, 16, ['#ea580c', '#f97316', '#dc2626', '#facc15'], 819);
  la.fillStyle = '#fef08a';
  la.fillRect(10, 14, 14, 6);
  la.fillRect(36, 38, 16, 6);
  la.fillRect(18, 48, 10, 4);
  const lava = track(finalizeTexture(laC, maxAniso));

  // Spike Trap Plate
  const [spC, sp] = makeCanvas(64);
  paintNoiseBlock(sp, 64, 16, ['#334155', '#3f4d61', '#293548'], 833, '#111827');
  sp.fillStyle = '#090d16';
  const holes = [14, 32, 50];
  for (const hx of holes) {
    for (const hy of holes) {
      sp.fillRect(hx - 4, hy - 4, 8, 8);
    }
  }
  sp.strokeStyle = '#94a3b8';
  sp.lineWidth = 3;
  sp.strokeRect(4, 4, 56, 56);
  const spikePlate = track(finalizeTexture(spC, maxAniso));

  // Crate
  const [cC, c] = makeCanvas(64);
  paintNoiseBlock(c, 64, 16, ['#8c5b30', '#7c4e28', '#996436', '#6e4522'], 801);
  c.fillStyle = '#5c3719';
  c.fillRect(0, 0, 64, 8);
  c.fillRect(0, 56, 64, 8);
  c.fillRect(0, 0, 8, 64);
  c.fillRect(56, 0, 8, 64);
  c.strokeStyle = '#523015';
  c.lineWidth = 8;
  c.beginPath();
  c.moveTo(8, 8);
  c.lineTo(56, 56);
  c.stroke();
  c.fillStyle = '#94a3b8';
  c.fillRect(4, 4, 4, 4);
  c.fillRect(56, 4, 4, 4);
  c.fillRect(4, 56, 4, 4);
  c.fillRect(56, 56, 4, 4);
  const crate = track(finalizeTexture(cC, maxAniso));

  // Chest side & top
  const [chsC, chs] = makeCanvas(64);
  paintNoiseBlock(chs, 64, 16, ['#7c3f18', '#6b3513', '#8c491d'], 901);
  chs.fillStyle = '#eab308';
  chs.fillRect(0, 0, 64, 6);
  chs.fillRect(0, 58, 64, 6);
  chs.fillRect(0, 0, 6, 64);
  chs.fillRect(58, 0, 6, 64);
  chs.fillStyle = '#fef08a';
  chs.fillRect(26, 20, 12, 18);
  chs.fillStyle = '#475569';
  chs.fillRect(30, 26, 4, 8);
  const chestSide = track(finalizeTexture(chsC, maxAniso));

  const [chtC, cht] = makeCanvas(64);
  paintNoiseBlock(cht, 64, 16, ['#8c491d', '#7c3f18', '#995324'], 902);
  cht.fillStyle = '#eab308';
  cht.fillRect(0, 0, 64, 8);
  cht.fillRect(0, 56, 64, 8);
  cht.fillRect(0, 0, 8, 64);
  cht.fillRect(56, 0, 8, 64);
  cht.fillRect(28, 8, 8, 48);
  const chestTop = track(finalizeTexture(chtC, maxAniso));

  // Legendary Obsidian-Gold Chest
  const [clC, cl] = makeCanvas(64);
  paintNoiseBlock(cl, 64, 16, ['#1e162e', '#281d3b', '#171024'], 951);
  cl.fillStyle = '#facc15';
  cl.fillRect(0, 0, 64, 8);
  cl.fillRect(0, 56, 64, 8);
  cl.fillRect(0, 0, 8, 64);
  cl.fillRect(56, 0, 8, 64);
  cl.fillStyle = '#38bdf8';
  cl.fillRect(24, 18, 16, 20);
  cl.fillStyle = '#fef08a';
  cl.fillRect(28, 22, 8, 12);
  const chestLegSide = track(finalizeTexture(clC, maxAniso));

  const [cltC, clt] = makeCanvas(64);
  paintNoiseBlock(clt, 64, 16, ['#281d3b', '#1e162e', '#32244a'], 952);
  clt.fillStyle = '#facc15';
  clt.fillRect(0, 0, 64, 8);
  clt.fillRect(0, 56, 64, 8);
  clt.fillRect(0, 0, 8, 64);
  clt.fillRect(56, 0, 8, 64);
  clt.fillRect(26, 8, 12, 48);
  const chestLegTop = track(finalizeTexture(cltC, maxAniso));

  // Contact shadow
  const [shC, sh] = makeCanvas(64);
  const grad = sh.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(0,0,0,0.58)');
  grad.addColorStop(0.6, 'rgba(0,0,0,0.28)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  sh.fillStyle = grad;
  sh.fillRect(0, 0, 64, 64);
  const contactShadow = new THREE.CanvasTexture(shC);
  contactShadow.colorSpace = THREE.SRGBColorSpace;
  disposables.push(contactShadow);

  return {
    floorA,
    floorB,
    wall,
    wallTop,
    secretWall,
    pillar,
    accentTile,
    railTile,
    water,
    lava,
    spikePlate,
    crate,
    chestSide,
    chestTop,
    chestLegSide,
    chestLegTop,
    contactShadow,
    dispose: () => {
      for (const tex of disposables) tex.dispose();
    },
  };
}
