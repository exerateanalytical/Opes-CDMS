import {Platform} from 'react-native';
import Constants from 'expo-constants';
import {getAuthToken, registerPushToken} from './api';

export function resolveNotificationRoute(data: Record<string, unknown> | undefined | null): string | null {
  if (!data) return null;
  const docId = data.documentId ?? data.docId;
  if (docId !== undefined && docId !== null && String(docId).trim()) {
    return `/record/${encodeURIComponent(String(docId))}`;
  }
  const mrn = data.patientMrn ?? data.mrn;
  if (typeof mrn === 'string' && mrn.trim()) {
    return `/patient/${encodeURIComponent(mrn.trim())}`;
  }
  const kind = String(data.kind || data.screen || '').toUpperCase();
  if (kind.includes('WARD') || kind.includes('SBAR') || kind.includes('EMAR') || kind.includes('TRIAGE') || kind.includes('CPOE')) {
    return '/ward-ops';
  }
  if (kind.includes('BILL') || kind.includes('CLAIM') || kind.includes('RCM')) {
    return '/billing';
  }
  return '/inbox';
}

export function resolveUniversalLinkRoute(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    const pathname = parsed.pathname.replace(/\/+$/, '');
    const recordMatch = pathname.match(/^\/(?:records|documents)\/([^/]+)$/i);
    if (recordMatch?.[1]) {
      return `/record/${encodeURIComponent(recordMatch[1])}`;
    }
    const patientMatch = pathname.match(/^\/patients\/([^/]+)$/i);
    if (patientMatch?.[1]) {
      return `/patient/${encodeURIComponent(patientMatch[1])}`;
    }
    const formMatch = pathname.match(/^\/forms\/([^/]+)$/i);
    if (formMatch?.[1]) {
      return `/form/${encodeURIComponent(formMatch[1])}`;
    }
    if (/^\/verify/i.test(pathname)) {
      return '/verify';
    }
    if (/^\/(ward-ops|wards|inpatient)/i.test(pathname)) {
      return '/ward-ops';
    }
    if (/^\/(billing|rcm)/i.test(pathname)) {
      return '/billing';
    }
    return null;
  } catch {
    return null;
  }
}

export async function registerForHospitalPushNotifications(): Promise<{
  registered: boolean;
  token?: string;
  reason?: string;
}> {
  try {
    const authToken = await getAuthToken();
    if (!authToken) return {registered: false, reason: 'Not signed in'};

    const Notifications = await import('expo-notifications');
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
      }),
    });

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('critical-alerts', {
        name: 'Critical Clinical Alerts',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#0F2942',
      });
    }

    const perms = await Notifications.getPermissionsAsync();
    let finalStatus = perms.status;
    if (finalStatus !== 'granted') {
      const req = await Notifications.requestPermissionsAsync();
      finalStatus = req.status;
    }
    if (finalStatus !== 'granted') {
      return {registered: false, reason: 'Notification permission declined'};
    }

    const projectId =
      (Constants.expoConfig?.extra?.eas as {projectId?: string} | undefined)?.projectId ||
      'opes-cdms-production';
    const tokenRes = await Notifications.getExpoPushTokenAsync({projectId});
    const expoPushToken = tokenRes.data;
    if (!expoPushToken) return {registered: false, reason: 'No Expo push token'};

    const platform = Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'unknown';
    await registerPushToken(expoPushToken, platform);
    return {registered: true, token: expoPushToken};
  } catch (err) {
    return {
      registered: false,
      reason: err instanceof Error ? err.message : 'Push registration unavailable',
    };
  }
}
