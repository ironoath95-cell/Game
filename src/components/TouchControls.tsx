import { useCallback, useRef, useState } from 'react';
import { Crosshair, FlaskConical, Footprints, Shield, Sword, Wind, Zap } from 'lucide-react';
import { ARTIFACTS } from '../game/data';
import type { HudSnapshot } from '../game/types';

interface TouchControlsProps {
  hud: HudSnapshot;
  onMove: (x: number, z: number) => void;
  onSprintChange: (active: boolean) => void;
  onMeleeChange: (active: boolean) => void;
  onBowChange: (active: boolean) => void;
  onDodge: () => void;
  onPotion: () => void;
  onArtifact: (index: 0 | 1 | 2) => void;
}

const JOYSTICK_RADIUS = 52;
const JOYSTICK_DEADZONE = 0.14;
const ARTIFACT_ICONS = [Zap, Shield, Wind];

export function TouchControls({
  hud,
  onMove,
  onSprintChange,
  onMeleeChange,
  onBowChange,
  onDodge,
  onPotion,
  onArtifact,
}: TouchControlsProps) {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const joyPointerIdRef = useRef<number | null>(null);
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [sprintOn, setSprintOn] = useState(false);

  const updateJoystick = useCallback(
    (clientX: number, clientY: number) => {
      const base = baseRef.current;
      if (!base) return;
      const rect = base.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > JOYSTICK_RADIUS) {
        dx = (dx / dist) * JOYSTICK_RADIUS;
        dy = (dy / dist) * JOYSTICK_RADIUS;
      }
      setKnobOffset({ x: dx, y: dy });

      const nx = dx / JOYSTICK_RADIUS;
      const ny = dy / JOYSTICK_RADIUS;
      const mag = Math.hypot(nx, ny);
      if (mag < JOYSTICK_DEADZONE) {
        onMove(0, 0);
      } else {
        const scaled = (mag - JOYSTICK_DEADZONE) / (1 - JOYSTICK_DEADZONE);
        onMove((nx / mag) * scaled, (ny / mag) * scaled);
      }
    },
    [onMove],
  );

  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    joyPointerIdRef.current = e.pointerId;
    updateJoystick(e.clientX, e.clientY);
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    updateJoystick(e.clientX, e.clientY);
  };

  const handleJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    joyPointerIdRef.current = null;
    setKnobOffset({ x: 0, y: 0 });
    onMove(0, 0);
  };

  const toggleSprint = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    setSprintOn((prev) => {
      const next = !prev;
      onSprintChange(next);
      return next;
    });
  };

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-20 pointer-events-none select-none flex items-end justify-between px-4 pb-24 sm:px-6 sm:pb-6"
      style={{ touchAction: 'none' }}
    >
      {/* Left: Virtual Joystick + Sprint Toggle */}
      <div className="flex flex-col items-center gap-2.5 pointer-events-auto" style={{ touchAction: 'none' }}>
        <button
          type="button"
          onPointerDown={toggleSprint}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
            sprintOn
              ? 'border-amber-400 bg-amber-500/25 text-amber-200'
              : 'border-white/15 bg-[#11141b]/85 text-slate-300'
          }`}
          style={{ touchAction: 'none' }}
          aria-pressed={sprintOn}
          aria-label="Toggle sprint"
        >
          <Footprints className="w-3.5 h-3.5" />
          Sprint
        </button>

        <div
          ref={baseRef}
          onPointerDown={handleJoyDown}
          onPointerMove={handleJoyMove}
          onPointerUp={handleJoyUp}
          onPointerCancel={handleJoyUp}
          className="relative w-32 h-32 rounded-full border-2 border-white/20 flex items-center justify-center"
          style={{
            backgroundColor: 'rgba(17, 20, 27, 0.72)',
            touchAction: 'none',
          }}
          aria-label="Movement joystick"
        >
          <div className="w-10 h-10 rounded-full border border-white/10" />
          <div
            className="absolute w-14 h-14 rounded-full border-2 border-amber-400/75 shadow-lg pointer-events-none"
            style={{
              backgroundColor: 'rgba(245, 158, 11, 0.28)',
              transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
            }}
          />
        </div>
      </div>

      {/* Right: Combat Action Cluster */}
      <div className="flex flex-col items-end gap-2.5 pointer-events-auto" style={{ touchAction: 'none' }}>
        {/* Artifact row */}
        <div className="flex items-center gap-2">
          {ARTIFACTS.map((art, idx) => {
            const Icon = ARTIFACT_ICONS[idx];
            const cd = hud.artifactCooldowns[idx];
            return (
              <button
                key={art.id}
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onArtifact(idx as 0 | 1 | 2);
                }}
                className="relative w-12 h-12 rounded-xl border border-white/20 flex flex-col items-center justify-center overflow-hidden active:scale-95 transition-transform"
                style={{
                  backgroundColor: 'rgba(22, 27, 36, 0.88)',
                  color: art.accent,
                  touchAction: 'none',
                }}
                aria-label={art.name}
              >
                <Icon className="w-4 h-4" />
                <span className="text-[9px] font-mono-num text-slate-300 mt-0.5">{art.key}</span>
                {cd > 0 && (
                  <div className="absolute inset-0 bg-black/75 flex items-center justify-center text-xs font-mono-num text-white">
                    {Math.ceil(cd)}
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* Utility row: Potion + Roll + Bow */}
        <div className="flex items-end gap-2.5">
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onPotion();
            }}
            className="relative w-14 h-14 rounded-full border-2 border-rose-400/50 flex flex-col items-center justify-center text-rose-300 overflow-hidden active:scale-95 transition-transform"
            style={{ backgroundColor: 'rgba(24, 29, 39, 0.88)', touchAction: 'none' }}
            aria-label="Health Potion"
          >
            <FlaskConical className="w-5 h-5" />
            <span className="text-[9px] text-slate-300 font-semibold">HEAL</span>
            {hud.potionCooldown > 0 && (
              <div className="absolute inset-0 bg-black/75 flex items-center justify-center text-xs font-mono-num text-white">
                {Math.ceil(hud.potionCooldown)}
              </div>
            )}
          </button>

          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onDodge();
            }}
            className="relative w-14 h-14 rounded-full border-2 border-sky-400/50 flex flex-col items-center justify-center text-sky-200 overflow-hidden active:scale-95 transition-transform"
            style={{ backgroundColor: 'rgba(24, 29, 39, 0.88)', touchAction: 'none' }}
            aria-label="Dodge Roll"
          >
            <Wind className="w-5 h-5" />
            <span className="text-[9px] text-slate-300 font-semibold">ROLL</span>
            {hud.dodgeCooldown > 0 && (
              <div
                className="absolute inset-0 bg-black/70 pointer-events-none"
                style={{
                  transform: `scaleY(${Math.min(1, hud.dodgeCooldown / hud.dodgeMaxCooldown)})`,
                  transformOrigin: 'bottom',
                }}
              />
            )}
          </button>

          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              onBowChange(true);
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              onBowChange(false);
            }}
            onPointerCancel={(e) => {
              e.stopPropagation();
              onBowChange(false);
            }}
            className="relative w-16 h-16 rounded-full border-2 border-amber-400/65 flex flex-col items-center justify-center text-amber-300 active:scale-95 transition-transform"
            style={{ backgroundColor: 'rgba(38, 30, 18, 0.88)', touchAction: 'none' }}
            aria-label="Fire Bow"
          >
            <Crosshair className="w-6 h-6" />
            <span className="text-[10px] font-mono-num font-bold text-slate-100">{hud.arrows}</span>
          </button>

          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              onMeleeChange(true);
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              onMeleeChange(false);
            }}
            onPointerCancel={(e) => {
              e.stopPropagation();
              onMeleeChange(false);
            }}
            className="w-20 h-20 rounded-full border-2 border-emerald-400/80 flex flex-col items-center justify-center text-emerald-200 active:scale-95 transition-transform"
            style={{ backgroundColor: 'rgba(16, 70, 52, 0.88)', touchAction: 'none' }}
            aria-label="Melee Attack"
          >
            <Sword className="w-7 h-7" />
            <span className="text-[10px] font-bold tracking-wide mt-0.5">ATK</span>
          </button>
        </div>
      </div>
    </div>
  );
}
