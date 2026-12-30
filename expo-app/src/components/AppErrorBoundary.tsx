import {Component, type ErrorInfo, type ReactNode} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import {AlertTriangle, RefreshCw} from 'lucide-react-native';
import {COLORS} from '../theme';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorCode: string;
  message: string;
}

export class AppErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    errorCode: '',
    message: '',
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorCode: `ERR-${Date.now().toString(36).toUpperCase().slice(-6)}`,
      message: error?.message || 'An unexpected mobile rendering error occurred.',
    };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Error captured cleanly in state for clinician recovery
  }

  handleReset = () => {
    this.setState({hasError: false, errorCode: '', message: ''});
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <View style={styles.screen}>
        <View style={styles.card}>
          <View style={styles.iconWrap}>
            <AlertTriangle color="#B91C1C" size={28} />
          </View>
          <Text style={styles.eyebrow}>CLINICAL SESSION RECOVERY · {this.state.errorCode}</Text>
          <Text style={styles.title}>OPES CDMS Encountered an Error</Text>
          <Text style={styles.body}>
            Your saved records and offline drafts remain safe on this device. Tap below to reload the workspace.
          </Text>
          <View style={styles.detailBox}>
            <Text style={styles.detailText} numberOfLines={3}>
              {this.state.message}
            </Text>
          </View>
          <Pressable style={styles.btn} onPress={this.handleReset}>
            <RefreshCw color={COLORS.white} size={16} />
            <Text style={styles.btnText}>Reload Clinical Workspace</Text>
          </Pressable>
        </View>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: COLORS.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 22,
    alignItems: 'center',
    gap: 10,
  },
  iconWrap: {
    width: 54,
    height: 54,
    borderRadius: 14,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: {
    fontSize: 10,
    fontFamily: 'monospace',
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.navy,
    textAlign: 'center',
  },
  body: {
    fontSize: 13,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 19,
  },
  detailBox: {
    width: '100%',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    padding: 10,
  },
  detailText: {
    fontSize: 11,
    fontFamily: 'monospace',
    color: COLORS.textSecondary,
  },
  btn: {
    width: '100%',
    height: 46,
    borderRadius: 10,
    backgroundColor: COLORS.navy,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  btnText: {
    color: COLORS.white,
    fontSize: 13,
    fontWeight: '700',
  },
});
