import {useCallback, useEffect, useRef, useState} from 'react';
import {AppState, type AppStateStatus} from 'react-native';
import * as Updates from 'expo-updates';

declare const __DEV__: boolean;

export interface OtaUpdateState {
  checking: boolean;
  downloading: boolean;
  updateReady: boolean;
  lastCheckedAt: string | null;
  error: string | null;
  channel: string;
  runtimeVersion: string;
  updateId: string | null;
  isEmbeddedLaunch: boolean;
  checkAndApply: (autoReload?: boolean) => Promise<boolean>;
  reloadNow: () => Promise<void>;
}

/**
 * Automatic Over-the-Air (OTA) update engine powered by `expo-updates`.
 * Checks on app launch and whenever the app resumes to the foreground,
 * downloads new production bundles silently in the background, and either
 * applies automatically or exposes a one-tap Reload CTA.
 */
export function useOtaUpdates(options?: {autoReloadOnLaunch?: boolean}): OtaUpdateState {
  const [checking, setChecking] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [updateReady, setUpdateReady] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inFlightRef = useRef(false);

  const reloadNow = useCallback(async () => {
    try {
      await Updates.reloadAsync();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to restart for update.');
    }
  }, []);

  const checkAndApply = useCallback(async (autoReload = false): Promise<boolean> => {
    if (__DEV__ || !Updates.isEnabled) {
      setLastCheckedAt(new Date().toISOString());
      return false;
    }
    if (inFlightRef.current) return false;
    inFlightRef.current = true;
    setChecking(true);
    setError(null);

    try {
      const check = await Updates.checkForUpdateAsync();
      setLastCheckedAt(new Date().toISOString());
      if (!check.isAvailable) {
        return false;
      }

      setDownloading(true);
      const fetched = await Updates.fetchUpdateAsync();
      setDownloading(false);

      if (fetched.isNew) {
        setUpdateReady(true);
        if (autoReload) {
          await Updates.reloadAsync();
        }
        return true;
      }
      return false;
    } catch (err) {
      setDownloading(false);
      setError(err instanceof Error ? err.message : 'OTA update check failed.');
      return false;
    } finally {
      setChecking(false);
      inFlightRef.current = false;
    }
  }, []);

  // Check automatically on launch
  useEffect(() => {
    void checkAndApply(Boolean(options?.autoReloadOnLaunch));
  }, [checkAndApply, options?.autoReloadOnLaunch]);

  // Re-check automatically whenever clinician returns app to foreground
  useEffect(() => {
    let prevState: AppStateStatus = AppState.currentState;
    const sub = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if ((prevState === 'background' || prevState === 'inactive') && nextState === 'active') {
        void checkAndApply(false);
      }
      prevState = nextState;
    });
    return () => sub.remove();
  }, [checkAndApply]);

  return {
    checking,
    downloading,
    updateReady,
    lastCheckedAt,
    error,
    channel: Updates.channel || 'production',
    runtimeVersion: Updates.runtimeVersion || '1.0.0',
    updateId: Updates.updateId ?? null,
    isEmbeddedLaunch: Updates.isEmbeddedLaunch,
    checkAndApply,
    reloadNow,
  };
}
