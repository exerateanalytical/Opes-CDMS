import {Tabs} from 'expo-router';
import {FileArchive, FileText, Home, ScanText, Users} from 'lucide-react-native';
import {useMobileI18n} from '../../src/lib/i18n';
import {useMobileTheme} from '../../src/theme';

export default function TabsLayout() {
  const {t} = useMobileI18n();
  const {colors} = useMobileTheme();

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.isDark ? colors.teal : colors.navy,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          backgroundColor: colors.card,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          height: 62,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: 10,
          fontWeight: '600',
        },
        headerStyle: {
          backgroundColor: colors.card,
        },
        headerTintColor: colors.textPrimary,
        headerTitleStyle: {
          fontWeight: '700',
          fontSize: 16,
        },
        headerShadowVisible: false,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'OPES CDMS',
          tabBarLabel: t('tab.home'),
          tabBarIcon: ({color, size}: {color: string; size: number}) => <Home color={color} size={size - 3} />,
        }}
      />
      <Tabs.Screen
        name="patients"
        options={{
          title: t('home.wardsTitle'),
          tabBarLabel: t('tab.wards'),
          tabBarIcon: ({color, size}: {color: string; size: number}) => <Users color={color} size={size - 3} />,
        }}
      />
      <Tabs.Screen
        name="scan"
        options={{
          title: t('tab.scan'),
          tabBarLabel: t('tab.scan'),
          tabBarIcon: ({color, size}: {color: string; size: number}) => <ScanText color={color} size={size - 3} />,
        }}
      />
      <Tabs.Screen
        name="forms"
        options={{
          title: t('home.formsTitle'),
          tabBarLabel: t('tab.forms'),
          tabBarIcon: ({color, size}: {color: string; size: number}) => <FileText color={color} size={size - 3} />,
        }}
      />
      <Tabs.Screen
        name="records"
        options={{
          title: t('home.recordsTitle'),
          tabBarLabel: t('tab.records'),
          tabBarIcon: ({color, size}: {color: string; size: number}) => <FileArchive color={color} size={size - 3} />,
        }}
      />
    </Tabs>
  );
}
