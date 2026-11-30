import React, { useMemo, useState } from 'react';
import { Activity, Camera, OctagonX, Settings2, Wifi } from 'lucide-react';
import type { ControlLog, ControlLogEventType } from '../types/rover';
import { formatTimeShort } from '../utils/roverLogic';

export interface ActivityLogViewProps {
  readonly logs: readonly ControlLog[];
  readonly isDemoMode: boolean;
}

const EVENT_LABELS: Record<ControlLogEventType, string> = {
  connect: 'Koneksi',
  disconnect: 'Putus',
  emergency_stop: 'Darurat',
  snapshot: 'Foto',
  config_update: 'Konfigurasi',
};

const FILTER_TABS: ReadonlyArray<{ readonly id: 'all' | ControlLogEventType; readonly label: string }> = [
  { id: 'all', label: 'Semua' },
  { id: 'connect', label: 'Koneksi' },
  { id: 'emergency_stop', label: 'Darurat' },
  { id: 'snapshot', label: 'Foto' },
  { id: 'config_update', label: 'Konfigurasi' },
];

export const ActivityLogView: React.FC<ActivityLogViewProps> = ({ logs, isDemoMode }) => {
  const [filter, setFilter] = useState<'all' | ControlLogEventType>('all');

  const filtered = useMemo(() => {
    if (filter === 'all') return logs;
    return logs.filter((l) => l.eventType === filter);
  }, [logs, filter]);

  const renderIcon = (type: ControlLogEventType): React.ReactNode => {
    switch (type) {
      case 'connect':
      case 'disconnect':
        return <Wifi className="w-4 h-4 text-[var(--text-primary)]" />;
      case 'emergency_stop':
        return <OctagonX className="w-4 h-4 text-[var(--status-danger-text)]" />;
      case 'snapshot':
        return <Camera className="w-4 h-4 text-[var(--status-ready-text)]" />;
      case 'config_update':
        return <Settings2 className="w-4 h-4 text-[var(--status-warn-text)]" />;
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="font-mono text-xs tracking-[0.02em] text-[var(--text-muted)]">
            01/ACTIVITY LOG · TELEMETRY EVENTS{isDemoMode ? ' · PREVIEW' : ''}
          </p>
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-[-0.03em] text-[var(--text-primary)]">
            Log Aktivitas
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-lg">
          {FILTER_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`min-h-[34px] px-3 py-1.5 rounded-md text-xs font-mono tracking-[0.01em] whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] ${
                filter === tab.id
                  ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-semibold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-lg p-10 text-center space-y-2">
          <Activity className="w-7 h-7 text-[var(--text-muted)] mx-auto" />
          <p className="font-display text-sm font-semibold text-[var(--text-primary)]">
            Belum ada aktivitas
          </p>
          <p className="font-mono text-xs text-[var(--text-muted)]">
            00 EVENTS RECORDED
          </p>
        </div>
      ) : (
        <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-lg overflow-hidden">
          <div className="divide-y divide-[var(--border-hairline)]">
            {filtered.map((entry, idx) => (
              <div
                key={entry.logId}
                className="px-4 py-3.5 sm:px-5 flex items-start sm:items-center justify-between gap-3 hover:bg-[var(--bg-surface-hover)] transition-colors"
              >
                <div className="flex items-start sm:items-center gap-3 min-w-0">
                  <span className="font-mono text-[11px] text-[var(--text-muted)] w-6 shrink-0 hidden sm:inline tabular-nums">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <div className="w-8 h-8 rounded-md bg-[var(--bg-canvas)] border border-[var(--border-hairline)] flex items-center justify-center shrink-0">
                    {renderIcon(entry.eventType)}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[var(--text-primary)] truncate">
                      {entry.detail}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--text-muted)] mt-0.5">
                      <span className="text-[var(--text-secondary)]">{entry.userName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{EVENT_LABELS[entry.eventType]}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-[var(--text-secondary)]">
                        {entry.busIp}
                      </span>
                    </div>
                  </div>
                </div>
                <span className="text-xs font-mono text-[var(--text-muted)] shrink-0 tabular-nums">
                  {formatTimeShort(entry.createdAt)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
