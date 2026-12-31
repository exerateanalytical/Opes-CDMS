import {useCallback, useEffect, useRef, useState} from 'react';
import {
  ActivityIndicator,
  AppState,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  type AppStateStatus,
} from 'react-native';
import * as Linking from 'expo-linking';
import * as LocalAuthentication from 'expo-local-authentication';
import {Stack, useRouter} from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import {StatusBar} from 'expo-status-bar';

declare function require(id: string): number;
import {Fingerprint, LogOut, ShieldCheck} from 'lucide-react-native';
import {AppErrorBoundary} from '../src/components/AppErrorBoundary';
import {OfflineSyncProvider} from '../src/hooks/useAutoOfflineSync';
import {useOtaUpdates} from '../src/hooks/useOtaUpdates';
import {clearAuthSession, getAuthToken} from '../src/lib/api';
import {MobileLanguageProvider} from '../src/lib/i18n';
import {loadMobilePreferences, saveMobilePreferences} from '../src/lib/offlineCache';
import {
  registerForHospitalPushNotifications,
  resolveNotificationRoute,
  resolveUniversalLinkRoute,
} from '../src/lib/pushNotifications';
import {MobileThemeProvider, useMobileTheme} from '../src/theme';

void SplashScreen.preventAutoHideAsync();

function RootNavigatorShell() {
  const router = useRouter();
  const {colors, resolvedDark} = useMobileTheme();

  // Automatically check for Over-the-Air updates on cold launch and foreground resume
  useOtaUpdates({autoReloadOnLaunch: false});

  const [locked, setLocked] = useState(false);
  const [authenticating, setAuthenticating] = useState(false);
  const [lockMessage, setLockMessage] = useState<string | null>(null);
  const wasBackgroundedRef = useRef(false);
  const authInFlightRef = useRef(false);

  const promptBiometricUnlock = useCallback(async () => {
    if (authInFlightRef.current) return;
    authInFlightRef.current = true;
    setAuthenticating(true);
    setLockMessage(null);
    try {
      const [hasHardware, isEnrolled] = await Promise.all([
        LocalAuthentication.hasHardwareAsync(),
        LocalAuthentication.isEnrolledAsync(),
      ]);
      if (!hasHardware || !isEnrolled) {
        setLocked(false);
        return;
      }
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Unlock OPES CDMS Clinical Workspace',
        cancelLabel: 'Cancel',
        fallbackLabel: 'Use Device Passcode',
        disableDeviceFallback: false,
      });
      if (result.success) {
        setLocked(false);
        setLockMessage(null);
      } else {
        setLockMessage('Authentication required to view patient records.');
      }
    } catch {
      setLockMessage('Biometric verification failed. Tap below to try again.');
    } finally {
      setAuthenticating(false);
      authInFlightRef.current = false;
    }
  }, []);

  const checkAndEngageBiometricLock = useCallback(async () => {
    try {
      const [prefs, token] = await Promise.all([loadMobilePreferences(), getAuthToken()]);
      if (!prefs.biometricLockEnabled || !token) {
        setLocked(false);
        return;
      }
      const [hasHardware, isEnrolled] = await Promise.all([
        LocalAuthentication.hasHardwareAsync(),
        LocalAuthentication.isEnrolledAsync(),
      ]);
      if (!hasHardware || !isEnrolled) {
        setLocked(false);
        return;
      }
      setLocked(true);
      await promptBiometricUnlock();
    } catch {
      // Non-fatal: do not permanently strand user on storage read error
    }
  }, [promptBiometricUnlock]);

  useEffect(() => {
    void checkAndEngageBiometricLock();
    void registerForHospitalPushNotifications();
    const timer = setTimeout(() => {
      void SplashScreen.hideAsync();
    }, 650);
    return () => clearTimeout(timer);
  }, [checkAndEngageBiometricLock]);

  // Push Notification Tap Deep-Linking (foreground, background, & cold-start tap)
  useEffect(() => {
    let removeSub: (() => void) | undefined;
    void (async () => {
      try {
        const Notifications = await import('expo-notifications');
        const initialResp = await Notifications.getLastNotificationResponseAsync();
        const initialRoute = resolveNotificationRoute(
          initialResp?.notification.request.content.data as Record<string, unknown> | undefined,
        );
        if (initialRoute) {
          router.push(initialRoute as never);
        }
        const sub = Notifications.addNotificationResponseReceivedListener(
          (response: {notification?: {request?: {content?: {data?: unknown}}}}) => {
            const target = resolveNotificationRoute(
              response?.notification?.request?.content?.data as Record<string, unknown> | undefined,
            );
          if (target) {
            router.push(target as never);
          }
        });
        removeSub = () => sub.remove();
      } catch {
        // Non-fatal on environments without push runtime
      }
    })();
    return () => {
      if (removeSub) removeSub();
    };
  }, [router]);

  // Universal Links (iOS) & Android App Links URL Routing
  useEffect(() => {
    const handleIncomingUrl = (url: string | null) => {
      const target = resolveUniversalLinkRoute(url);
      if (target) {
        router.push(target as never);
      }
    };
    void Linking.getInitialURL().then(handleIncomingUrl);
    const sub = Linking.addEventListener('url', (event: {url: string}) => handleIncomingUrl(event.url));
    return () => sub.remove();
  }, [router]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (nextState === 'background') {
        wasBackgroundedRef.current = true;
        return;
      }
      if (nextState === 'active' && wasBackgroundedRef.current) {
        wasBackgroundedRef.current = false;
        void checkAndEngageBiometricLock();
      }
    });
    return () => subscription.remove();
  }, [checkAndEngageBiometricLock]);

  const handleEmergencySignOut = async () => {
    const prefs = await loadMobilePreferences();
    await clearAuthSession();
    await saveMobilePreferences({...prefs, biometricLockEnabled: false});
    setLocked(false);
    setLockMessage(null);
  };

  return (
    <View style={{flex: 1, backgroundColor: colors.surface}}>
      <StatusBar style={resolvedDark ? 'light' : 'dark'} backgroundColor={colors.card} />
      <Stack
        screenOptions={{
          headerStyle: {backgroundColor: colors.card},
          headerTintColor: colors.textPrimary,
          headerTitleStyle: {fontWeight: '700', fontSize: 16},
          headerShadowVisible: false,
          contentStyle: {backgroundColor: colors.surface},
        }}
      >
        <Stack.Screen name="(tabs)" options={{headerShown: false}} />
        <Stack.Screen name="rounds" options={{title: '1-Tap Bedside Rounds'}} />
        <Stack.Screen name="executive" options={{title: 'Hospital Executive KPIs'}} />
        <Stack.Screen name="compliance-hub" options={{title: 'Clinical Compliance Hub'}} />
        <Stack.Screen name="pharmacy" options={{title: 'Pharmacy Queue & Stock'}} />
        <Stack.Screen name="lab-lis" options={{title: 'Lab Analyzer & LIS'}} />
        <Stack.Screen name="schedule" options={{title: 'Doctor Schedule & OPD'}} />
        <Stack.Screen name="messaging" options={{title: 'Patient SMS & WhatsApp'}} />
        <Stack.Screen name="pilot-setup" options={{title: 'Pilot Hospital Setup'}} />
        <Stack.Screen name="ward-ops" options={{title: 'Inpatient Care Hub'}} />
        <Stack.Screen name="billing" options={{title: 'Fast Billing & Claims'}} />
        <Stack.Screen name="form/[code]" options={{title: 'Clinical Form'}} />
        <Stack.Screen name="search" options={{title: 'Unified Hospital Search'}} />
        <Stack.Screen name="profile" options={{title: 'Clinician Profile & Shift'}} />
        <Stack.Screen name="record/[id]" options={{title: 'Ward Clinical Record'}} />
        <Stack.Screen name="patient/[mrn]" options={{title: 'Patient Chart Dossier'}} />
        <Stack.Screen name="inbox" options={{title: 'Review & Co-Sign Inbox'}} />
        <Stack.Screen name="vault" options={{title: 'DMS Document Vault'}} />
        <Stack.Screen name="verify" options={{title: 'QR & Wristband Scanner'}} />
        <Stack.Screen name="settings" options={{title: 'App Settings & OTA'}} />
      </Stack>

      {locked && (
        <View style={[styles.lockOverlay, {backgroundColor: colors.surface}]}>
          <View style={[styles.lockCard, {backgroundColor: colors.card, borderColor: colors.border}]}>
            <Image source={require('../assets/icon.png')} style={[styles.lockIcon, {borderColor: colors.border}]} />
            <View style={[styles.lockBadge, {backgroundColor: colors.surface, borderColor: colors.border}]}>
              <ShieldCheck color={colors.textPrimary} size={15} />
              <Text style={[styles.lockBadgeText, {color: colors.textPrimary}]}>BIOMETRIC SESSION LOCK</Text>
            </View>
            <Text style={[styles.lockTitle, {color: colors.textPrimary}]}>OPES CDMS Locked</Text>
            <Text style={[styles.lockSub, {color: colors.textSecondary}]}>
              Verify with Face ID, Fingerprint, or device passcode to resume access to patient records.
            </Text>
            {lockMessage && (
              <Text
                style={[
                  styles.lockError,
                  {backgroundColor: colors.dangerBg, borderColor: colors.dangerBorder, color: colors.dangerText},
                ]}
              >
                {lockMessage}
              </Text>
            )}
            <Pressable
              style={[
                styles.unlockBtn,
                {backgroundColor: colors.primaryBtnBg},
                authenticating && {opacity: 0.7},
              ]}
              disabled={authenticating}
              onPress={() => void promptBiometricUnlock()}
            >
              {authenticating ? (
                <ActivityIndicator color={colors.primaryBtnText} />
              ) : (
                <>
                  <Fingerprint color={colors.primaryBtnText} size={18} />
                  <Text style={[styles.unlockBtnText, {color: colors.primaryBtnText}]}>
                    Unlock with Face ID / Fingerprint
                  </Text>
                </>
              )}
            </Pressable>
            <Pressable style={styles.signOutBtn} onPress={() => void handleEmergencySignOut()}>
              <LogOut color={colors.textSecondary} size={14} />
              <Text style={[styles.signOutText, {color: colors.textSecondary}]}>
                Sign Out &amp; Clear Staff Session
              </Text>
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
}

export default function RootLayout() {
  return (
    <AppErrorBoundary>
      <MobileThemeProvider>
        <MobileLanguageProvider>
          <OfflineSyncProvider>
            <RootNavigatorShell />
          </OfflineSyncProvider>
        </MobileLanguageProvider>
      </MobileThemeProvider>
    </AppErrorBoundary>
  );
}

const styles = StyleSheet.create({
  lockOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    zIndex: 999,
  },
  lockCard: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 18,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    gap: 12,
  },
  lockIcon: {
    width: 68,
    height: 68,
    borderRadius: 16,
    borderWidth: 1,
  },
  lockBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  lockBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  lockTitle: {
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
  },
  lockSub: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
  lockError: {
    fontSize: 12,
    fontWeight: '600',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    textAlign: 'center',
    width: '100%',
  },
  unlockBtn: {
    width: '100%',
    height: 48,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  unlockBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  signOutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
  },
  signOutText: {
    fontSize: 12,
    fontWeight: '600',
  },
});
