import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Backpack,
  Crosshair,
  Flame,
  FlaskConical,
  Gem,
  KeyRound,
  Shield,
  Volume2,
  VolumeX,
  Wind,
  Zap,
} from 'lucide-react';
import { GearDrawer } from './components/GearDrawer';
import { RunSummaryModal } from './components/RunSummaryModal';
import { TouchControls } from './components/TouchControls';
import { useInputMode } from './hooks/useInputMode';
import {
  ARTIFACTS,
  FLOORS,
  generateLootItem,
  getHeroStats,
  loadProgress,
  RARITY_COLORS,
  saveProgress,
} from './game/data';
import { DungeonEngine } from './game/engine';
import { sound } from './game/sound';
import type { GearItem, HudSnapshot, RunTelemetry, SavedProgress } from './game/types';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<DungeonEngine | null>(null);

  const [save, setSave] = useState<SavedProgress>(() => {
    const loaded = loadProgress();
    sound.setMuted(loaded.muted);
    return loaded;
  });
  const saveRef = useRef(save);
  saveRef.current = save;

  const [selectedFloor, setSelectedFloor] = useState(1);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [gearOpen, setGearOpen] = useState(false);
  const [summaryData, setSummaryData] = useState<{ outcome: 'victory' | 'defeat'; telemetry: RunTelemetry } | null>(null);
  const [bonusClaimed, setBonusClaimed] = useState(false);

  const inputMode = useInputMode('keyboard');
  const isTouchMode = inputMode === 'touch';

  const gearOpenRef = useRef(gearOpen);
  gearOpenRef.current = gearOpen;
  const phaseRef = useRef<HudSnapshot['phase']>('title');
  phaseRef.current = hud?.phase ?? 'title';
  const summaryRef = useRef(summaryData);
  summaryRef.current = summaryData;

  const persistSave = useCallback((updater: (prev: SavedProgress) => SavedProgress) => {
    setSave((prev) => {
      const next = updater(prev);
      saveProgress(next);
      return next;
    });
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new DungeonEngine(container, saveRef.current, {
      onHud: (snapshot) => setHud(snapshot),
      onLootDrop: (item) => {
        persistSave((prev) => ({
          ...prev,
          inventory: [item, ...prev.inventory].slice(0, 36),
        }));
      },
      onEmeraldsDelta: (delta) => {
        persistSave((prev) => ({
          ...prev,
          emeralds: prev.emeralds + delta,
        }));
      },
      onXpGain: (_amount, newLevel, newXp) => {
        persistSave((prev) => ({
          ...prev,
          level: newLevel,
          xp: newXp,
        }));
      },
      onRunEnded: (outcome, telemetry) => {
        setBonusClaimed(false);
        setSummaryData({ outcome, telemetry });
        persistSave((prev) => ({
          ...prev,
          bestScore: Math.max(prev.bestScore, telemetry.score),
          highestFloorUnlocked: Math.max(prev.highestFloorUnlocked, telemetry.floorReached),
        }));
      },
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [persistSave]);

  useEffect(() => {
    engineRef.current?.setTouchMode(isTouchMode);
  }, [isTouchMode]);

  const setInventoryOpen = useCallback((next: boolean) => {
    setGearOpen(next);
    const currentPhase = phaseRef.current;
    if (currentPhase === 'playing' && next) {
      engineRef.current?.setPhase('paused');
    } else if (currentPhase === 'paused' && !next) {
      engineRef.current?.setPhase('playing');
    }
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || summaryRef.current) return;
      if (e.code === 'KeyI' || e.code === 'KeyB' || e.code === 'Tab') {
        e.preventDefault();
        sound.unlock();
        sound.click();
        setInventoryOpen(!gearOpenRef.current);
      } else if (e.code === 'Escape' && gearOpenRef.current) {
        sound.click();
        setInventoryOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setInventoryOpen]);

  const handleStartRun = (floorId: number) => {
    setGearOpen(false);
    setSummaryData(null);
    setBonusClaimed(false);
    setSelectedFloor(floorId);
    engineRef.current?.startRun(floorId);
  };

  const handleRespawnCheckpoint = () => {
    setSummaryData(null);
    engineRef.current?.respawnAtCheckpoint();
  };

  const handleReturnTitle = () => {
    setGearOpen(false);
    setSummaryData(null);
    engineRef.current?.setPhase('title');
  };

  const handleToggleGear = () => {
    sound.unlock();
    sound.click();
    setInventoryOpen(!gearOpenRef.current);
  };

  const handleToggleMute = () => {
    sound.unlock();
    const nextMuted = !save.muted;
    sound.setMuted(nextMuted);
    persistSave((prev) => ({ ...prev, muted: nextMuted }));
  };

  const handleEquip = (item: GearItem) => {
    sound.unlock();
    sound.click();
    persistSave((prev) => {
      const current = prev.equipped[item.slot];
      const remaining = prev.inventory.filter((i) => i.id !== item.id);
      const nextEquipped = { ...prev.equipped, [item.slot]: item };
      engineRef.current?.syncEquipment(nextEquipped);
      return {
        ...prev,
        equipped: nextEquipped,
        inventory: [current, ...remaining].slice(0, 36),
      };
    });
  };

  const handleSalvage = (item: GearItem) => {
    sound.unlock();
    sound.emerald();
    persistSave((prev) => {
      const nextEmeralds = prev.emeralds + item.salvageValue;
      engineRef.current?.syncEmeralds(nextEmeralds);
      return {
        ...prev,
        emeralds: nextEmeralds,
        inventory: prev.inventory.filter((i) => i.id !== item.id),
      };
    });
  };

  const handleClaimBonusChest = () => {
    const relic = generateLootItem(summaryData?.telemetry.floorReached ?? 1, 'unique');
    sound.chest();
    setBonusClaimed(true);
    persistSave((prev) => {
      const nextEmeralds = prev.emeralds + 40;
      engineRef.current?.syncEmeralds(nextEmeralds);
      return {
        ...prev,
        emeralds: nextEmeralds,
        inventory: [relic, ...prev.inventory].slice(0, 36),
      };
    });
    return relic;
  };

  const phase = hud?.phase ?? 'title';
  const stats = getHeroStats(save.equipped, save.level);
  const hpPct = hud ? Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100)) : 100;
  const stPct = hud ? Math.max(0, Math.min(100, (hud.stamina / Math.max(1, hud.maxStamina)) * 100)) : 100;
  const xpPct = hud ? Math.max(0, Math.min(100, (hud.xp / Math.max(1, hud.xpToNext)) * 100)) : 0;
  const activeArtifactIcons = [Zap, Shield, Wind];
  const romanPhase = (p: number) => (p === 3 ? 'III' : p === 2 ? 'II' : 'I');

  const handleTouchMove = useCallback((x: number, z: number) => {
    engineRef.current?.setTouchMove(x, z);
  }, []);
  const handleTouchSprint = useCallback((active: boolean) => {
    engineRef.current?.setTouchSprint(active);
  }, []);
  const handleTouchMelee = useCallback((active: boolean) => {
    engineRef.current?.setTouchMelee(active);
  }, []);
  const handleTouchBow = useCallback((active: boolean) => {
    engineRef.current?.setTouchBow(active);
  }, []);
  const handleTouchDodge = useCallback(() => {
    engineRef.current?.triggerDodge();
  }, []);
  const handleTouchPotion = useCallback(() => {
    engineRef.current?.usePotion();
  }, []);
  const handleTouchArtifact = useCallback((idx: 0 | 1 | 2) => {
    engineRef.current?.triggerArtifact(idx);
  }, []);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#111318]" style={{ touchAction: 'none' }}>
      <div ref={mountRef} className="fixed inset-0 z-0" style={{ touchAction: 'none' }} />

      {/* Title Screen Overlay */}
      {phase === 'title' && !gearOpen && (
        <div
          className="fixed inset-0 z-20 flex flex-col justify-between p-8 md:p-12 pointer-events-none"
          style={{
            background:
              'linear-gradient(95deg, rgba(11,14,19,0.9) 0%, rgba(11,14,19,0.52) 45%, rgba(11,14,19,0.08) 100%)',
          }}
        >
          <div className="flex items-center justify-between gap-4 pointer-events-auto">
            <span className="font-display text-sm font-semibold tracking-wider text-amber-400 whitespace-nowrap">
              Blockforge
            </span>
            <div className="flex items-center gap-4 text-xs text-slate-300">
              <span className="font-mono-num text-amber-300">Lv {save.level}</span>
              <span className="inline-flex items-center gap-1.5 font-mono-num text-emerald-400">
                <Gem className="w-3.5 h-3.5" />
                {save.emeralds}
              </span>
              {save.bestScore > 0 && (
                <span className="font-mono-num">Best {save.bestScore.toLocaleString()}</span>
              )}
              <button
                onClick={handleToggleMute}
                className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                aria-label={save.muted ? 'Unmute audio' : 'Mute audio'}
              >
                {save.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="max-w-xl flex flex-col gap-5 pointer-events-auto">
            <div>
              <h1
                className="font-display text-5xl md:text-6xl font-bold tracking-tight text-slate-50 leading-[1.02]"
                style={{ textWrap: 'balance' }}
              >
                Blockforge Dungeons
              </h1>
              <p className="mt-3 text-sm md:text-base text-slate-300 leading-relaxed max-w-md">
                Explore ancient temples, abandoned mines, underground lakes, and lava chambers. Break secret walls, claim vault keys, enchant your gear, and defeat the multi-phase Obsidian Warden.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-xs text-slate-400">Select starting floor</span>
              <div className="inline-flex flex-wrap gap-1.5 p-1 rounded-lg border border-white/10 bg-[#141820]/90 w-fit">
                {FLOORS.map((f) => {
                  const active = selectedFloor === f.id;
                  return (
                    <button
                      key={f.id}
                      onClick={() => {
                        sound.unlock();
                        sound.click();
                        setSelectedFloor(f.id);
                      }}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-amber-500 text-[#111318] font-semibold'
                          : 'text-slate-300 hover:text-white hover:bg-white/5'
                      }`}
                    >
                      {f.id}. {f.name}
                    </button>
                  );
                })}
              </div>
              <span className="text-xs text-slate-400">
                {FLOORS[selectedFloor - 1].subtitle} · Hero power{' '}
                <strong className="font-mono-num text-slate-200">{stats.totalPower}</strong>
              </span>
            </div>

            <div className="flex items-center gap-3 pt-1">
              <button
                onClick={() => handleStartRun(selectedFloor)}
                className="px-7 py-3 rounded-lg font-display text-base font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                Play
              </button>
              <button
                onClick={handleToggleGear}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-lg text-sm font-semibold border border-white/15 bg-[#181c24]/90 hover:bg-[#232936] text-slate-100 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Backpack className="w-4 h-4" />
                Inventory ({save.inventory.length})
              </button>
            </div>
          </div>

          <div className="text-xs text-slate-400">
            {isTouchMode
              ? 'Touch controls active · Tap Play to begin'
              : 'WASD Move · Shift Sprint · LMB Melee · RMB / Q Bow · Space Roll · E Potion · 1–3 Artifacts · I / B Inventory'}
          </div>
        </div>
      )}

      {/* Active Gameplay HUD */}
      {(phase === 'playing' || phase === 'paused') && hud && (
        <div className="fixed inset-0 z-10 pointer-events-none">
          {hud.floatingNumbers.map((fn) => (
            <div
              key={fn.id}
              className="damage-pop absolute font-display font-bold pointer-events-none whitespace-nowrap"
              style={{
                left: fn.x,
                top: fn.y,
                color: fn.color,
                fontSize: fn.crit ? '1.35rem' : '1.0rem',
                textShadow: '0 2px 6px rgba(0,0,0,0.9)',
              }}
            >
              {fn.text}
            </div>
          ))}

          {/* Top Bar */}
          <div className="absolute top-0 left-0 right-0 flex items-start justify-between gap-4 p-4 md:p-5">
            {/* Top-left: Location, secrets, objective, XP */}
            <div
              className="px-3.5 py-2 rounded-lg border border-white/10 min-w-[215px]"
              style={{ backgroundColor: 'rgba(17, 20, 27, 0.88)' }}
            >
              <div className="flex items-center justify-between gap-3">
                <span className="font-display text-sm font-semibold text-slate-100 whitespace-nowrap">
                  Floor {hud.floor} · {hud.floorName}
                </span>
              </div>
              <div className="text-xs text-slate-400 mt-0.5 whitespace-nowrap">
                {hud.roomLabel} ·{' '}
                {hud.portalOpen ? (
                  <span className="text-emerald-400 font-medium">
                    {hud.portalIsStaircase ? 'Stairs unlocked' : 'Portal open'}
                  </span>
                ) : (
                  <span className="font-mono-num">{hud.enemiesAlive} foes left</span>
                )}
              </div>
              <div className="flex items-center gap-2 mt-1.5 text-[11px] text-slate-400">
                <span className="font-mono-num text-amber-300">Lv {hud.level}</span>
                <div className="flex-1 h-1.5 rounded bg-black/60 overflow-hidden">
                  <div className="h-full bg-sky-400 transition-all duration-150" style={{ width: `${xpPct}%` }} />
                </div>
                <span className="font-mono-num">
                  {hud.secretsFound}/{hud.secretsTotal} sec
                </span>
                {hud.checkpointActive && (
                  <span className="text-amber-400">· CP</span>
                )}
              </div>
            </div>

            {/* Top-center: Mini-Boss / Multi-Phase Boss bar & Toast */}
            <div className="flex flex-col items-center gap-2 max-w-md w-full px-2">
              {hud.bossName && (
                <div
                  className="w-full px-4 py-2 rounded-lg border"
                  style={{
                    backgroundColor: 'rgba(17, 20, 27, 0.92)',
                    borderColor: hud.bossIsMini ? 'rgba(245, 158, 11, 0.5)' : 'rgba(239, 68, 68, 0.5)',
                  }}
                >
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span
                      className={`font-display font-semibold flex items-center gap-1.5 ${
                        hud.bossIsMini ? 'text-amber-300' : 'text-rose-300'
                      }`}
                    >
                      <Flame className="w-3.5 h-3.5" />
                      {hud.bossName}
                      {!hud.bossIsMini && ` · Phase ${romanPhase(hud.bossPhase)}`}
                    </span>
                    <span className="font-mono-num text-slate-300">
                      {hud.bossHp} / {hud.bossMaxHp}
                    </span>
                  </div>
                  <div className="h-2.5 rounded bg-black/60 overflow-hidden">
                    <div
                      className="h-full transition-all duration-100"
                      style={{
                        width: `${Math.max(0, (hud.bossHp / Math.max(1, hud.bossMaxHp)) * 100)}%`,
                        backgroundColor: hud.bossIsMini ? '#f59e0b' : hud.bossPhase === 3 ? '#facc15' : '#ef4444',
                      }}
                    />
                  </div>
                </div>
              )}

              {hud.toast && (
                <div
                  key={hud.toast.id}
                  className={`banner-toast px-4 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap ${
                    hud.toast.tone === 'emerald'
                      ? 'border-emerald-500/50 text-emerald-300'
                      : hud.toast.tone === 'amber'
                        ? 'border-amber-500/50 text-amber-300'
                        : hud.toast.tone === 'sapphire'
                          ? 'border-blue-500/50 text-blue-300'
                          : 'border-rose-500/50 text-rose-300'
                  }`}
                  style={{ backgroundColor: 'rgba(15, 18, 24, 0.92)' }}
                >
                  {hud.toast.text}
                </div>
              )}
            </div>

            {/* Top-right: Keys, Emeralds, Score, Gear, Mute */}
            <div
              className="flex items-center gap-3 px-3 py-2 rounded-lg border border-white/10 pointer-events-auto shrink-0"
              style={{ backgroundColor: 'rgba(17, 20, 27, 0.88)' }}
            >
              <span
                className={`inline-flex items-center gap-1 text-xs font-mono-num whitespace-nowrap ${
                  hud.keys > 0 ? 'text-amber-300 font-bold' : 'text-slate-500'
                }`}
                title="Vault Keys"
              >
                <KeyRound className="w-3.5 h-3.5" />
                {hud.keys}
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-mono-num text-emerald-400 whitespace-nowrap">
                <Gem className="w-3.5 h-3.5" />
                {hud.emeralds}
              </span>
              <span className="text-xs font-mono-num text-slate-300 whitespace-nowrap">
                {hud.score.toLocaleString()}
              </span>
              <button
                onClick={handleToggleGear}
                className="inline-flex items-center gap-1.5 px-2 py-1 rounded text-xs font-medium text-slate-200 hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
                aria-label="Open inventory (I / B / Tab)"
                title="Inventory (I / B / Tab)"
              >
                <Backpack className="w-3.5 h-3.5" />
                <span>{isTouchMode ? 'Bag' : 'Inventory'}</span>
                {!isTouchMode && <span className="text-[10px] font-mono-num text-slate-400">I</span>}
              </button>
              <button
                onClick={handleToggleMute}
                className="p-1 rounded text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                aria-label={save.muted ? 'Unmute audio' : 'Mute audio'}
              >
                {save.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Loot pickup card */}
          {hud.recentLoot && (
            <div
              className={`absolute right-4 px-3.5 py-2.5 rounded-lg border border-white/15 max-w-[240px] ${
                isTouchMode ? 'top-20' : 'bottom-24'
              }`}
              style={{ backgroundColor: 'rgba(17, 20, 27, 0.92)' }}
            >
              <div className="text-[11px] text-slate-400">
                {isTouchMode ? 'New drop · Tap Bag' : 'New drop · Press I / B'}
              </div>
              <div
                className="text-sm font-semibold truncate mt-0.5"
                style={{ color: RARITY_COLORS[hud.recentLoot.rarity] }}
              >
                {hud.recentLoot.name}
              </div>
              <div className="text-[11px] text-slate-300 font-mono-num mt-0.5">
                Power {hud.recentLoot.power} · {hud.recentLoot.slot}
              </div>
              {hud.recentLoot.enchantment && (
                <div className="text-[11px] text-purple-300 mt-0.5 truncate">
                  {hud.recentLoot.enchantment.name}
                </div>
              )}
            </div>
          )}

          {/* Bottom-center Compact Action Dock with HP + Stamina */}
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 pointer-events-auto">
            <div
              className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border border-white/12"
              style={{ backgroundColor: 'rgba(17, 20, 27, 0.92)' }}
            >
              <div className="flex flex-col gap-1 w-36 sm:w-44">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-slate-200 truncate">
                    HP
                    {hud.shieldActive && <span className="text-amber-400"> · Shield</span>}
                    {hud.hasteActive && <span className="text-emerald-400"> · Haste</span>}
                    {hud.poisoned && <span className="text-lime-400"> · Poison</span>}
                  </span>
                  <span className="font-mono-num text-slate-300">
                    {hud.hp}/{hud.maxHp}
                  </span>
                </div>
                <div className="h-2.5 rounded bg-black/60 overflow-hidden border border-white/10">
                  <div
                    className="h-full transition-all duration-100"
                    style={{
                      width: `${hpPct}%`,
                      backgroundColor: hud.shieldActive ? '#f59e0b' : hud.poisoned ? '#84cc16' : hpPct < 30 ? '#ef4444' : '#e11d48',
                    }}
                  />
                </div>
                <div className="h-1.5 rounded bg-black/60 overflow-hidden">
                  <div
                    className="h-full transition-all duration-75"
                    style={{
                      width: `${stPct}%`,
                      backgroundColor: hud.sprinting ? '#facc15' : '#38bdf8',
                    }}
                  />
                </div>
              </div>

              {!isTouchMode && (
                <>
                  <div className="w-px h-10 bg-white/10" />

                  <button
                    onClick={() => engineRef.current?.usePotion()}
                    className="relative w-11 h-11 rounded-lg border border-white/15 bg-[#202632] hover:bg-[#2a3140] flex flex-col items-center justify-center text-rose-400 transition-colors cursor-pointer overflow-hidden"
                    title="Health Potion (E)"
                  >
                    <FlaskConical className="w-4 h-4" />
                    <span className="text-[9px] font-mono-num text-slate-300 mt-0.5">E</span>
                    {hud.potionCooldown > 0 && (
                      <div className="absolute inset-0 bg-black/75 flex items-center justify-center text-[11px] font-mono-num text-white">
                        {Math.ceil(hud.potionCooldown)}
                      </div>
                    )}
                  </button>

                  <button
                    onClick={() => engineRef.current?.triggerDodge()}
                    className="relative w-11 h-11 rounded-lg border border-white/15 bg-[#202632] hover:bg-[#2a3140] flex flex-col items-center justify-center text-slate-200 transition-colors cursor-pointer overflow-hidden"
                    title="Dodge Roll (Space)"
                  >
                    <Wind className="w-4 h-4" />
                    <span className="text-[9px] font-mono-num text-slate-300 mt-0.5">SPC</span>
                    {hud.dodgeCooldown > 0 && (
                      <div
                        className="absolute inset-0 bg-black/70"
                        style={{
                          transform: `scaleY(${Math.min(1, hud.dodgeCooldown / hud.dodgeMaxCooldown)})`,
                          transformOrigin: 'bottom',
                        }}
                      />
                    )}
                  </button>

                  <div
                    className="w-11 h-11 rounded-lg border border-white/10 bg-[#1a1f29] flex flex-col items-center justify-center text-amber-400"
                    title="Arrows (Right Click / Q)"
                  >
                    <Crosshair className="w-3.5 h-3.5" />
                    <span className="text-[11px] font-mono-num font-bold text-slate-100 mt-0.5">{hud.arrows}</span>
                  </div>

                  <div className="w-px h-10 bg-white/10" />

                  {ARTIFACTS.map((art, idx) => {
                    const Icon = activeArtifactIcons[idx];
                    const cd = hud.artifactCooldowns[idx];
                    return (
                      <button
                        key={art.id}
                        onClick={() => engineRef.current?.triggerArtifact(idx as 0 | 1 | 2)}
                        className="relative w-11 h-11 rounded-lg border border-white/15 bg-[#202632] hover:bg-[#2a3140] flex flex-col items-center justify-center transition-colors cursor-pointer overflow-hidden"
                        style={{ color: art.accent }}
                        title={`${art.name} (${art.key})`}
                      >
                        <Icon className="w-4 h-4" />
                        <span className="text-[9px] font-mono-num text-slate-300 mt-0.5">{art.key}</span>
                        {cd > 0 && (
                          <div className="absolute inset-0 bg-black/75 flex items-center justify-center text-[11px] font-mono-num text-white">
                            {Math.ceil(cd)}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </>
              )}
            </div>
            {!isTouchMode && (
              <span className="hidden sm:block text-[11px] text-slate-400/90">
                WASD Move · Shift Sprint · LMB Swing · RMB Bow · Space Roll · I / B Inventory
              </span>
            )}
          </div>

          {/* Automatic Touchscreen Controls (shown only in touch mode while playing) */}
          {isTouchMode && phase === 'playing' && !gearOpen && (
            <TouchControls
              hud={hud}
              onMove={handleTouchMove}
              onSprintChange={handleTouchSprint}
              onMeleeChange={handleTouchMelee}
              onBowChange={handleTouchBow}
              onDodge={handleTouchDodge}
              onPotion={handleTouchPotion}
              onArtifact={handleTouchArtifact}
            />
          )}
        </div>
      )}

      <GearDrawer
        open={gearOpen}
        onClose={() => setInventoryOpen(false)}
        save={save}
        targetFloor={hud?.floor ?? selectedFloor}
        keysCount={hud?.keys ?? 0}
        onEquip={handleEquip}
        onSalvage={handleSalvage}
      />

      {summaryData && !gearOpen && (
        <RunSummaryModal
          outcome={summaryData.outcome}
          telemetry={summaryData.telemetry}
          checkpointActive={Boolean(hud?.checkpointActive)}
          onRespawnCheckpoint={handleRespawnCheckpoint}
          onPlayAgain={(floorId) => handleStartRun(floorId)}
          onReturnTitle={handleReturnTitle}
          onOpenGear={() => setGearOpen(true)}
          onClaimBonusChest={handleClaimBonusChest}
          bonusClaimed={bonusClaimed}
        />
      )}
    </div>
  );
}
