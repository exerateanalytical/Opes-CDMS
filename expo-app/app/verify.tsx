import {useState} from 'react';
import {ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View} from 'react-native';
import {useRouter} from 'expo-router';
import {CameraView, useCameraPermissions} from 'expo-camera';
import {AlertTriangle, CheckCircle2, RefreshCw, ScanText, ShieldCheck, User} from 'lucide-react-native';
import {API_BASE_URL} from '../src/lib/api';
import {useMobileTheme} from '../src/theme';

interface ParsedVerifyResult {
  authentic: boolean;
  kind: 'DOCUMENT_RECORD' | 'CERTIFICATE_OF_DESTRUCTION' | 'NOT_FOUND';
  uid?: string;
  title?: string;
  status?: string;
  departmentCode?: string;
  contentHash?: string;
  message?: string;
}

type ScanMode = 'document' | 'wristband';

function extractMrnFromWristband(raw: string): string {
  const trimmed = raw.trim();
  const mrnMatch = trimmed.match(/\b(MRN[-_A-Z0-9]+|PT[-_A-Z0-9]+|OHN-\d{4}-[A-Z0-9]+)\b/i);
  if (mrnMatch) return mrnMatch[1].toUpperCase();
  try {
    const parsed = JSON.parse(trimmed) as {mrn?: string; patientMrn?: string};
    if (parsed.mrn) return String(parsed.mrn).trim().toUpperCase();
    if (parsed.patientMrn) return String(parsed.patientMrn).trim().toUpperCase();
  } catch {
    // plain text barcode
  }
  return trimmed.split(/[|\s,/]+/)[0]?.toUpperCase() || '';
}

export default function VerifyQrScreen() {
  const router = useRouter();
  const {colors} = useMobileTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const [mode, setMode] = useState<ScanMode>('document');
  const [scannedCode, setScannedCode] = useState<string | null>(null);
  const [wristbandMrn, setWristbandMrn] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [result, setResult] = useState<ParsedVerifyResult | null>(null);

  const verifyCode = async (raw: string) => {
    if (mode === 'wristband') {
      const mrn = extractMrnFromWristband(raw);
      if (!mrn) return;
      setWristbandMrn(mrn);
      setScannedCode(mrn);
      return;
    }

    const match = raw.match(/\b(MCV-[A-Z0-9-]+|COD-[A-Z0-9-]+|DOC-\d{4}-[A-Z0-9]+)\b/i);
    const clean = (match?.[1] || raw.split('/').pop()?.split('?')[0] || raw).trim().toUpperCase();
    if (!clean) return;

    setScannedCode(clean);
    setVerifying(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/verify/${encodeURIComponent(clean)}`);
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        verificationType?: string;
        verification?: {
          uid?: string;
          title?: string;
          status?: string;
          departmentCode?: string;
          contentHash?: string;
          verified?: boolean;
        };
        certificate?: {
          certificateCode?: string;
          recordTitle?: string;
          status?: string;
          sha256Hash?: string;
        };
      };

      if (!res.ok) {
        setResult({
          authentic: false,
          kind: 'NOT_FOUND',
          message: data.error || 'Verification code not found in hospital registry.',
        });
      } else if (data.verificationType === 'CERTIFICATE_OF_DESTRUCTION' && data.certificate) {
        setResult({
          authentic: true,
          kind: 'CERTIFICATE_OF_DESTRUCTION',
          uid: data.certificate.certificateCode,
          title: data.certificate.recordTitle || 'Certificate of Destruction',
          status: data.certificate.status || 'EXECUTED',
          contentHash: data.certificate.sha256Hash,
        });
      } else if (data.verification) {
        setResult({
          authentic: data.verification.verified !== false,
          kind: 'DOCUMENT_RECORD',
          uid: data.verification.uid,
          title: data.verification.title,
          status: data.verification.status,
          departmentCode: data.verification.departmentCode,
          contentHash: data.verification.contentHash,
        });
      } else {
        setResult({
          authentic: false,
          kind: 'NOT_FOUND',
          message: 'Unexpected verification response from server.',
        });
      }
    } catch {
      setResult({
        authentic: false,
        kind: 'NOT_FOUND',
        message: 'Unable to reach opescdms.com verification server.',
      });
    } finally {
      setVerifying(false);
    }
  };

  const resetScanner = () => {
    setScannedCode(null);
    setWristbandMrn(null);
    setManualCode('');
    setResult(null);
  };

  if (!permission) {
    return (
      <View style={[styles.center, {backgroundColor: colors.surface}]}>
        <ActivityIndicator color={colors.textPrimary} />
      </View>
    );
  }

  return (
    <View style={[styles.container, {backgroundColor: colors.surface}]}>
      {/* Mode Switcher */}
      <View style={[styles.modeBar, {backgroundColor: colors.card, borderBottomColor: colors.border}]}>
        <Pressable
          onPress={() => {
            setMode('document');
            resetScanner();
          }}
          style={[
            styles.modeBtn,
            {borderColor: colors.borderStrong, backgroundColor: colors.card},
            mode === 'document' && {backgroundColor: colors.primaryBtnBg, borderColor: colors.primaryBtnBg},
          ]}
        >
          <Text style={[styles.modeText, {color: mode === 'document' ? colors.primaryBtnText : colors.textPrimary}]}>
            Verify Document QR
          </Text>
        </Pressable>
        <Pressable
          onPress={() => {
            setMode('wristband');
            resetScanner();
          }}
          style={[
            styles.modeBtn,
            {borderColor: colors.borderStrong, backgroundColor: colors.card},
            mode === 'wristband' && {backgroundColor: colors.primaryBtnBg, borderColor: colors.primaryBtnBg},
          ]}
        >
          <Text style={[styles.modeText, {color: mode === 'wristband' ? colors.primaryBtnText : colors.textPrimary}]}>
            Patient Wristband
          </Text>
        </Pressable>
      </View>

      {!scannedCode ? (
        <View style={{flex: 1}}>
          {permission.granted ? (
            <View style={styles.cameraWrap}>
              <CameraView
                style={StyleSheet.absoluteFillObject}
                barcodeScannerSettings={{
                  barcodeTypes:
                    mode === 'wristband'
                      ? ['qr', 'code128', 'code39', 'ean13', 'pdf417']
                      : ['qr'],
                }}
                onBarcodeScanned={(ev: {data?: string}) => {
                  if (!scannedCode && ev.data) {
                    void verifyCode(ev.data);
                  }
                }}
              />
              <View style={styles.reticle} />
              <Text style={styles.hint}>
                {mode === 'wristband'
                  ? 'Scan patient wristband barcode or bedside QR card'
                  : 'Align printed OPES CDMS QR code inside frame'}
              </Text>
            </View>
          ) : (
            <View style={styles.center}>
              <ShieldCheck color={colors.textPrimary} size={38} />
              <Text style={[styles.title, {color: colors.textPrimary}]}>Camera Permission Needed</Text>
              <Text style={[styles.sub, {color: colors.textSecondary}]}>
                Grant camera access or enter a code / MRN manually below.
              </Text>
              <Pressable style={[styles.btn, {backgroundColor: colors.primaryBtnBg}]} onPress={() => void requestPermission()}>
                <Text style={[styles.btnText, {color: colors.primaryBtnText}]}>Grant Camera Access</Text>
              </Pressable>
            </View>
          )}

          <View style={[styles.manualBar, {backgroundColor: colors.card, borderTopColor: colors.border}]}>
            <TextInput
              value={manualCode}
              onChangeText={setManualCode}
              placeholder={mode === 'wristband' ? 'Enter Patient MRN (e.g. MRN-10042)' : 'Enter MCV-... / DOC-... code'}
              placeholderTextColor={colors.textMuted}
              autoCapitalize="characters"
              style={[
                styles.manualInput,
                {borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white},
              ]}
            />
            <Pressable
              style={[styles.manualBtn, {backgroundColor: colors.primaryBtnBg}]}
              onPress={() => {
                if (manualCode.trim()) void verifyCode(manualCode.trim());
              }}
            >
              <Text style={[styles.btnText, {color: colors.primaryBtnText}]}>{mode === 'wristband' ? 'Lookup' : 'Verify'}</Text>
            </Pressable>
          </View>
        </View>
      ) : wristbandMrn ? (
        <View style={styles.resultWrap}>
          <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
            <User color={colors.textPrimary} size={40} />
            <Text style={[styles.title, {color: colors.textPrimary}]}>Patient Wristband Identified</Text>
            <Text style={[styles.mono, {color: colors.textPrimary}]}>MRN: {wristbandMrn}</Text>
            <Pressable
              style={[styles.btn, {backgroundColor: colors.primaryBtnBg, width: '100%', justifyContent: 'center'}]}
              onPress={() => router.push(`/patient/${encodeURIComponent(wristbandMrn)}`)}
            >
              <User color={colors.primaryBtnText} size={16} />
              <Text style={[styles.btnText, {color: colors.primaryBtnText}]}>Open Patient Chart &amp; NEWS2</Text>
            </Pressable>
            <Pressable
              style={[styles.outlineBtn, {borderColor: colors.borderStrong, width: '100%', justifyContent: 'center'}]}
              onPress={() =>
                router.push({
                  pathname: '/(tabs)/scan',
                  params: {patientMrn: wristbandMrn},
                })
              }
            >
              <ScanText color={colors.textPrimary} size={16} />
              <Text style={[styles.outlineBtnText, {color: colors.textPrimary}]}>Scan Lab / Result to Patient</Text>
            </Pressable>
            <Pressable style={styles.linkBtn} onPress={resetScanner}>
              <Text style={[styles.linkText, {color: colors.textSecondary}]}>Scan Another Wristband</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={styles.resultWrap}>
          {verifying ? (
            <ActivityIndicator size="large" color={colors.textPrimary} />
          ) : (
            <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
              {result?.authentic ? (
                <CheckCircle2 color={colors.successText} size={40} />
              ) : (
                <AlertTriangle color={colors.dangerText} size={40} />
              )}
              <Text style={[styles.title, {color: colors.textPrimary}]}>
                {result?.authentic
                  ? result.kind === 'CERTIFICATE_OF_DESTRUCTION'
                    ? 'Valid Certificate of Destruction'
                    : 'Authentic OPES CDMS Document'
                  : 'Verification Not Found'}
              </Text>
              <Text style={[styles.mono, {color: colors.textPrimary}]}>Code: {scannedCode}</Text>
              {result?.title && <Text style={[styles.sub, {color: colors.textSecondary}]}>{result.title}</Text>}
              {result?.uid && (
                <Text style={[styles.mono, {color: colors.textPrimary}]}>
                  UID: {result.uid} · {result.status}
                  {result.departmentCode ? ` · ${result.departmentCode}` : ''}
                </Text>
              )}
              {result?.contentHash && (
                <Text style={[styles.hashText, {color: colors.textMuted}]}>SHA-256: {result.contentHash.slice(0, 24)}…</Text>
              )}
              {result?.message && <Text style={[styles.sub, {color: colors.textSecondary}]}>{result.message}</Text>}
              <Pressable style={[styles.btn, {backgroundColor: colors.primaryBtnBg}]} onPress={resetScanner}>
                <RefreshCw color={colors.primaryBtnText} size={16} />
                <Text style={[styles.btnText, {color: colors.primaryBtnText}]}>Verify Another Code</Text>
              </Pressable>
            </View>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1},
  modeBar: {
    flexDirection: 'row',
    gap: 8,
    padding: 10,
    borderBottomWidth: 1,
  },
  modeBtn: {
    flex: 1,
    height: 38,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeText: {fontSize: 12, fontWeight: '700'},
  center: {flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12},
  cameraWrap: {flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#000'},
  reticle: {
    width: 230,
    height: 230,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    borderRadius: 16,
  },
  hint: {
    position: 'absolute',
    bottom: 24,
    color: '#FFFFFF',
    backgroundColor: 'rgba(15,41,66,0.85)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    fontSize: 12,
    fontWeight: '600',
  },
  manualBar: {
    flexDirection: 'row',
    gap: 8,
    padding: 12,
    borderTopWidth: 1,
  },
  manualInput: {
    flex: 1,
    height: 44,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 13,
    fontFamily: 'monospace',
  },
  manualBtn: {
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resultWrap: {flex: 1, padding: 20, justifyContent: 'center'},
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 20,
    alignItems: 'center',
    gap: 10,
  },
  title: {fontSize: 17, fontWeight: '800', textAlign: 'center'},
  sub: {fontSize: 13, textAlign: 'center'},
  mono: {fontSize: 12, fontFamily: 'monospace'},
  hashText: {fontSize: 11, fontFamily: 'monospace'},
  btn: {
    marginTop: 4,
    height: 46,
    paddingHorizontal: 18,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  btnText: {fontWeight: '700', fontSize: 13},
  outlineBtn: {
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  outlineBtnText: {fontWeight: '700', fontSize: 13},
  linkBtn: {paddingVertical: 8},
  linkText: {fontSize: 12, fontWeight: '600'},
});
