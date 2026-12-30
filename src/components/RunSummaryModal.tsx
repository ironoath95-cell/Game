import { useEffect, useState } from 'react';
import { Award, Gem, RefreshCw, ShieldCheck, Skull, Trophy } from 'lucide-react';
import type { GearItem, RunEvaluationResponse, RunTelemetry } from '../game/types';

interface RunSummaryModalProps {
  outcome: 'victory' | 'defeat';
  telemetry: RunTelemetry;
  checkpointActive: boolean;
  onRespawnCheckpoint: () => void;
  onPlayAgain: (floorId: number) => void;
  onReturnTitle: () => void;
  onOpenGear: () => void;
  onClaimBonusChest: () => GearItem;
  bonusClaimed: boolean;
}

const STYLE_LABELS: Record<string, string> = {
  berserker: 'Berserker',
  ranger: 'Ranger',
  treasure_hunter: 'Treasure Hunter',
  tactician: 'Tactician',
  survivor: 'Survivor',
};

const GRADE_TITLES = [
  'Novice Crawler',
  'Dungeon Delver',
  'Crypt Raider',
  'Emerald Champion',
  'Mythic Warden-Slayer',
];

export function RunSummaryModal({
  outcome,
  telemetry,
  checkpointActive,
  onRespawnCheckpoint,
  onPlayAgain,
  onReturnTitle,
  onOpenGear,
  onClaimBonusChest,
  bonusClaimed,
}: RunSummaryModalProps) {
  const [evaluation, setEvaluation] = useState<RunEvaluationResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bonusItem, setBonusItem] = useState<GearItem | null>(null);

  const fetchEvaluation = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/evaluate-run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(telemetry),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not grade this run.');
      }
      setEvaluation(data as RunEvaluationResponse);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to grade run right now.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchEvaluation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleClaim = () => {
    if (bonusClaimed) return;
    const item = onClaimBonusChest();
    setBonusItem(item);
  };

  const mins = Math.floor(telemetry.elapsedSeconds / 60);
  const secs = telemetry.elapsedSeconds % 60;
  const timeStr = `${mins}:${secs.toString().padStart(2, '0')}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(8, 10, 14, 0.84)' }}
      role="dialog"
      aria-modal="true"
      aria-label={outcome === 'victory' ? 'Run victory summary' : 'Run defeat summary'}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border border-white/10 p-6 flex flex-col gap-5"
        style={{ backgroundColor: '#161a22' }}
      >
        {/* Title Row */}
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <div
              className={`w-11 h-11 rounded-lg flex items-center justify-center ${
                outcome === 'victory'
                  ? 'bg-amber-500/20 text-amber-400'
                  : 'bg-rose-500/20 text-rose-400'
              }`}
            >
              {outcome === 'victory' ? <Trophy className="w-6 h-6" /> : <Skull className="w-6 h-6" />}
            </div>
            <div>
              <h2 className="font-display text-2xl font-bold text-slate-100">
                {outcome === 'victory' ? 'Sanctum Cleared' : 'Fallen in the Depths'}
              </h2>
              <div className="text-xs text-slate-400 mt-0.5">
                Floor {telemetry.floorReached} · {telemetry.floorName} · {timeStr}
              </div>
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs text-slate-400">Run score</div>
            <div className="font-display text-2xl font-bold font-mono-num text-amber-400">
              {telemetry.score.toLocaleString()}
            </div>
          </div>
        </div>

        {/* Core Stats Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'Defeated', value: telemetry.enemiesDefeated },
            { label: 'XP earned', value: `+${telemetry.xpEarned}`, accent: 'text-sky-400' },
            { label: 'Secrets · Keys', value: `${telemetry.secretsFound} · ${telemetry.keysFound}`, accent: 'text-amber-300' },
            { label: 'Emeralds', value: `+${telemetry.emeraldsCollected}`, accent: 'text-emerald-400' },
          ].map((stat) => (
            <div key={stat.label} className="p-3 rounded-lg border border-white/10" style={{ backgroundColor: '#1d222c' }}>
              <div className="text-xs text-slate-400">{stat.label}</div>
              <div className={`font-mono-num text-lg font-bold mt-0.5 ${stat.accent ?? 'text-slate-100'}`}>
                {stat.value}
              </div>
            </div>
          ))}
        </div>

        {/* Calibrated Run Grading Panel */}
        <div className="p-4 rounded-lg border border-white/10 flex flex-col gap-3.5" style={{ backgroundColor: '#12151c' }}>
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-semibold text-slate-200 flex items-center gap-2">
              <Award className="w-4 h-4 text-amber-400" />
              Run Evaluation
            </h3>
            {!loading && error && (
              <button
                onClick={() => void fetchEvaluation()}
                className="inline-flex items-center gap-1.5 text-xs text-amber-300 hover:text-amber-200 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry
              </button>
            )}
          </div>

          {loading && (
            <div className="py-4 text-sm text-slate-400">Grading your run performance...</div>
          )}

          {error && !loading && (
            <div className="text-xs text-rose-300 bg-rose-950/40 border border-rose-500/30 rounded-lg p-3">
              {error}
            </div>
          )}

          {evaluation && !loading && (
            <div className="flex flex-col gap-4">
              {evaluation.runGrade && (
                <div>
                  <div className="flex items-baseline justify-between gap-2 mb-1.5">
                    <span className="text-sm font-semibold text-amber-300">
                      {GRADE_TITLES[evaluation.runGrade.topLevelIndex] ?? 'Dungeon Delver'}
                    </span>
                    <span className="text-xs font-mono-num text-slate-300">
                      {evaluation.runGrade.score.toFixed(2)} / 4.00
                    </span>
                  </div>
                  <div className="h-2 rounded bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-amber-400 transition-all duration-300"
                      style={{ width: `${Math.max(4, Math.round(evaluation.runGrade.normalized * 100))}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {evaluation.playstyle && (
                  <div className="p-3 rounded-lg border border-white/10" style={{ backgroundColor: '#1a1f28' }}>
                    <div className="text-slate-400">Playstyle</div>
                    <div className="text-sm font-semibold text-slate-100 mt-0.5">
                      {STYLE_LABELS[evaluation.playstyle.choice] ?? evaluation.playstyle.choice}
                    </div>
                    <div className="font-mono-num text-slate-400 mt-1">
                      Confidence {Math.round(evaluation.playstyle.confidence * 100)}%
                    </div>
                  </div>
                )}

                {evaluation.survivalMastery && (
                  <div className="p-3 rounded-lg border border-white/10" style={{ backgroundColor: '#1a1f28' }}>
                    <div className="text-slate-400 flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Damage discipline
                    </div>
                    <div
                      className={`text-sm font-semibold mt-0.5 ${
                        evaluation.survivalMastery.passed ? 'text-emerald-400' : 'text-slate-300'
                      }`}
                    >
                      {evaluation.survivalMastery.passed ? 'Clean survival' : 'Needs tighter dodges'}
                    </div>
                    <div className="font-mono-num text-slate-400 mt-1">
                      Probability {Math.round(evaluation.survivalMastery.probability * 100)}%
                    </div>
                  </div>
                )}
              </div>

              {evaluation.eligibleBonusChest && (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/10">
                  <div className="text-xs">
                    <div className="text-slate-200 font-medium">
                      Bonus Royal Relic Chest:{' '}
                      <span className={evaluation.eligibleBonusChest.awarded ? 'text-emerald-400' : 'text-slate-400'}>
                        {evaluation.eligibleBonusChest.awarded ? 'Unlocked' : 'Not earned'}
                      </span>
                    </div>
                    <div className="text-slate-400 font-mono-num mt-0.5">
                      Eligibility {Math.round(evaluation.eligibleBonusChest.probability * 100)}%
                    </div>
                  </div>

                  {evaluation.eligibleBonusChest.awarded && !bonusClaimed && (
                    <button
                      onClick={handleClaim}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Gem className="w-3.5 h-3.5" />
                      Claim bonus chest
                    </button>
                  )}

                  {bonusClaimed && (
                    <div className="text-xs text-amber-300 font-medium">
                      {bonusItem ? `Claimed ${bonusItem.name} + 40 emeralds` : 'Bonus chest claimed'}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
          <button
            onClick={onOpenGear}
            className="px-4 py-2.5 rounded-lg text-sm font-medium bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10 transition-colors cursor-pointer whitespace-nowrap"
          >
            Gear
          </button>
          <button
            onClick={onReturnTitle}
            className="px-4 py-2.5 rounded-lg text-sm font-medium bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10 transition-colors cursor-pointer whitespace-nowrap"
          >
            Menu
          </button>
          {outcome === 'defeat' && checkpointActive && (
            <button
              onClick={onRespawnCheckpoint}
              className="px-5 py-2.5 rounded-lg text-sm font-semibold bg-amber-500 hover:bg-amber-400 text-[#111318] transition-colors cursor-pointer whitespace-nowrap"
            >
              Respawn at checkpoint
            </button>
          )}
          <button
            onClick={() => onPlayAgain(outcome === 'victory' ? 1 : telemetry.floorReached)}
            className="px-5 py-2.5 rounded-lg text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            {outcome === 'victory' ? 'Play again' : 'Retry floor'}
          </button>
        </div>
      </div>
    </div>
  );
}
