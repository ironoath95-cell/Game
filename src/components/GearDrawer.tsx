import { useState } from 'react';
import { Crosshair, Gem, KeyRound, Scale, Shield, Sword, Trash2, X } from 'lucide-react';
import { getHeroStats, RARITY_COLORS, RARITY_LABELS } from '../game/data';
import type { GearItem, GearSlot, LootAppraisalResponse, SavedProgress } from '../game/types';

interface GearDrawerProps {
  open: boolean;
  onClose: () => void;
  save: SavedProgress;
  targetFloor: number;
  keysCount?: number;
  onEquip: (item: GearItem) => void;
  onSalvage: (item: GearItem) => void;
}

const ACTION_LABELS: Record<string, string> = {
  equip_now: 'Equip now',
  keep_for_boss: 'Keep for boss',
  salvage_for_emeralds: 'Salvage for emeralds',
};

function SlotIcon({ slot }: { slot: GearItem['slot'] }) {
  if (slot === 'weapon') return <Sword className="w-4 h-4 shrink-0" />;
  if (slot === 'armor') return <Shield className="w-4 h-4 shrink-0" />;
  return <Crosshair className="w-4 h-4 shrink-0" />;
}

export function GearDrawer({ open, onClose, save, targetFloor, keysCount = 0, onEquip, onSalvage }: GearDrawerProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [slotFilter, setSlotFilter] = useState<'all' | GearSlot>('all');
  const [appraisals, setAppraisals] = useState<Record<string, LootAppraisalResponse>>({});
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [errorById, setErrorById] = useState<Record<string, string>>({});

  if (!open) return null;

  const stats = getHeroStats(save.equipped, save.level);
  const filteredInventory =
    slotFilter === 'all' ? save.inventory : save.inventory.filter((item) => item.slot === slotFilter);
  const selectedItem =
    filteredInventory.find((i) => i.id === selectedId) ?? filteredInventory[0] ?? null;

  const appraiseItem = async (item: GearItem) => {
    setLoadingId(item.id);
    setErrorById((prev) => ({ ...prev, [item.id]: '' }));
    try {
      const equipped = save.equipped[item.slot];
      const res = await fetch('/api/appraise-loot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          candidate: item,
          equipped,
          targetFloor,
          emeralds: save.emeralds,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Appraisal request failed.');
      }
      setAppraisals((prev) => ({ ...prev, [item.id]: data as LootAppraisalResponse }));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to appraise item right now.';
      setErrorById((prev) => ({ ...prev, [item.id]: msg }));
    } finally {
      setLoadingId(null);
    }
  };

  const appraisal = selectedItem ? appraisals[selectedItem.id] : undefined;
  const appraisalError = selectedItem ? errorById[selectedItem.id] : '';

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(8, 10, 14, 0.78)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Gear and Inventory"
    >
      <div
        className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-xl border border-white/10 overflow-hidden"
        style={{ backgroundColor: '#161a22' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-white/10">
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 min-w-0">
            <h2 className="font-display text-xl font-semibold tracking-wide text-slate-100 whitespace-nowrap">
              Inventory &amp; Gear
            </h2>
            <span className="text-xs text-slate-400 whitespace-nowrap">
              Lv <strong className="font-mono-num text-amber-300">{save.level}</strong>
              {' · '}Power <strong className="font-mono-num text-slate-100">{stats.totalPower}</strong>
              {' · '}HP <strong className="font-mono-num text-slate-100">{stats.maxHp}</strong>
              {' · '}Melee <strong className="font-mono-num text-slate-100">{stats.meleeDamage}</strong>
              {' · '}Bow <strong className="font-mono-num text-slate-100">{stats.bowDamage}</strong>
            </span>
          </div>
          <div className="flex items-center gap-3.5 shrink-0">
            <span className="hidden sm:inline text-[11px] text-slate-500 whitespace-nowrap">
              I / B / Tab · Esc
            </span>
            <span
              className={`inline-flex items-center gap-1 text-sm font-mono-num ${
                keysCount > 0 ? 'text-amber-300 font-semibold' : 'text-slate-500'
              }`}
              title="Vault Keys"
            >
              <KeyRound className="w-4 h-4" />
              {keysCount}
            </span>
            <span className="inline-flex items-center gap-1.5 text-sm font-mono-num text-emerald-400">
              <Gem className="w-4 h-4" />
              {save.emeralds}
            </span>
            <button
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              aria-label="Close inventory"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 overflow-hidden">
          {/* Left: Equipped + Inventory List */}
          <div className="md:col-span-7 flex flex-col overflow-y-auto p-5 gap-6 border-b md:border-b-0 md:border-r border-white/10">
            {/* Equipped */}
            <div>
              <h3 className="text-xs font-medium text-slate-400 mb-3">Equipped slots</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {(['weapon', 'armor', 'bow'] as const).map((slot) => {
                  const it = save.equipped[slot];
                  return (
                    <div
                      key={slot}
                      className="p-3 rounded-lg border border-white/10"
                      style={{ backgroundColor: '#1d222c' }}
                    >
                      <div className="flex items-center gap-2 text-xs text-slate-400 mb-1.5">
                        <SlotIcon slot={slot} />
                        <span className="capitalize">{slot}</span>
                      </div>
                      <div
                        className="text-sm font-semibold truncate"
                        style={{ color: RARITY_COLORS[it.rarity] }}
                      >
                        {it.name}
                      </div>
                      <div className="text-xs text-slate-400 mt-1 font-mono-num">
                        Power {it.power} · {RARITY_LABELS[it.rarity]}
                      </div>
                      {it.enchantment && (
                        <div className="text-[11px] text-purple-300 mt-1 truncate">
                          {it.enchantment.name}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Inventory */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h3 className="text-xs font-medium text-slate-400">
                  Pack ({filteredInventory.length}
                  {slotFilter !== 'all' ? ` of ${save.inventory.length}` : ''} items)
                </h3>
                <div className="inline-flex items-center gap-1 p-0.5 rounded-lg border border-white/10 bg-[#12161d]">
                  {([
                    { id: 'all', label: 'All' },
                    { id: 'weapon', label: 'Weapons' },
                    { id: 'armor', label: 'Armor' },
                    { id: 'bow', label: 'Bows' },
                  ] as const).map((tab) => {
                    const active = slotFilter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setSlotFilter(tab.id)}
                        className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          active ? 'bg-amber-500 text-[#111318] font-semibold' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              </div>
              {filteredInventory.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500 border border-dashed border-white/10 rounded-lg">
                  {save.inventory.length === 0
                    ? 'Open treasure chests in the dungeon to collect new gear.'
                    : `No ${slotFilter} items in your pack yet.`}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {filteredInventory.map((item) => {
                    const active = selectedItem?.id === item.id;
                    const eqPower = save.equipped[item.slot].power;
                    const diff = item.power - eqPower;
                    return (
                      <button
                        key={item.id}
                        onClick={() => setSelectedId(item.id)}
                        className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                          active
                            ? 'border-amber-500/80 bg-[#252b37]'
                            : 'border-white/10 bg-[#1b2029] hover:bg-[#212733]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="text-sm font-semibold truncate"
                            style={{ color: RARITY_COLORS[item.rarity] }}
                          >
                            {item.name}
                          </span>
                          <span
                            className={`text-xs font-mono-num shrink-0 ${
                              diff > 0 ? 'text-emerald-400' : diff < 0 ? 'text-rose-400' : 'text-slate-400'
                            }`}
                          >
                            {diff > 0 ? `+${diff}` : diff}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 mt-1 text-xs text-slate-400">
                          <span className="capitalize">{item.slot}</span>
                          <span aria-hidden="true">·</span>
                          <span>{RARITY_LABELS[item.rarity]}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num">Pwr {item.power}</span>
                        </div>
                        {item.enchantment && (
                          <div className="text-[11px] text-purple-300 mt-1 truncate">
                            {item.enchantment.name} · {item.enchantment.description}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right: Selected Item Details + Appraisal */}
          <div className="md:col-span-5 flex flex-col p-5 gap-4 overflow-y-auto" style={{ backgroundColor: '#13171e' }}>
            {selectedItem ? (
              <>
                <div>
                  <div className="text-xs text-slate-400 mb-1">
                    {RARITY_LABELS[selectedItem.rarity]} · <span className="capitalize">{selectedItem.slot}</span>
                  </div>
                  <h3
                    className="font-display text-xl font-semibold"
                    style={{ color: RARITY_COLORS[selectedItem.rarity] }}
                  >
                    {selectedItem.name}
                  </h3>
                  <p className="text-sm text-slate-300 mt-1">{selectedItem.perk}</p>
                  {selectedItem.enchantment && (
                    <div className="mt-2 px-3 py-2 rounded-lg border border-purple-500/35 bg-purple-950/30">
                      <div className="text-xs font-semibold text-purple-300">
                        Enchanted: {selectedItem.enchantment.name}
                      </div>
                      <div className="text-xs text-purple-200/90 mt-0.5">
                        {selectedItem.enchantment.description}
                      </div>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-x-4 gap-y-2 py-3 border-y border-white/10 text-sm">
                  <div className="text-slate-400">Power</div>
                  <div className="font-mono-num text-right text-slate-100">{selectedItem.power}</div>
                  {selectedItem.damageBonus > 0 && (
                    <>
                      <div className="text-slate-400">Damage</div>
                      <div className="font-mono-num text-right text-slate-100">+{selectedItem.damageBonus}</div>
                    </>
                  )}
                  {selectedItem.armorBonus > 0 && (
                    <>
                      <div className="text-slate-400">Armor</div>
                      <div className="font-mono-num text-right text-slate-100">+{selectedItem.armorBonus}</div>
                    </>
                  )}
                  {selectedItem.critBonus > 0 && (
                    <>
                      <div className="text-slate-400">Crit chance</div>
                      <div className="font-mono-num text-right text-slate-100">+{selectedItem.critBonus}%</div>
                    </>
                  )}
                  {selectedItem.speedBonus !== 0 && (
                    <>
                      <div className="text-slate-400">Speed</div>
                      <div className="font-mono-num text-right text-slate-100">
                        {selectedItem.speedBonus > 0 ? `+${selectedItem.speedBonus}` : selectedItem.speedBonus}%
                      </div>
                    </>
                  )}
                  <div className="text-slate-400">Salvage value</div>
                  <div className="font-mono-num text-right text-emerald-400">{selectedItem.salvageValue} emeralds</div>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    onClick={() => onEquip(selectedItem)}
                    className="flex-1 py-2.5 px-4 rounded-lg text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Equip
                  </button>
                  <button
                    onClick={() => onSalvage(selectedItem)}
                    className="py-2.5 px-4 rounded-lg text-sm font-medium bg-white/5 hover:bg-rose-600/20 text-slate-300 hover:text-rose-300 border border-white/10 transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Trash2 className="w-4 h-4" />
                    Salvage
                  </button>
                </div>

                {/* Calibrated Relic Appraisal */}
                <div className="mt-1 pt-4 border-t border-white/10 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-300">
                      Relic appraisal · Floor {targetFloor}
                    </span>
                    <button
                      onClick={() => void appraiseItem(selectedItem)}
                      disabled={loadingId === selectedItem.id}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Scale className="w-3.5 h-3.5" />
                      {loadingId === selectedItem.id ? 'Checking...' : 'Appraise'}
                    </button>
                  </div>

                  {appraisalError && (
                    <div className="text-xs text-rose-300 bg-rose-950/50 border border-rose-500/30 rounded-lg p-3">
                      {appraisalError}
                    </div>
                  )}

                  {appraisal && (
                    <div className="flex flex-col gap-3 p-3.5 rounded-lg border border-white/10" style={{ backgroundColor: '#1a1f28' }}>
                      {appraisal.upgradeWorth && (
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-400">Upgrade worth</span>
                          <span className={appraisal.upgradeWorth.isUpgrade ? 'text-emerald-400 font-semibold' : 'text-slate-300'}>
                            {appraisal.upgradeWorth.isUpgrade ? 'Yes' : 'No'} ·{' '}
                            <span className="font-mono-num">
                              {Math.round(appraisal.upgradeWorth.probability * 100)}%
                            </span>
                          </span>
                        </div>
                      )}

                      {appraisal.recommendedAction && (
                        <div className="flex flex-col gap-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-slate-400">Recommended</span>
                            <span className="text-amber-300 font-semibold">
                              {ACTION_LABELS[appraisal.recommendedAction.choice] ?? appraisal.recommendedAction.choice}
                            </span>
                          </div>
                          <div className="flex flex-col gap-1">
                            {Object.entries(appraisal.recommendedAction.probabilities)
                              .sort(([, a], [, b]) => b - a)
                              .map(([key, prob]) => (
                                <div key={key} className="grid grid-cols-12 items-center gap-2 text-[11px]">
                                  <span className="col-span-6 text-slate-400 truncate">
                                    {ACTION_LABELS[key] ?? key}
                                  </span>
                                  <div className="col-span-4 h-1.5 rounded bg-white/10 overflow-hidden">
                                    <div
                                      className="h-full bg-amber-400"
                                      style={{ width: `${Math.max(2, Math.round(prob * 100))}%` }}
                                    />
                                  </div>
                                  <span className="col-span-2 text-right font-mono-num text-slate-300">
                                    {Math.round(prob * 100)}%
                                  </span>
                                </div>
                              ))}
                          </div>
                        </div>
                      )}

                      {appraisal.synergyTier && (
                        <div className="pt-2 border-t border-white/10 flex flex-col gap-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-slate-400">Floor fit score</span>
                            <span className="font-mono-num text-slate-100 font-semibold">
                              {appraisal.synergyTier.score.toFixed(2)} / 3.00
                            </span>
                          </div>
                          <div className="h-1.5 rounded bg-white/10 overflow-hidden">
                            <div
                              className="h-full bg-emerald-500"
                              style={{ width: `${Math.max(4, Math.round(appraisal.synergyTier.normalized * 100))}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-sm text-slate-500 text-center">
                Select an item from your pack to compare stats or appraise it for the next floor.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
