import {useEffect, useState} from 'react';
import {ActivityIndicator, StyleSheet, Text, View} from 'react-native';
import {ComplianceHubPanel} from '../src/components/ComplianceHubPanel';
import {getAuthToken} from '../src/lib/api';
import {useMobileTheme} from '../src/theme';

export default function ComplianceHubScreen() {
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
  center: {flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24},
  msg: {fontSize: 13, textAlign: 'center'},
});
