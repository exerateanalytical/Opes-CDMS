import type {ConfigContext, ExpoConfig} from 'expo/config';

declare const process: {env: Record<string, string | undefined>};

const API_BASE_URL = (process.env.EXPO_PUBLIC_API_URL || 'https://opescdms.com').replace(/\/+$/, '');
const EAS_PROJECT_ID = process.env.EXPO_PUBLIC_EAS_PROJECT_ID || '';
const HAS_VALID_EAS_PROJECT_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(EAS_PROJECT_ID);

export default ({config}: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'OPES CDMS',
  slug: 'opes-cdms',
  scheme: 'opescdms',
  version: '1.1.0',
  orientation: 'default',
  userInterfaceStyle: 'automatic',
  backgroundColor: '#FFFFFF',
  primaryColor: '#0F2942',
  icon: './assets/icon.png',
  splash: {
    image: './assets/splash-icon.png',
    resizeMode: 'contain',
    backgroundColor: '#FFFFFF',
  },
  runtimeVersion: {
    policy: 'appVersion',
  },
  updates: {
    enabled: HAS_VALID_EAS_PROJECT_ID,
    checkAutomatically: 'ON_LOAD',
    fallbackToCacheTimeout: 0,
    ...(HAS_VALID_EAS_PROJECT_ID ? {url: `https://u.expo.dev/${EAS_PROJECT_ID}`} : {}),
  },
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'com.opescdms.app',
    buildNumber: '1',
    associatedDomains: ['applinks:opescdms.com', 'applinks:www.opescdms.com'],
    infoPlist: {
      NSCameraUsageDescription:
        'OPES CDMS uses the camera to scan paper lab results, health documents for OCR-to-ward conversion, and verify printed clinical QR codes.',
      NSPhotoLibraryUsageDescription:
        'OPES CDMS accesses your photo library so clinicians can select existing lab/results images for OCR extraction and ward filing.',
      NSFaceIDUsageDescription:
        'OPES CDMS uses Face ID to protect patient charts and unlock your hospital workspace securely.',
      ITSAppUsesNonExemptEncryption: false,
    },
  },
  android: {
    package: 'com.opescdms.app',
    versionCode: 1,
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-icon.png',
      backgroundColor: '#0F2942',
      monochromeImage: './assets/adaptive-icon.png',
    },
    intentFilters: [
      {
        action: 'VIEW',
        autoVerify: true,
        data: [
          {scheme: 'https', host: 'opescdms.com', pathPrefix: '/records'},
          {scheme: 'https', host: 'opescdms.com', pathPrefix: '/documents'},
          {scheme: 'https', host: 'opescdms.com', pathPrefix: '/patients'},
          {scheme: 'https', host: 'opescdms.com', pathPrefix: '/forms'},
          {scheme: 'https', host: 'opescdms.com', pathPrefix: '/verify'},
          {scheme: 'https', host: 'opescdms.com', pathPrefix: '/ward-ops'},
          {scheme: 'https', host: 'opescdms.com', pathPrefix: '/billing'},
          {scheme: 'https', host: 'www.opescdms.com', pathPrefix: '/records'},
          {scheme: 'https', host: 'www.opescdms.com', pathPrefix: '/verify'},
        ],
        category: ['BROWSABLE', 'DEFAULT'],
      },
    ],
    permissions: [
      'android.permission.CAMERA',
      'android.permission.INTERNET',
      'android.permission.POST_NOTIFICATIONS',
      'android.permission.USE_BIOMETRIC',
    ],
  },
  web: {
    bundler: 'metro',
    favicon: './assets/favicon.png',
  },
  plugins: [
    'expo-router',
    [
      'expo-splash-screen',
      {
        backgroundColor: '#FFFFFF',
        image: './assets/splash-icon.png',
        imageWidth: 220,
        resizeMode: 'contain',
      },
    ],
    [
      'expo-camera',
      {
        cameraPermission:
          'Allow OPES CDMS to scan paper health records, lab results (OCR), and QR verification codes.',
      },
    ],
    [
      'expo-image-picker',
      {
        photosPermission:
          'Allow OPES CDMS to import clinical result photos for OCR-to-ward filing.',
      },
    ],
    'expo-document-picker',
    'expo-secure-store',
    [
      'expo-notifications',
      {
        icon: './assets/icon.png',
        color: '#0F2942',
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
  },
  extra: {
    apiBaseUrl: API_BASE_URL,
    otaChannel: process.env.EAS_BUILD_PROFILE || 'production',
    ...(HAS_VALID_EAS_PROJECT_ID ? {eas: {projectId: EAS_PROJECT_ID}} : {}),
  },
});
