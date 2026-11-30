import React, { useRef } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Lock,
  OctagonX,
} from 'lucide-react';
import type { MotorCommand } from '../types/rover';
import { getMotorPinState, resolveDirectionCommand } from '../utils/roverLogic';
import { BusSideIcon } from './BusIcon';

export interface ControlDeckProps {
  readonly activeCommand: MotorCommand;
  readonly canControl: boolean;
  readonly isConnectedOrSimulated: boolean;
  readonly controlRequested?: boolean;
  readonly isDemoMode?: boolean;
  readonly invertFB?: boolean;
  readonly invertLR?: boolean;
  readonly onToggleInvertFB?: (next: boolean) => void;
  readonly onToggleInvertLR?: (next: boolean) => void;
  readonly onCommandStart: (cmd: MotorCommand) => void;
  readonly onCommandStop: () => void;
  readonly onEmergencyStop: () => void;
  readonly onRequestControl?: () => Promise<void>;
}

export const ControlDeck: React.FC<ControlDeckProps> = ({
  activeCommand,
  canControl,
  isConnectedOrSimulated,
  controlRequested = false,
  isDemoMode = false,
  invertFB = true,
  invertLR = true,
  onToggleInvertFB,
  onToggleInvertLR,
  onCommandStart,
  onCommandStop,
  onEmergencyStop,
  onRequestControl,
}) => {
  const motorState = getMotorPinState(activeCommand);
  const disabled = !canControl || !isConnectedOrSimulated;
  const pressedCmdRef = useRef<MotorCommand | null>(null);

  const upCmd = resolveDirectionCommand('up', invertFB, invertLR);
  const downCmd = resolveDirectionCommand('down', invertFB, invertLR);
  const leftCmd = resolveDirectionCommand('left', invertFB, invertLR);
  const rightCmd = resolveDirectionCommand('right', invertFB, invertLR);

  const releaseHold = (): void => {
    if (pressedCmdRef.current !== null) {
      pressedCmdRef.current = null;
      onCommandStop();
    }
  };

  const makeHoldHandlers = (cmd: MotorCommand) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>): void => {
      if (disabled) return;
      e.preventDefault();
      pressedCmdRef.current = cmd;
      e.currentTarget.setPointerCapture?.(e.pointerId);
      onCommandStart(cmd);
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>): void => {
      if (disabled) return;
      e.preventDefault();
      releaseHold();
    },
    onPointerCancel: (): void => {
      if (disabled) return;
      releaseHold();
    },
    onMouseUp: (): void => {
      if (disabled) return;
      releaseHold();
    },
    onMouseLeave: (): void => {
      if (disabled) return;
      releaseHold();
    },
    onTouchEnd: (e: React.TouchEvent<HTMLButtonElement>): void => {
      if (disabled) return;
      e.preventDefault();
      releaseHold();
    },
    onTouchCancel: (): void => {
      if (disabled) return;
      releaseHold();
    },
    onContextMenu: (e: React.MouseEvent): void => e.preventDefault(),
  });

  const padBtnClass = (cmd: MotorCommand): string => {
    const isActive = activeCommand === cmd;
    return `dpad-btn min-h-[54px] min-w-[54px] sm:min-h-[62px] sm:min-w-[62px] rounded-md border flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] ${
      disabled
        ? 'bg-[var(--bg-canvas)] border-[var(--border-hairline)] text-[var(--text-muted)] cursor-not-allowed opacity-50'
        : isActive
          ? 'bg-[var(--btn-primary-bg)] border-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] scale-[0.97]'
          : 'bg-[var(--btn-secondary-bg)] hover:bg-[var(--bg-surface-hover)] border-[var(--btn-secondary-border)] text-[var(--text-primary)] active:scale-[0.97]'
    }`;
  };

  return (
    <section
      aria-label="Kendali Motor"
      className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-lg p-4 sm:p-5 space-y-4 sm:space-y-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 font-mono text-xs tracking-[0.02em] text-[var(--text-muted)]">
            <span>02/MOTOR CONTROL</span>
            <span aria-hidden="true">·</span>
            <span>WASD</span>
          </div>
          <div className="flex items-center gap-2">
            <BusSideIcon className="w-5 h-5 text-[var(--text-primary)] shrink-0" />
            <h2 className="font-display text-base font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
              Kendali Motor
            </h2>
          </div>
        </div>
        <span
          className="font-mono text-[11px] tracking-[0.02em] px-2 py-0.5 rounded-md font-semibold whitespace-nowrap shrink-0"
          style={
            activeCommand === 'S'
              ? {
                  color: 'var(--text-secondary)',
                  backgroundColor: 'var(--bg-surface-hover)',
                }
              : {
                  color: 'var(--status-ready-text)',
                  backgroundColor: 'var(--status-ready-bg)',
                }
          }
          data-testid="active-command-readout"
        >
          {motorState.command} · {motorState.label}
        </span>
      </div>

      {!canControl && (
        <div
          role="alert"
          className="rounded-md px-3.5 py-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-[#F59E0B]/30"
          style={{
            color: 'var(--status-warn-text)',
            backgroundColor: 'var(--status-warn-bg)',
          }}
        >
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 shrink-0" />
            <span>
              {controlRequested
                ? 'Permintaan kendali telah dikirim. Menunggu persetujuan Admin.'
                : 'Kendali bus memerlukan persetujuan Admin.'}
            </span>
          </div>
          {!controlRequested && !isDemoMode && onRequestControl && (
            <button
              type="button"
              onClick={() => void onRequestControl()}
              className="min-h-[32px] px-3 py-1.5 rounded bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-semibold text-xs tracking-[-0.01em] hover:opacity-90 transition-opacity cursor-pointer shrink-0"
            >
              Minta Persetujuan ke Admin
            </button>
          )}
        </div>
      )}

      {/* Tactile D-Pad Grid */}
      <div className="grid grid-cols-3 gap-2.5 max-w-[232px] mx-auto py-1">
        <div />
        <button
          type="button"
          disabled={disabled}
          aria-pressed={activeCommand === upCmd}
          aria-label="Maju (W)"
          className={padBtnClass(upCmd)}
          {...makeHoldHandlers(upCmd)}
        >
          <ArrowUp className="w-5 h-5" />
          <span className="text-[11px] font-mono font-semibold">W</span>
        </button>
        <div />

        <button
          type="button"
          disabled={disabled}
          aria-pressed={activeCommand === leftCmd}
          aria-label="Belok Kiri (A)"
          className={padBtnClass(leftCmd)}
          {...makeHoldHandlers(leftCmd)}
        >
          <ArrowLeft className="w-5 h-5" />
          <span className="text-[11px] font-mono font-semibold">A</span>
        </button>

        <button
          type="button"
          disabled={!canControl}
          onClick={onEmergencyStop}
          aria-label="Berhenti Darurat (Spasi)"
          className={`dpad-btn min-h-[54px] min-w-[54px] sm:min-h-[62px] sm:min-w-[62px] rounded-md border flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4444] ${
            !canControl
              ? 'bg-[var(--bg-canvas)] border-[var(--border-hairline)] text-[var(--text-muted)] cursor-not-allowed opacity-50'
              : 'bg-[#DC2626] hover:bg-[#EF4444] border-[#EF4444] text-white active:scale-[0.97]'
          }`}
        >
          <OctagonX className="w-5 h-5" />
          <span className="text-[10px] font-mono font-bold tracking-[0.02em]">STOP</span>
        </button>

        <button
          type="button"
          disabled={disabled}
          aria-pressed={activeCommand === rightCmd}
          aria-label="Belok Kanan (D)"
          className={padBtnClass(rightCmd)}
          {...makeHoldHandlers(rightCmd)}
        >
          <ArrowRight className="w-5 h-5" />
          <span className="text-[11px] font-mono font-semibold">D</span>
        </button>

        <div />
        <button
          type="button"
          disabled={disabled}
          aria-pressed={activeCommand === downCmd}
          aria-label="Mundur (S)"
          className={padBtnClass(downCmd)}
          {...makeHoldHandlers(downCmd)}
        >
          <ArrowDown className="w-5 h-5" />
          <span className="text-[11px] font-mono font-semibold">S</span>
        </button>
        <div />
      </div>

      {/* Invert Controls from user's tactical dashboard HTML */}
      <div className="pt-3 border-t border-[var(--border-hairline)] flex flex-wrap items-center justify-center gap-4 text-xs font-mono text-[var(--text-secondary)]">
        <label className="inline-flex items-center gap-2 cursor-pointer select-none hover:text-[var(--text-primary)] transition-colors">
          <input
            type="checkbox"
            id="invFB"
            checked={invertFB}
            onChange={(e) => onToggleInvertFB?.(e.target.checked)}
            className="w-4 h-4 rounded border-[var(--border-strong)] bg-[var(--bg-canvas)] accent-[#10B981] cursor-pointer"
          />
          <span>Balik Maju/Mundur (W/S)</span>
        </label>
        <label className="inline-flex items-center gap-2 cursor-pointer select-none hover:text-[var(--text-primary)] transition-colors">
          <input
            type="checkbox"
            id="invLR"
            checked={invertLR}
            onChange={(e) => onToggleInvertLR?.(e.target.checked)}
            className="w-4 h-4 rounded border-[var(--border-strong)] bg-[var(--bg-canvas)] accent-[#10B981] cursor-pointer"
          />
          <span>Balik Kiri/Kanan (A/D)</span>
        </label>
      </div>

      <p className="text-[11px] font-mono text-[var(--text-muted)] text-center">
        Gunakan tombol W, A, S, D di keyboard atau tekan tombol di layar.
      </p>

      {/* L298N GPIO Pin State Matrix */}
      <div className="pt-4 border-t border-[var(--border-hairline)] space-y-2.5">
        <div className="flex items-center justify-between font-mono text-[11px] tracking-[0.02em] text-[var(--text-muted)]">
          <span>L298N PINS</span>
          <span>GPIO 14·15·13·12</span>
        </div>
        <div className="grid grid-cols-4 gap-2 text-center font-mono text-xs">
          {[
            { name: 'IN1', high: motorState.in1 },
            { name: 'IN2', high: motorState.in2 },
            { name: 'IN3', high: motorState.in3 },
            { name: 'IN4', high: motorState.in4 },
          ].map((item) => (
            <div
              key={item.name}
              className="rounded-md py-2 px-1 border transition-colors"
              style={
                item.high
                  ? {
                      color: 'var(--status-ready-text)',
                      backgroundColor: 'var(--status-ready-bg)',
                      borderColor: 'rgba(16, 185, 129, 0.35)',
                    }
                  : {
                      color: 'var(--text-muted)',
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-hairline)',
                    }
              }
            >
              <div className="font-semibold">{item.name}</div>
              <div className="text-[10px] mt-0.5">{item.high ? 'HIGH' : 'LOW'}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
