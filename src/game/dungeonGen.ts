export type TileKind = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
// 0 = void
// 1 = walkable stone floor
// 2 = solid wall
// 3 = ancient temple / accent runner
// 4 = underground lake water (impassable deep water with stepping stone bridges)
// 5 = molten lava pool (hurts on contact!)
// 6 = cracked secret wall (breakable -> reveals hidden room!)
// 7 = locked legendary vault gate (unlocks with Vault Key!)
// 8 = mine rail track tile (walkable)

export type EnemyKind =
  | 'zombie'
  | 'skeleton'
  | 'creeper'
  | 'spider'
  | 'guardian'
  | 'miniboss'
  | 'boss';

export interface DungeonRoom {
  id: number;
  label: string;
  x: number;
  z: number;
  w: number;
  h: number;
  cx: number;
  cz: number;
  secret?: boolean;
  locked?: boolean;
}

export interface PropSpawn {
  x: number;
  z: number;
  kind:
    | 'crate'
    | 'barrel'
    | 'pillar'
    | 'torch'
    | 'chest'
    | 'crystal'
    | 'checkpoint'
    | 'minecart';
  chestRarity?: 'rare' | 'unique' | 'legendary';
}

export interface TrapSpawn {
  x: number;
  z: number;
  kind: 'spikes' | 'pressure_plate';
  targetSecretTx?: number;
  targetSecretTz?: number;
}

export interface WallObstacle {
  tx: number;
  tz: number;
  x: number;
  z: number;
  kind: 'secret_wall' | 'locked_gate';
}

export interface EnemySpawn {
  x: number;
  z: number;
  kind: EnemyKind;
  roomId: number;
}

export interface DungeonLayout {
  width: number;
  height: number;
  tileSize: number;
  layoutVariant: number;
  tiles: Uint8Array;
  rooms: DungeonRoom[];
  spawn: { x: number; z: number };
  checkpoint: { x: number; z: number };
  portal: { x: number; z: number };
  props: PropSpawn[];
  traps: TrapSpawn[];
  obstacles: WallObstacle[];
  enemies: EnemySpawn[];
  secretsTotal: number;
}

export const TILE_SIZE = 2.0;

export function generateDungeon(floorId: number): DungeonLayout {
  const width = 44;
  const height = 56;
  const tiles = new Uint8Array(width * height);
  const layoutVariant = Math.floor(Math.random() * 3) + 1;
  const flipSide = layoutVariant === 2 ? -1 : 1; // Mirrors secret/vault wings across variants!

  const setTile = (tx: number, tz: number, val: TileKind) => {
    if (tx >= 0 && tx < width && tz >= 0 && tz < height) {
      tiles[tz * width + tx] = val;
    }
  };

  const getTile = (tx: number, tz: number): TileKind => {
    if (tx < 0 || tx >= width || tz < 0 || tz >= height) return 0;
    return tiles[tz * width + tx] as TileKind;
  };

  const carveRoom = (x: number, z: number, w: number, h: number, fill: TileKind = 1) => {
    for (let dz = 0; dz < h; dz++) {
      for (let dx = 0; dx < w; dx++) {
        setTile(x + dx, z + dz, fill);
      }
    }
  };

  const carveCorridor = (x1: number, z1: number, x2: number, z2: number, halfWidth = 1, fill: TileKind = 1) => {
    let cx = x1;
    let cz = z1;
    while (cx !== x2) {
      for (let o = -halfWidth; o <= halfWidth; o++) setTile(cx, cz + o, fill);
      cx += cx < x2 ? 1 : -1;
    }
    while (cz !== z2) {
      for (let o = -halfWidth; o <= halfWidth; o++) setTile(cx + o, cz, fill);
      cz += cz < z2 ? 1 : -1;
    }
  };

  const toWorld = (tx: number, tz: number) => ({
    x: (tx - width / 2) * TILE_SIZE,
    z: (tz - height / 2) * TILE_SIZE,
  });

  // Main spine coordinates vary gently by layoutVariant
  const hallW = 14 + (layoutVariant === 3 ? 2 : 0);
  const hallX = 22 - Math.floor(hallW / 2);

  // Room 0: Entry Courtyard
  const entryRoom: DungeonRoom = {
    id: 0,
    label: floorId === 2 ? 'Minehead Shaft' : 'Entry Courtyard',
    x: 17,
    z: 45,
    w: 10,
    h: 7,
    cx: 22,
    cz: 48,
  };

  // Room 1: Central Temple / Mine Hall (with underground lake or lava basin!)
  const mainHall: DungeonRoom = {
    id: 1,
    label:
      floorId === 1
        ? 'Sunken Temple Lake'
        : floorId === 2
          ? 'Crystal Rail Junction'
          : floorId === 3
            ? 'Molten Smelting Chamber'
            : 'Nave of Echoes',
    x: hallX,
    z: 30,
    w: hallW,
    h: 11,
    cx: 22,
    cz: 35,
  };

  // Room 2: Hidden Secret Room (behind cracked secret wall!)
  const secretX = flipSide === 1 ? 4 : 33;
  const secretRoom: DungeonRoom = {
    id: 2,
    label: 'Hidden Relic Grotto',
    x: secretX,
    z: 32,
    w: 7,
    h: 7,
    cx: secretX + 3,
    cz: 35,
    secret: true,
  };

  // Room 3: Mid-floor Checkpoint & Mini-Boss Hall
  const midHall: DungeonRoom = {
    id: 3,
    label:
      floorId === 1
        ? 'Ancient Temple Cloister'
        : floorId === 2
          ? 'Deep Quarry Crossing'
          : floorId === 3
            ? 'Cinder Gauntlet'
            : 'Sentinel Antechamber',
    x: 15,
    z: 18,
    w: 14,
    h: 9,
    cx: 22,
    cz: 22,
  };

  // Room 4: Locked Secret Legendary Treasure Vault (requires Vault Key from Mini-Boss!)
  const vaultX = flipSide === 1 ? 33 : 4;
  const vaultRoom: DungeonRoom = {
    id: 4,
    label: 'Legendary Treasure Vault',
    x: vaultX,
    z: 19,
    w: 7,
    h: 7,
    cx: vaultX + 3,
    cz: 22,
    secret: true,
    locked: true,
  };

  // Room 5: Final Staircase / Boss Sanctum
  const sanctumRoom: DungeonRoom = {
    id: 5,
    label:
      floorId === 1
        ? 'Descending Stairwell'
        : floorId === 2
          ? 'Foundry Lift Shaft'
          : floorId === 3
            ? 'Obsidian Descent'
            : 'Sanctum of the Warden',
    x: 13,
    z: 3,
    w: 18,
    h: 12,
    cx: 22,
    cz: 9,
  };

  const rooms: DungeonRoom[] = [entryRoom, mainHall, secretRoom, midHall, vaultRoom, sanctumRoom];
  for (const r of rooms) carveRoom(r.x, r.z, r.w, r.h, 1);

  // Main corridors
  carveCorridor(22, 45, 22, 40, 1, floorId === 2 ? 8 : 3);
  carveCorridor(22, 30, 22, 26, 1, floorId === 2 ? 8 : 3);
  carveCorridor(22, 18, 22, 14, 1, 3);

  // Secret wall corridor to Hidden Relic Grotto
  const secretDoorTx = flipSide === 1 ? hallX - 2 : hallX + hallW + 1;
  if (flipSide === 1) {
    carveCorridor(secretX + secretRoom.w - 1, 35, hallX, 35, 0, 1);
    setTile(secretDoorTx, 34, 2);
    setTile(secretDoorTx, 36, 2);
  } else {
    carveCorridor(hallX + hallW - 1, 35, secretX, 35, 0, 1);
    setTile(secretDoorTx, 34, 2);
    setTile(secretDoorTx, 36, 2);
  }

  // Locked Vault corridor to Legendary Treasure Room
  const vaultDoorTx = flipSide === 1 ? 30 : 13;
  if (flipSide === 1) {
    carveCorridor(28, 22, vaultX, 22, 0, 3);
  } else {
    carveCorridor(vaultX + vaultRoom.w - 1, 22, 15, 22, 0, 3);
  }

  // Theme-specific floor detailing: Ancient Temple runner, Mine rails, Underground Lake, Lava Pools!
  for (let z = 6; z <= 49; z++) {
    if (floorId === 2) {
      setTile(21, z, 8);
      setTile(22, z, 8);
    } else {
      setTile(21, z, 3);
      setTile(22, z, 3);
    }
  }

  // Underground Lake (Floor 1 & 2) or Lava Basins (Floor 3 & 4) in mainHall
  const hazardTile: TileKind = floorId <= 2 ? 4 : 5;
  for (let dz = 2; dz <= 8; dz++) {
    // Left basin
    setTile(hallX + 1, mainHall.z + dz, hazardTile);
    setTile(hallX + 2, mainHall.z + dz, hazardTile);
    // Right basin
    setTile(hallX + hallW - 2, mainHall.z + dz, hazardTile);
    setTile(hallX + hallW - 3, mainHall.z + dz, hazardTile);
  }
  // Safe stepping bridge across both basins at z = mainHall.z + 5
  for (let x = hallX; x < hallX + hallW; x++) {
    setTile(x, mainHall.z + 5, 3);
  }

  // Extra lava channels flanking the Sanctum Boss Arena on Floors 3 & 4
  if (floorId >= 3) {
    for (let z = 6; z <= 12; z++) {
      setTile(14, z, 5);
      setTile(29, z, 5);
    }
  }

  // Ancient temple dais in Legendary Treasure Vault
  carveRoom(vaultRoom.x + 2, vaultRoom.z + 2, 3, 3, 3);

  // Build walls surrounding all non-void tiles
  for (let z = 1; z < height - 1; z++) {
    for (let x = 1; x < width - 1; x++) {
      if (getTile(x, z) !== 0) continue;
      let adjacent = false;
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          const t = getTile(x + dx, z + dz);
          if (t !== 0 && t !== 2) {
            adjacent = true;
            break;
          }
        }
        if (adjacent) break;
      }
      if (adjacent) setTile(x, z, 2);
    }
  }

  // Place special breakable Secret Wall and Locked Vault Gate tiles!
  setTile(secretDoorTx, 35, 6);
  setTile(vaultDoorTx, 22, 7);

  const obstacles: WallObstacle[] = [
    { tx: secretDoorTx, tz: 35, ...toWorld(secretDoorTx, 35), kind: 'secret_wall' },
    { tx: vaultDoorTx, tz: 22, ...toWorld(vaultDoorTx, 22), kind: 'locked_gate' },
  ];

  // Props
  const props: PropSpawn[] = [];
  const traps: TrapSpawn[] = [];
  const enemies: EnemySpawn[] = [];

  // Entry courtyard
  props.push(
    { ...toWorld(18, 46), kind: 'torch' },
    { ...toWorld(25, 46), kind: 'torch' },
    { ...toWorld(18, 50), kind: 'crate' },
    { ...toWorld(19, 50), kind: 'barrel' },
    { ...toWorld(25, 50), kind: 'crate' },
    { ...toWorld(25, 49), kind: 'crystal' },
  );
  if (floorId === 2) {
    props.push({ ...toWorld(19, 46), kind: 'minecart' });
  }

  // Main Hall props & glowing crystals beside water/lava
  props.push(
    { ...toWorld(hallX + 3, 31), kind: 'pillar' },
    { ...toWorld(hallX + hallW - 4, 31), kind: 'pillar' },
    { ...toWorld(hallX + 3, 39), kind: 'pillar' },
    { ...toWorld(hallX + hallW - 4, 39), kind: 'pillar' },
    { ...toWorld(hallX + 4, 32), kind: 'torch' },
    { ...toWorld(hallX + hallW - 5, 32), kind: 'torch' },
    { ...toWorld(hallX + 3, 35), kind: 'crystal' },
    { ...toWorld(hallX + hallW - 4, 35), kind: 'crystal' },
    { ...toWorld(hallX + 4, 38), kind: 'crate' },
    { ...toWorld(hallX + hallW - 5, 38), kind: 'barrel' },
  );
  if (floorId === 2) {
    props.push({ ...toWorld(24, 34), kind: 'minecart' });
  }

  // Main Hall Traps & Pressure Plate near secret wall
  traps.push(
    { ...toWorld(21, 37), kind: 'spikes' },
    { ...toWorld(22, 33), kind: 'spikes' },
    {
      ...toWorld(flipSide === 1 ? hallX + 3 : hallX + hallW - 4, 36),
      kind: 'pressure_plate',
      targetSecretTx: secretDoorTx,
      targetSecretTz: 35,
    },
  );

  // Main Hall Enemies
  enemies.push(
    { ...toWorld(19, 34), kind: 'zombie', roomId: 1 },
    { ...toWorld(24, 34), kind: 'spider', roomId: 1 },
    { ...toWorld(20, 32), kind: 'skeleton', roomId: 1 },
    { ...toWorld(23, 32), kind: floorId >= 2 ? 'guardian' : 'skeleton', roomId: 1 },
    { ...toWorld(22, 36), kind: floorId >= 2 ? 'creeper' : 'zombie', roomId: 1 },
  );
  if (floorId >= 2) {
    enemies.push({ ...toWorld(19, 37), kind: 'spider', roomId: 1 });
  }
  if (floorId >= 3) {
    enemies.push({ ...toWorld(24, 37), kind: 'creeper', roomId: 1 });
  }

  // Hidden Secret Room contents (big crystal stash + rare/unique chest!)
  props.push(
    { ...toWorld(secretRoom.cx, secretRoom.cz - 2), kind: 'chest', chestRarity: floorId >= 2 ? 'unique' : 'rare' },
    { ...toWorld(secretRoom.cx - 2, secretRoom.cz - 2), kind: 'crystal' },
    { ...toWorld(secretRoom.cx + 2, secretRoom.cz - 2), kind: 'crystal' },
    { ...toWorld(secretRoom.cx - 2, secretRoom.cz + 2), kind: 'crate' },
    { ...toWorld(secretRoom.cx + 2, secretRoom.cz + 2), kind: 'barrel' },
  );
  enemies.push({ ...toWorld(secretRoom.cx, secretRoom.cz + 1), kind: 'spider', roomId: 2 });

  // Checkpoint Shrine in Mid Hall (right at entrance so players discover it!)
  const checkpointPos = toWorld(18, 25);
  props.push(
    { ...checkpointPos, kind: 'checkpoint' },
    { ...toWorld(16, 19), kind: 'torch' },
    { ...toWorld(27, 19), kind: 'torch' },
    { ...toWorld(16, 25), kind: 'crate' },
    { ...toWorld(27, 25), kind: 'barrel' },
    { ...toWorld(26, 20), kind: 'crystal' },
  );

  // Mid Hall spike traps
  traps.push(
    { ...toWorld(21, 23), kind: 'spikes' },
    { ...toWorld(23, 21), kind: 'spikes' },
  );

  // Mid Hall Mini-Boss protecting Rare Loot & the Vault Key!
  enemies.push(
    { ...toWorld(22, 22), kind: 'miniboss', roomId: 3 },
    { ...toWorld(18, 21), kind: 'skeleton', roomId: 3 },
    { ...toWorld(26, 21), kind: 'spider', roomId: 3 },
    { ...toWorld(20, 20), kind: 'guardian', roomId: 3 },
  );

  // Locked Legendary Treasure Vault
  props.push(
    { ...toWorld(vaultRoom.cx, vaultRoom.cz), kind: 'chest', chestRarity: 'legendary' },
    { ...toWorld(vaultRoom.cx - 2, vaultRoom.cz - 2), kind: 'crystal' },
    { ...toWorld(vaultRoom.cx + 2, vaultRoom.cz - 2), kind: 'crystal' },
    { ...toWorld(vaultRoom.cx - 2, vaultRoom.cz + 2), kind: 'torch' },
    { ...toWorld(vaultRoom.cx + 2, vaultRoom.cz + 2), kind: 'torch' },
    { ...toWorld(vaultRoom.cx, vaultRoom.cz + 2), kind: 'crate' },
  );

  // Sanctum / Boss Arena
  props.push(
    { ...toWorld(16, 5), kind: 'pillar' },
    { ...toWorld(27, 5), kind: 'pillar' },
    { ...toWorld(16, 12), kind: 'pillar' },
    { ...toWorld(27, 12), kind: 'pillar' },
    { ...toWorld(15, 4), kind: 'torch' },
    { ...toWorld(28, 4), kind: 'torch' },
    { ...toWorld(15, 13), kind: 'torch' },
    { ...toWorld(28, 13), kind: 'torch' },
    { ...toWorld(16, 9), kind: 'crystal' },
    { ...toWorld(27, 9), kind: 'crystal' },
    { ...toWorld(28, 10), kind: 'chest', chestRarity: 'unique' },
    { ...toWorld(15, 10), kind: 'crate' },
  );

  if (floorId === 4) {
    // Final Multi-Phase Obsidian Warden Boss!
    enemies.push(
      { ...toWorld(22, 9), kind: 'boss', roomId: 5 },
      { ...toWorld(18, 11), kind: 'skeleton', roomId: 5 },
      { ...toWorld(26, 11), kind: 'spider', roomId: 5 },
      { ...toWorld(19, 6), kind: 'guardian', roomId: 5 },
    );
  } else {
    enemies.push(
      { ...toWorld(22, 8), kind: 'guardian', roomId: 5 },
      { ...toWorld(18, 9), kind: 'zombie', roomId: 5 },
      { ...toWorld(26, 9), kind: 'creeper', roomId: 5 },
      { ...toWorld(19, 6), kind: 'skeleton', roomId: 5 },
      { ...toWorld(25, 6), kind: 'spider', roomId: 5 },
    );
  }

  return {
    width,
    height,
    tileSize: TILE_SIZE,
    layoutVariant,
    tiles,
    rooms,
    spawn: toWorld(22, 48),
    checkpoint: checkpointPos,
    portal: toWorld(22, 4.5),
    props,
    traps,
    obstacles,
    enemies,
    secretsTotal: 2, // Hidden Relic Grotto + Legendary Treasure Vault
  };
}

export function getTileAt(layout: DungeonLayout, wx: number, wz: number): TileKind {
  const halfW = layout.width / 2;
  const halfH = layout.height / 2;
  const tx = Math.floor(wx / layout.tileSize + halfW + 0.5);
  const tz = Math.floor(wz / layout.tileSize + halfH + 0.5);
  if (tx < 0 || tx >= layout.width || tz < 0 || tz >= layout.height) return 0;
  return layout.tiles[tz * layout.width + tx] as TileKind;
}

export function isWalkable(layout: DungeonLayout, wx: number, wz: number, radius = 0.42): boolean {
  const halfW = layout.width / 2;
  const halfH = layout.height / 2;
  const checks = [
    [wx - radius, wz - radius],
    [wx + radius, wz - radius],
    [wx - radius, wz + radius],
    [wx + radius, wz + radius],
  ];
  for (const [cx, cz] of checks) {
    const tx = Math.floor(cx / layout.tileSize + halfW + 0.5);
    const tz = Math.floor(cz / layout.tileSize + halfH + 0.5);
    if (tx < 0 || tx >= layout.width || tz < 0 || tz >= layout.height) return false;
    const t = layout.tiles[tz * layout.width + tx];
    // Walkable: stone(1), temple runner(3), lava(5, hurts!), mine rail(8).
    // Blocked: void(0), wall(2), deep lake water(4), intact secret wall(6), locked gate(7).
    if (t !== 1 && t !== 3 && t !== 5 && t !== 8) return false;
  }
  return true;
}

export function getRoomLabelAt(layout: DungeonLayout, wx: number, wz: number): string {
  const tx = wx / layout.tileSize + layout.width / 2;
  const tz = wz / layout.tileSize + layout.height / 2;
  for (const r of layout.rooms) {
    if (tx >= r.x && tx <= r.x + r.w && tz >= r.z && tz <= r.z + r.h) {
      return r.label;
    }
  }
  return 'Dungeon Passage';
}
