import type {
  EnchantmentId,
  EnchantmentInfo,
  FloorConfig,
  GearItem,
  GearRarity,
  GearSlot,
  SavedProgress,
  WeaponKind,
} from './types';

export const STORAGE_KEY = 'blockforge_dungeons_save_v1';

export const FLOORS: FloorConfig[] = [
  {
    id: 1,
    name: 'Mossy Crypt',
    theme: 'temple',
    subtitle: 'Ancient temple & underground lake',
    ambientHex: '#181e24',
    fogHex: '#11181d',
    fogDensity: 0.017,
    accentHex: '#10b981',
    crystalHex: '#2dd4bf',
    enemyHpMult: 1.0,
    enemyDmgMult: 1.0,
    rooms: 6,
    hasBoss: false,
    miniBossName: 'Crypt Warden',
  },
  {
    id: 2,
    name: 'Abandoned Mines',
    theme: 'mines',
    subtitle: 'Timber shafts, rails & crystals',
    ambientHex: '#1e1b18',
    fogHex: '#121116',
    fogDensity: 0.02,
    accentHex: '#38bdf8',
    crystalHex: '#60a5fa',
    enemyHpMult: 1.38,
    enemyDmgMult: 1.24,
    rooms: 6,
    hasBoss: false,
    miniBossName: 'Mine Foreman Golem',
  },
  {
    id: 3,
    name: 'Amber Foundry',
    theme: 'foundry',
    subtitle: 'Lava chambers & forged traps',
    ambientHex: '#221814',
    fogHex: '#19100c',
    fogDensity: 0.021,
    accentHex: '#f59e0b',
    crystalHex: '#fb923c',
    enemyHpMult: 1.72,
    enemyDmgMult: 1.48,
    rooms: 6,
    hasBoss: false,
    miniBossName: 'Cinder Forgemaster',
  },
  {
    id: 4,
    name: 'Obsidian Sanctum',
    theme: 'sanctum',
    subtitle: 'Deep temple of the Obsidian Warden',
    ambientHex: '#1a1420',
    fogHex: '#0e0a13',
    fogDensity: 0.024,
    accentHex: '#ef4444',
    crystalHex: '#c084fc',
    enemyHpMult: 2.05,
    enemyDmgMult: 1.72,
    rooms: 6,
    hasBoss: true,
    miniBossName: 'Sanctum Sentinel',
  },
];

export const ARTIFACTS = [
  {
    key: '1',
    id: 'lightning_rod',
    name: 'Lightning Rod',
    short: 'Bolt Strike',
    cooldown: 6.5,
    accent: '#3b82f6',
  },
  {
    key: '2',
    id: 'iron_hide',
    name: 'Iron Hide',
    short: 'Shield Buff',
    cooldown: 11,
    accent: '#f59e0b',
  },
  {
    key: '3',
    id: 'gale_mushroom',
    name: 'Gale Cap',
    short: 'Attack Haste',
    cooldown: 10,
    accent: '#10b981',
  },
] as const;

export const RARITY_COLORS: Record<GearRarity, string> = {
  common: '#94a3b8',
  rare: '#3b82f6',
  unique: '#eab308',
};

export const RARITY_LABELS: Record<GearRarity, string> = {
  common: 'Common',
  rare: 'Rare',
  unique: 'Unique',
};

export const STARTER_WEAPON: GearItem = {
  id: 'starter-sword',
  name: 'Iron Broadsword',
  slot: 'weapon',
  rarity: 'common',
  weaponKind: 'sword',
  power: 12,
  damageBonus: 12,
  armorBonus: 0,
  speedBonus: 0,
  critBonus: 8,
  perk: 'Balanced 3-hit sweep',
  salvageValue: 10,
  accentColor: '#cbd5e1',
};

export const STARTER_ARMOR: GearItem = {
  id: 'starter-armor',
  name: 'Warden Tunic',
  slot: 'armor',
  rarity: 'common',
  power: 11,
  damageBonus: 0,
  armorBonus: 15,
  speedBonus: 2,
  critBonus: 0,
  perk: 'Light padded plates',
  salvageValue: 10,
  accentColor: '#64748b',
};

export const STARTER_BOW: GearItem = {
  id: 'starter-bow',
  name: 'Oak Hunting Bow',
  slot: 'bow',
  rarity: 'common',
  power: 10,
  damageBonus: 10,
  armorBonus: 0,
  speedBonus: 0,
  critBonus: 10,
  perk: 'Quick draw arrows',
  salvageValue: 10,
  accentColor: '#d97706',
};

const ENCHANTMENT_POOL: Record<
  GearSlot,
  Array<{ id: EnchantmentId; name: string; desc: (tier: number) => string }>
> = {
  weapon: [
    { id: 'sharpness', name: 'Sharpness', desc: (t) => `+${10 + t * 8}% melee damage` },
    { id: 'leeching', name: 'Leeching', desc: (t) => `Heal +${4 + t * 4} HP per kill` },
    { id: 'shocking', name: 'Shocking', desc: (t) => `${14 + t * 8}% chain spark hit` },
    { id: 'fire_aspect', name: 'Fire Aspect', desc: (t) => `Ignites foes for ${6 + t * 5} bonus dmg` },
  ],
  armor: [
    { id: 'protection', name: 'Protection', desc: (t) => `-${6 + t * 5}% damage taken` },
    { id: 'swiftness', name: 'Swiftness', desc: (t) => `+${4 + t * 4}% move & stamina regen` },
    { id: 'leeching', name: 'Vitality', desc: (t) => `Heal +${3 + t * 3} HP per kill` },
  ],
  bow: [
    { id: 'multishot', name: 'Multishot', desc: (t) => `Fires ${t >= 2 ? 3 : 2} extra arrows` },
    { id: 'fire_aspect', name: 'Flame', desc: (t) => `Arrows deal +${5 + t * 5} fire dmg` },
    { id: 'shocking', name: 'Shocking', desc: (t) => `${16 + t * 8}% bolt spark burst` },
  ],
};

function rollEnchantment(slot: GearSlot, rarity: GearRarity, floor: number): EnchantmentInfo | undefined {
  if (rarity === 'common' && Math.random() > 0.3) return undefined;
  const list = ENCHANTMENT_POOL[slot];
  const chosen = list[Math.floor(Math.random() * list.length)];
  const tierRaw = rarity === 'unique' ? (floor >= 3 ? 3 : 2) : rarity === 'rare' ? (Math.random() < 0.45 ? 2 : 1) : 1;
  const tier = Math.max(1, Math.min(3, tierRaw)) as 1 | 2 | 3;
  return {
    id: chosen.id,
    name: `${chosen.name} ${tier === 3 ? 'III' : tier === 2 ? 'II' : 'I'}`,
    tier,
    description: chosen.desc(tier),
  };
}

const WEAPON_TEMPLATES: Array<{
  name: string;
  kind: WeaponKind;
  perk: string;
  accent: string;
  dmgMult: number;
  critBase: number;
}> = [
  { name: 'Knight Blade', kind: 'sword', perk: 'Wide sweeping arc', accent: '#cbd5e1', dmgMult: 1.0, critBase: 10 },
  { name: 'Emerald Cleaver', kind: 'axe', perk: 'Heavy armor break', accent: '#10b981', dmgMult: 1.24, critBase: 12 },
  { name: 'Obsidian Maul', kind: 'hammer', perk: 'Shockwave knockback', accent: '#f59e0b', dmgMult: 1.38, critBase: 8 },
  { name: 'Gale Edge', kind: 'katana', perk: 'Swift double crit', accent: '#38bdf8', dmgMult: 0.96, critBase: 22 },
  { name: 'Sunfire Greatsword', kind: 'sword', perk: 'Scorching cleave', accent: '#eab308', dmgMult: 1.3, critBase: 16 },
  { name: 'Stormbreaker Axe', kind: 'axe', perk: 'High cleave force', accent: '#60a5fa', dmgMult: 1.32, critBase: 15 },
  { name: 'Crystal Pick-Axe', kind: 'axe', perk: 'Deep cavern strike', accent: '#22d3ee', dmgMult: 1.26, critBase: 18 },
];

const ARMOR_TEMPLATES: Array<{
  name: string;
  perk: string;
  accent: string;
  armorMult: number;
  spd: number;
}> = [
  { name: 'Mossguard Mail', perk: 'Steady crypt defense', accent: '#10b981', armorMult: 1.1, spd: 2 },
  { name: 'Bronze Plate', perk: 'Sturdy melee guard', accent: '#d97706', armorMult: 1.3, spd: 0 },
  { name: 'Miner Harness', perk: 'Extra stamina recovery', accent: '#38bdf8', armorMult: 1.08, spd: 8 },
  { name: 'Swiftcloak Brigandine', perk: 'Agile footwork boost', accent: '#3b82f6', armorMult: 0.95, spd: 12 },
  { name: 'Warden Aegis', perk: 'Boss slam resistance', accent: '#eab308', armorMult: 1.45, spd: 4 },
];

const BOW_TEMPLATES: Array<{
  name: string;
  perk: string;
  accent: string;
  dmgMult: number;
  critBase: number;
}> = [
  { name: 'Ash Recurve Bow', perk: 'Fast arrow velocity', accent: '#d97706', dmgMult: 1.0, critBase: 14 },
  { name: 'Ember Longbow', perk: 'Piercing bolt punch', accent: '#ef4444', dmgMult: 1.25, critBase: 18 },
  { name: 'Runed Crossbow', perk: 'High precision crit', accent: '#3b82f6', dmgMult: 1.18, critBase: 26 },
  { name: 'Gilded Hunter Bow', perk: 'Rapid draw cadence', accent: '#eab308', dmgMult: 1.28, critBase: 24 },
];

const RARE_PREFIXES = ['Tempered', 'Runed', 'Stalwart', 'Gilded', 'Vanguard'];
const UNIQUE_PREFIXES = ['Relic', 'Mythic', 'Sovereign', 'Warden-Forged', 'Ancient'];

let gearUid = 1;

export function generateLootItem(floor: number, guaranteedRarity?: GearRarity): GearItem {
  const roll = Math.random();
  const rarity: GearRarity =
    guaranteedRarity ??
    (roll < 0.14 + floor * 0.05 ? 'unique' : roll < 0.48 + floor * 0.08 ? 'rare' : 'common');

  const slots: GearSlot[] = ['weapon', 'armor', 'bow'];
  const slot = slots[Math.floor(Math.random() * slots.length)];

  const rarityMult = rarity === 'unique' ? 1.58 : rarity === 'rare' ? 1.28 : 1.0;
  const floorBase = 12 + (floor - 1) * 11 + Math.floor(Math.random() * 5);
  const power = Math.round(floorBase * rarityMult);
  const prefixPool = rarity === 'unique' ? UNIQUE_PREFIXES : rarity === 'rare' ? RARE_PREFIXES : [];
  const prefix = prefixPool.length > 0 ? `${prefixPool[Math.floor(Math.random() * prefixPool.length)]} ` : '';
  const salvageValue = Math.round((rarity === 'unique' ? 70 : rarity === 'rare' ? 32 : 12) * (1 + (floor - 1) * 0.45));
  const id = `gear-${Date.now()}-${gearUid++}-${Math.floor(Math.random() * 999)}`;
  const enchantment = rollEnchantment(slot, rarity, floor);

  if (slot === 'weapon') {
    const tpl = WEAPON_TEMPLATES[Math.floor(Math.random() * WEAPON_TEMPLATES.length)];
    return {
      id,
      name: `${prefix}${tpl.name}`,
      slot: 'weapon',
      rarity,
      weaponKind: tpl.kind,
      power,
      damageBonus: Math.round(power * tpl.dmgMult),
      armorBonus: rarity === 'unique' ? Math.round(floor * 4) : 0,
      speedBonus: tpl.kind === 'katana' ? 6 : tpl.kind === 'hammer' ? -3 : 0,
      critBonus: tpl.critBase + (rarity === 'unique' ? 10 : rarity === 'rare' ? 4 : 0),
      perk: tpl.perk,
      enchantment,
      salvageValue,
      accentColor: rarity === 'unique' ? '#eab308' : tpl.accent,
    };
  }

  if (slot === 'armor') {
    const tpl = ARMOR_TEMPLATES[Math.floor(Math.random() * ARMOR_TEMPLATES.length)];
    return {
      id,
      name: `${prefix}${tpl.name}`,
      slot: 'armor',
      rarity,
      power,
      damageBonus: rarity === 'unique' ? Math.round(floor * 5) : 0,
      armorBonus: Math.round(power * 1.65 * tpl.armorMult),
      speedBonus: tpl.spd + (rarity === 'unique' ? 4 : 0),
      critBonus: rarity === 'unique' ? 6 : 0,
      perk: tpl.perk,
      enchantment,
      salvageValue,
      accentColor: rarity === 'unique' ? '#eab308' : tpl.accent,
    };
  }

  const tpl = BOW_TEMPLATES[Math.floor(Math.random() * BOW_TEMPLATES.length)];
  return {
    id,
    name: `${prefix}${tpl.name}`,
    slot: 'bow',
    rarity,
    power,
    damageBonus: Math.round(power * 1.06 * tpl.dmgMult),
    armorBonus: 0,
    speedBonus: rarity === 'unique' ? 4 : 0,
    critBonus: tpl.critBase + (rarity === 'unique' ? 10 : rarity === 'rare' ? 5 : 0),
    perk: tpl.perk,
    enchantment,
    salvageValue,
    accentColor: rarity === 'unique' ? '#eab308' : tpl.accent,
  };
}

export function getXpToNext(level: number): number {
  return Math.round(100 + (level - 1) * 55 + Math.pow(level - 1, 1.35) * 20);
}

export function getHeroStats(equipped: SavedProgress['equipped'], level = 1) {
  const safeLevel = Math.max(1, level);
  const levelHpBonus = (safeLevel - 1) * 14;
  const levelDmgBonus = (safeLevel - 1) * 3;
  const sharpMult =
    equipped.weapon.enchantment?.id === 'sharpness'
      ? 1 + (10 + equipped.weapon.enchantment.tier * 8) / 100
      : 1;
  const swiftBonus =
    equipped.armor.enchantment?.id === 'swiftness'
      ? 4 + equipped.armor.enchantment.tier * 4
      : 0;
  const protectionMult =
    equipped.armor.enchantment?.id === 'protection'
      ? 1 - (6 + equipped.armor.enchantment.tier * 5) / 100
      : 1;

  const totalPower = Math.round((equipped.weapon.power + equipped.armor.power + equipped.bow.power) / 3) + (safeLevel - 1) * 2;
  const maxHp = 115 + equipped.armor.armorBonus * 2 + levelHpBonus;
  const meleeDamage = Math.round((14 + equipped.weapon.damageBonus + Math.round(equipped.armor.damageBonus * 0.5) + levelDmgBonus) * sharpMult);
  const bowDamage = 12 + equipped.bow.damageBonus + levelDmgBonus;
  const critChance = Math.min(0.65, (equipped.weapon.critBonus + equipped.armor.critBonus) / 100);
  const bowCritChance = Math.min(0.7, (equipped.bow.critBonus + equipped.armor.critBonus) / 100);
  const moveSpeed = 6.35 * (1 + Math.max(-0.1, equipped.armor.speedBonus + equipped.weapon.speedBonus + swiftBonus) / 100);
  const staminaRegen = 28 * (1 + swiftBonus / 100);

  return {
    totalPower,
    maxHp,
    meleeDamage,
    bowDamage,
    critChance,
    bowCritChance,
    moveSpeed,
    staminaRegen,
    protectionMult,
  };
}

export function getDefaultSave(): SavedProgress {
  return {
    emeralds: 25,
    highestFloorUnlocked: 4,
    bestScore: 0,
    level: 1,
    xp: 0,
    equipped: {
      weapon: STARTER_WEAPON,
      armor: STARTER_ARMOR,
      bow: STARTER_BOW,
    },
    inventory: [
      {
        id: 'starter-axe-alt',
        name: 'Tempered Emerald Cleaver',
        slot: 'weapon',
        rarity: 'rare',
        weaponKind: 'axe',
        power: 16,
        damageBonus: 20,
        armorBonus: 0,
        speedBonus: 0,
        critBonus: 14,
        perk: 'Heavy armor break',
        enchantment: {
          id: 'leeching',
          name: 'Leeching I',
          tier: 1,
          description: 'Heal +8 HP per kill',
        },
        salvageValue: 30,
        accentColor: '#10b981',
      },
    ],
    muted: false,
  };
}

export function loadProgress(): SavedProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultSave();
    const parsed = JSON.parse(raw) as Partial<SavedProgress>;
    const def = getDefaultSave();
    return {
      emeralds: typeof parsed.emeralds === 'number' ? parsed.emeralds : def.emeralds,
      highestFloorUnlocked: Math.max(1, Math.min(4, parsed.highestFloorUnlocked ?? 4)),
      bestScore: typeof parsed.bestScore === 'number' ? parsed.bestScore : 0,
      level: typeof parsed.level === 'number' && parsed.level >= 1 ? parsed.level : 1,
      xp: typeof parsed.xp === 'number' && parsed.xp >= 0 ? parsed.xp : 0,
      equipped: {
        weapon: parsed.equipped?.weapon?.id ? parsed.equipped.weapon : def.equipped.weapon,
        armor: parsed.equipped?.armor?.id ? parsed.equipped.armor : def.equipped.armor,
        bow: parsed.equipped?.bow?.id ? parsed.equipped.bow : def.equipped.bow,
      },
      inventory: Array.isArray(parsed.inventory) ? parsed.inventory.slice(0, 36) : def.inventory,
      muted: Boolean(parsed.muted),
    };
  } catch {
    return getDefaultSave();
  }
}

export function saveProgress(save: SavedProgress) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch {
    // Ignore storage quota errors
  }
}
