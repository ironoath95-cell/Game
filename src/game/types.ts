export type GamePhase = 'title' | 'playing' | 'paused' | 'victory' | 'defeat';

export type GearSlot = 'weapon' | 'armor' | 'bow';

export type GearRarity = 'common' | 'rare' | 'unique';

export type WeaponKind = 'sword' | 'axe' | 'hammer' | 'katana';

export type EnchantmentId =
  | 'sharpness'
  | 'leeching'
  | 'shocking'
  | 'fire_aspect'
  | 'swiftness'
  | 'protection'
  | 'multishot';

export interface EnchantmentInfo {
  id: EnchantmentId;
  name: string;
  tier: 1 | 2 | 3;
  description: string;
}

export interface GearItem {
  id: string;
  name: string;
  slot: GearSlot;
  rarity: GearRarity;
  weaponKind?: WeaponKind;
  power: number;
  damageBonus: number;
  armorBonus: number;
  speedBonus: number;
  critBonus: number;
  perk: string;
  enchantment?: EnchantmentInfo;
  salvageValue: number;
  accentColor: string;
}

export interface FloorConfig {
  id: number;
  name: string;
  theme: 'temple' | 'mines' | 'foundry' | 'sanctum';
  subtitle: string;
  ambientHex: string;
  fogHex: string;
  fogDensity: number;
  accentHex: string;
  crystalHex: string;
  enemyHpMult: number;
  enemyDmgMult: number;
  rooms: number;
  hasBoss: boolean;
  miniBossName: string;
}

export interface RunTelemetry {
  outcome: 'victory' | 'defeat' | 'abandoned';
  floorReached: number;
  floorName: string;
  bossDefeated: boolean;
  enemiesDefeated: number;
  meleeKills: number;
  rangedKills: number;
  artifactKills: number;
  damageDealt: number;
  damageTaken: number;
  dodgesPerformed: number;
  potionsUsed: number;
  chestsOpened: number;
  cratesBroken: number;
  emeraldsCollected: number;
  secretsFound: number;
  keysFound: number;
  trapsTriggered: number;
  xpEarned: number;
  playerLevel: number;
  elapsedSeconds: number;
  heroPower: number;
  score: number;
}

export interface FloatingNumber {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  crit: boolean;
}

export interface HudSnapshot {
  phase: GamePhase;
  floor: number;
  floorName: string;
  floorTheme: FloorConfig['theme'];
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  sprinting: boolean;
  shieldActive: boolean;
  hasteActive: boolean;
  poisoned: boolean;
  arrows: number;
  keys: number;
  emeralds: number;
  runEmeralds: number;
  score: number;
  level: number;
  xp: number;
  xpToNext: number;
  secretsFound: number;
  secretsTotal: number;
  checkpointActive: boolean;
  enemiesAlive: number;
  enemiesTotal: number;
  portalOpen: boolean;
  portalIsStaircase: boolean;
  nearInteract: string | null;
  bossName: string | null;
  bossHp: number;
  bossMaxHp: number;
  bossPhase: number;
  bossIsMini: boolean;
  dodgeCooldown: number;
  dodgeMaxCooldown: number;
  potionCooldown: number;
  potionMaxCooldown: number;
  artifactCooldowns: [number, number, number];
  artifactMaxCooldowns: [number, number, number];
  comboStep: number;
  roomLabel: string;
  toast: { id: number; text: string; tone: 'emerald' | 'amber' | 'crimson' | 'sapphire' } | null;
  floatingNumbers: FloatingNumber[];
  telemetry: RunTelemetry;
  recentLoot: GearItem | null;
  layoutVariant: number;
}

export interface SavedProgress {
  emeralds: number;
  highestFloorUnlocked: number;
  bestScore: number;
  level: number;
  xp: number;
  equipped: {
    weapon: GearItem;
    armor: GearItem;
    bow: GearItem;
  };
  inventory: GearItem[];
  muted: boolean;
}

export interface RunEvaluationResponse {
  runGrade: {
    score: number;
    normalized: number;
    confidence: number;
    topLevelIndex: number;
    legend: Record<string, string>;
    probabilities: Record<string, number>;
  } | null;
  playstyle: {
    choice: string;
    confidence: number;
    probabilities: Record<string, number>;
  } | null;
  eligibleBonusChest: {
    probability: number;
    confidence: number;
    awarded: boolean;
  } | null;
  survivalMastery: {
    probability: number;
    confidence: number;
    passed: boolean;
  } | null;
}

export interface LootAppraisalResponse {
  upgradeWorth: {
    probability: number;
    confidence: number;
    isUpgrade: boolean;
  } | null;
  recommendedAction: {
    choice: 'equip_now' | 'keep_for_boss' | 'salvage_for_emeralds' | string;
    confidence: number;
    probabilities: Record<string, number>;
  } | null;
  synergyTier: {
    score: number;
    normalized: number;
    confidence: number;
    legend: Record<string, string>;
    probabilities: Record<string, number>;
  } | null;
}
