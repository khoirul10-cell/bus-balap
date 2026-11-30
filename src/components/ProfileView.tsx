import React, { useEffect, useState } from 'react';
import { CheckCircle2, Lock, Save, Shield, UserCheck } from 'lucide-react';
import type { FeedbackState, UserProfile } from '../types/rover';
import {
  BLUEPRINT_CONSTRAINTS,
  formatTimeShort,
  validateIpHost,
} from '../utils/roverLogic';

export interface ProfileViewProps {
  readonly profile: UserProfile | null;
  readonly isDemoMode: boolean;
  readonly onSaveProfile: (updates: {
    displayName: string;
    callsign: string;
    preferredIp: string;
  }) => Promise<void>;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  profile,
  isDemoMode,
  onSaveProfile,
}) => {
  const [displayName, setDisplayName] = useState(profile?.displayName ?? '');
  const [callsign, setCallsign] = useState(profile?.callsign ?? '');
  const [preferredIp, setPreferredIp] = useState(
    profile?.preferredIp ?? BLUEPRINT_CONSTRAINTS.DEFAULT_ESP32_IP,
  );
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName);
      setCallsign(profile.callsign);
      setPreferredIp(profile.preferredIp);
    }
  }, [profile]);

  if (!profile) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start" aria-busy="true">
        <div className="lg:col-span-5 bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-lg p-6 space-y-5 animate-pulse">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-md bg-[var(--bg-surface-hover)] shrink-0" />
            <div className="space-y-2 flex-1">
              <div className="h-4 bg-[var(--bg-surface-hover)] rounded w-2/3" />
              <div className="h-3 bg-[var(--bg-surface-hover)] rounded w-1/2" />
            </div>
          </div>
          <div className="space-y-3 pt-4 border-t border-[var(--border-hairline)]">
            <div className="h-3 bg-[var(--bg-surface-hover)] rounded w-full" />
            <div className="h-3 bg-[var(--bg-surface-hover)] rounded w-5/6" />
            <div className="h-3 bg-[var(--bg-surface-hover)] rounded w-4/6" />
          </div>
        </div>
        <div className="lg:col-span-7 bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-lg p-6 space-y-4 animate-pulse">
          <div className="h-5 bg-[var(--bg-surface-hover)] rounded w-1/3" />
          <div className="h-11 bg-[var(--bg-surface-hover)] rounded-md w-full" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="h-11 bg-[var(--bg-surface-hover)] rounded-md" />
            <div className="h-11 bg-[var(--bg-surface-hover)] rounded-md" />
          </div>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setFeedback(null);

    if (!displayName.trim()) {
      setFeedback({ type: 'error', text: 'Nama operator wajib diisi.' });
      return;
    }
    if (!callsign.trim()) {
      setFeedback({ type: 'error', text: 'Callsign wajib diisi.' });
      return;
    }
    const ipCheck = validateIpHost(preferredIp);
    if (!ipCheck.valid) {
      setFeedback({ type: 'error', text: ipCheck.error ?? 'Format IP tidak valid.' });
      return;
    }

    setIsSaving(true);
    try {
      await onSaveProfile({
        displayName: displayName.trim().slice(0, BLUEPRINT_CONSTRAINTS.MAX_DISPLAY_NAME),
        callsign: callsign.trim().slice(0, BLUEPRINT_CONSTRAINTS.MAX_CALLSIGN),
        preferredIp: ipCheck.sanitized,
      });
      setFeedback({
        type: 'success',
        text: isDemoMode ? 'Profil lokal diperbarui.' : 'Profil berhasil disimpan.',
      });
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyimpan profil.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const roleText =
    profile.role === 'admin'
      ? 'Administrator'
      : profile.role === 'operator'
        ? 'Operator Bus'
        : 'Pemantau (Viewer)';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-5 bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-lg p-5 sm:p-6 space-y-5">
        <p className="font-mono text-xs tracking-[0.02em] text-[var(--text-muted)]">
          01/OPERATOR · IDENTITY
        </p>

        <div className="flex items-center gap-4">
          {profile.photoURL ? (
            <img
              src={profile.photoURL}
              alt={profile.displayName}
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-md object-cover border border-[var(--border-strong)] shrink-0"
            />
          ) : (
            <div className="w-16 h-16 rounded-md bg-[var(--bg-canvas)] border border-[var(--border-strong)] flex items-center justify-center text-[var(--text-primary)] font-display text-xl font-bold shrink-0">
              {profile.displayName.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <h1 className="font-display text-lg font-bold tracking-[-0.02em] text-[var(--text-primary)] truncate">
              {profile.displayName}
            </h1>
            <p className="font-mono text-xs text-[var(--text-muted)] truncate">{profile.email}</p>
            <div className="inline-flex items-center gap-1.5 font-mono text-[11px] px-2 py-0.5 rounded-md mt-2 bg-[var(--status-ready-bg)] text-[var(--status-ready-text)] font-medium">
              {profile.role === 'admin' ? (
                <Shield className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <UserCheck className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{roleText}</span>
            </div>
          </div>
        </div>

        <dl className="pt-4 border-t border-[var(--border-hairline)] space-y-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[var(--text-muted)]">Callsign</dt>
            <dd className="font-mono text-[var(--text-primary)] font-medium">
              {profile.callsign}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[var(--text-muted)]">Kendali Motor</dt>
            <dd
              className={`font-mono font-medium ${
                profile.canControlBus
                  ? 'text-[var(--status-ready-text)]'
                  : 'text-[var(--status-warn-text)]'
              }`}
            >
              {profile.canControlBus ? 'Diizinkan' : 'Dibatasi'}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[var(--text-muted)]">IP Default</dt>
            <dd className="font-mono text-[var(--text-primary)]">{profile.preferredIp}</dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[var(--text-muted)]">Diperbarui</dt>
            <dd className="font-mono text-[var(--text-secondary)] tabular-nums">
              {formatTimeShort(profile.updatedAt)}
            </dd>
          </div>
        </dl>
      </div>

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="lg:col-span-7 bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-lg p-5 sm:p-6 space-y-5"
      >
        <div className="space-y-1">
          <p className="font-mono text-xs tracking-[0.02em] text-[var(--text-muted)]">
            02/PREFERENCES · CONFIGURATION
          </p>
          <h2 className="font-display text-lg font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
            Pengaturan Profil
          </h2>
        </div>

        {feedback && (
          <div
            role="status"
            className={`rounded-md px-4 py-3 text-xs flex items-center gap-2 border ${
              feedback.type === 'success'
                ? 'bg-[var(--status-ready-bg)] border-[#10B981]/30 text-[var(--status-ready-text)]'
                : 'bg-[var(--status-danger-bg)] border-[#EF4444]/30 text-[var(--status-danger-text)]'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <Lock className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        <div className="space-y-4">
          <div>
            <label
              htmlFor="profile-name"
              className="block font-mono text-[11px] uppercase tracking-[0.04em] text-[var(--text-secondary)] mb-1.5"
            >
              Nama Operator
            </label>
            <input
              id="profile-name"
              type="text"
              value={displayName}
              maxLength={BLUEPRINT_CONSTRAINTS.MAX_DISPLAY_NAME}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full min-h-[44px] rounded-md bg-[var(--bg-canvas)] border border-[var(--border-hairline)] px-3.5 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-strong)]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="profile-callsign"
                className="block font-mono text-[11px] uppercase tracking-[0.04em] text-[var(--text-secondary)] mb-1.5"
              >
                Callsign
              </label>
              <input
                id="profile-callsign"
                type="text"
                value={callsign}
                maxLength={BLUEPRINT_CONSTRAINTS.MAX_CALLSIGN}
                onChange={(e) => setCallsign(e.target.value)}
                className="w-full min-h-[44px] rounded-md bg-[var(--bg-canvas)] border border-[var(--border-hairline)] px-3.5 py-2 text-sm font-mono text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-strong)]"
              />
            </div>

            <div>
              <label
                htmlFor="profile-ip"
                className="block font-mono text-[11px] uppercase tracking-[0.04em] text-[var(--text-secondary)] mb-1.5"
              >
                IP ESP32-CAM Default
              </label>
              <input
                id="profile-ip"
                type="text"
                value={preferredIp}
                maxLength={BLUEPRINT_CONSTRAINTS.MAX_IP_LENGTH}
                onChange={(e) => setPreferredIp(e.target.value)}
                placeholder="192.168.221.206"
                className="w-full min-h-[44px] rounded-md bg-[var(--bg-canvas)] border border-[var(--border-hairline)] px-3.5 py-2 text-sm font-mono text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-strong)]"
              />
            </div>
          </div>
        </div>

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={isSaving}
            className="min-h-[44px] px-5 py-2.5 rounded-md bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-text)] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{isSaving ? 'Menyimpan...' : 'Simpan Profil'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
