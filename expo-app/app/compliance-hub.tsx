import {useEffect, useState} from 'react';
import {ActivityIndicator, Pressable, StyleSheet, Text, View} from 'react-native';
import {useRouter} from 'expo-router';
import {ComplianceHubPanel} from '../src/components/ComplianceHubPanel';
import {getAuthToken} from '../src/lib/api';
import {useMobileTheme} from '../src/theme';

export default function ComplianceHubScreen() {
  const router = useRouter();
  const {colors} = useMobileTheme();
  const [token, setToken] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const t = await getAuthToken();
        setToken(t);
      } finally {
        setChecked(true);
      }
    })();
  }, []);

  if (!checked) {
    return (
      <View style={[styles.center, {backgroundColor: colors.surface}]}>
        <ActivityIndicator color={colors.teal} />
      </View>
    );
  }

  if (!token) {
    return (
      <View style={[styles.center, {backgroundColor: colors.surface}]}>
        <Text style={[styles.msg, {color: colors.textMuted}]}>
          Sign in to view Compliance &amp; Portability metrics.
        </Text>
        <Pressable
          style={[styles.signInBtn, {backgroundColor: colors.primaryBtnBg}]}
          onPress={() => router.replace('/(tabs)')}
        >
          <Text style={[styles.signInText, {color: colors.primaryBtnText}]}>Go to Staff Sign In</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={[styles.screen, {backgroundColor: colors.surface}]}>
      <ComplianceHubPanel token={token} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1},
  center: {flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14},
  msg: {fontSize: 13, textAlign: 'center'},
  signInBtn: {paddingHorizontal: 18, paddingVertical: 11, borderRadius: 10},
  signInText: {fontSize: 13, fontWeight: '700'},
});
