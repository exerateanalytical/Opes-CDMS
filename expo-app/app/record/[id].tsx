import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ActivityIndicator,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {useLocalSearchParams} from 'expo-router';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import Svg, {Path} from 'react-native-svg';
import {CheckCircle2, CloudOff, Edit3, Mic, PenTool, Printer, Send, Share2, Trash2} from 'lucide-react-native';
import {useOfflineSync} from '../../src/hooks/useAutoOfflineSync';
import {
  apiRequest,
  fetchAccountProfile,
  signAndFinalizeDocument,
  submitDocumentForReview,
  updateDocumentRecord,
} from '../../src/lib/api';
import {
  enqueueOfflineDocumentEdit,
  loadMobilePreferences,
  loadOfflineEditQueue,
  removeOfflineDocumentEdit,
} from '../../src/lib/offlineCache';
import {COLORS, useMobileTheme} from '../../src/theme';

const RECORD_PHRASE_MACROS = [
  'Reviewed at bedside; clinically stable.',
  'Discussed results & management plan with patient.',
  'Vitals within target range; continue monitoring.',
  'Follow-up labs ordered for morning rounds.',
];

interface DocumentDetail {
  id: number;
  uid: string;
  title: string;
  templateCode: string;
  departmentCode: string;
  patientName: string;
  patientMrn: string;
  patientDob: string;
  encounterNumber: string;
  status: string;
  verificationCode: string;
  formData: Record<string, unknown>;
  updatedAt: string;
}

function escapeHtml(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function renderFormattedValue(val: unknown) {
  if (val && typeof val === 'object' && !Array.isArray(val)) {
    const entries = Object.entries(val as Record<string, unknown>).filter(
      ([, v]) => v !== null && v !== undefined && String(v).trim() !== '',
    );
    if (entries.length === 0) return <Text style={styles.fieldVal}>—</Text>;
    return (
      <View style={styles.gridWrap}>
        {entries.map(([k, v]) => (
          <View key={k} style={styles.metricCell}>
            <Text style={styles.metricKey}>{k.toUpperCase()}</Text>
            <Text style={styles.metricVal}>{String(v)}</Text>
          </View>
        ))}
      </View>
    );
  }

  if (Array.isArray(val)) {
    if (val.length === 0) return <Text style={styles.fieldVal}>—</Text>;
    return (
      <View style={{gap: 6, marginTop: 4}}>
        {val.map((row, idx) => {
          if (row && typeof row === 'object') {
            const obj = row as Record<string, unknown>;
            const title = String(obj.test || obj.testName || obj.drug || obj.medication || `Item ${idx + 1}`);
            const value = String(obj.result || obj.dose || '');
            const extra = [obj.unit, obj.reference || obj.referenceRange, obj.route, obj.frequency, obj.notes]
              .filter((x) => Boolean(x && String(x).trim()))
              .join(' · ');
            const flag = String(obj.flag || '').toUpperCase();
            const isCrit = flag === 'CRITICAL';
            const isAbn = flag === 'HIGH' || flag === 'LOW';
            return (
              <View
                key={idx}
                style={[
                  styles.tableRowCard,
                  isCrit && {backgroundColor: '#FEF2F2', borderColor: '#FCA5A5'},
                  isAbn && {backgroundColor: '#FFFBEB', borderColor: '#FCD34D'},
                ]}
              >
                <View style={styles.rowBetween}>
                  <Text style={styles.tableRowTitle}>{title}</Text>
                  <View style={styles.rowGap}>
                    {value ? <Text style={styles.tableRowValue}>{value}</Text> : null}
                    {flag ? (
                      <Text
                        style={[
                          styles.flagBadge,
                          isCrit && {backgroundColor: '#B91C1C', color: COLORS.white, borderColor: '#B91C1C'},
                        ]}
                      >
                        {flag}
                      </Text>
                    ) : null}
                  </View>
                </View>
                {extra ? <Text style={styles.tableRowMeta}>{extra}</Text> : null}
              </View>
            );
          }
          return (
            <Text key={idx} style={styles.fieldVal}>
              • {String(row)}
            </Text>
          );
        })}
      </View>
    );
  }

  return <Text style={styles.fieldVal}>{String(val)}</Text>;
}

function buildSignatureSvgDataUrl(paths: string[]): string {
  const pathTags = paths
    .map((d) => `<path d="${d}" fill="none" stroke="#0F2942" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`)
    .join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="140" viewBox="0 0 320 140">${pathTags}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export default function RecordDetailScreen() {
  const {id} = useLocalSearchParams<{id: string}>();
  const {colors} = useMobileTheme();
  const {refreshCounts} = useOfflineSync();
  const [doc, setDoc] = useState<DocumentDetail | null>(null);
  const [paperSize, setPaperSize] = useState<'A4' | 'A5'>('A4');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Structured Multi-Field Native Editor + Offline Sync
  const [editing, setEditing] = useState(false);
  const [editableFields, setEditableFields] = useState<Record<string, string>>({});
  const [focusedFieldKey, setFocusedFieldKey] = useState<string | null>(null);
  const [hasPendingOfflineEdit, setHasPendingOfflineEdit] = useState(false);

  // Native Touch E-Signature Modal Section + Saved Reusable Signature
  const [signOpen, setSignOpen] = useState(false);
  const [savedSignatureUrl, setSavedSignatureUrl] = useState<string>('');
  const [sigPaths, setSigPaths] = useState<string[]>([]);
  const [currentPath, setCurrentPath] = useState<string>('');
  const [signingPin, setSigningPin] = useState('');
  const [scrollEnabled, setScrollEnabled] = useState(true);
  const currentPathRef = useRef('');

  const [busyAction, setBusyAction] = useState<'save' | 'review' | 'finalize' | 'sync' | null>(null);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (evt: {nativeEvent: {locationX: number; locationY: number}}) => {
          setScrollEnabled(false);
          const {locationX, locationY} = evt.nativeEvent;
          const start = `M ${locationX.toFixed(1)} ${locationY.toFixed(1)}`;
          currentPathRef.current = start;
          setCurrentPath(start);
        },
        onPanResponderMove: (evt: {nativeEvent: {locationX: number; locationY: number}}) => {
          const {locationX, locationY} = evt.nativeEvent;
          const next = `${currentPathRef.current} L ${locationX.toFixed(1)} ${locationY.toFixed(1)}`;
          currentPathRef.current = next;
          setCurrentPath(next);
        },
        onPanResponderRelease: () => {
          if (currentPathRef.current) {
            const finalized = currentPathRef.current;
            setSigPaths((prev) => [...prev, finalized]);
          }
          currentPathRef.current = '';
          setCurrentPath('');
          setScrollEnabled(true);
        },
        onPanResponderTerminate: () => {
          setScrollEnabled(true);
        },
      }),
    [],
  );

  const loadDoc = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const [res, queue] = await Promise.all([
        apiRequest<{document?: DocumentDetail}>(`/api/v1/documents/${encodeURIComponent(id)}`),
        loadOfflineEditQueue(),
      ]);
      const loaded = res.document ?? null;
      setDoc(loaded);
      setHasPendingOfflineEdit(queue.some((q) => q.docId === String(id)));

      const fd = loaded?.formData || {};
      const nextEditable: Record<string, string> = {};
      for (const [k, v] of Object.entries(fd)) {
        if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
          nextEditable[k] = String(v);
        }
      }
      if (!('clinical_notes' in nextEditable) && !('ocr_clinical_summary' in nextEditable)) {
        nextEditable['clinical_notes'] = '';
      }
      setEditableFields(nextEditable);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load ward record.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadDoc();
    void Promise.all([
      loadMobilePreferences(),
      fetchAccountProfile().catch(() => null),
    ]).then(([prefs, acct]) => {
      const sig = acct?.profile?.signatureDataUrl || prefs.savedSignatureSvg || '';
      if (sig) setSavedSignatureUrl(sig);
    });
  }, [loadDoc]);

  const handleSaveStructuredFields = async () => {
    if (!doc) return;
    setBusyAction('save');
    setStatusMessage(null);
    const mergedFormData: Record<string, unknown> = {
      ...doc.formData,
      ...editableFields,
    };
    try {
      await updateDocumentRecord(doc.id, mergedFormData, 'Structured fields updated via OPES Mobile');
      await removeOfflineDocumentEdit(String(doc.id));
      setHasPendingOfflineEdit(false);
      setEditing(false);
      setStatusMessage('Saved changes to opescdms.com.');
      await loadDoc();
    } catch {
      await enqueueOfflineDocumentEdit({
        docId: String(doc.id),
        formData: mergedFormData,
        changeSummary: 'Queued offline edit from OPES Mobile',
      });
      await refreshCounts();
      setHasPendingOfflineEdit(true);
      setEditing(false);
      setStatusMessage('Offline: saved edits to local queue. Auto-sync will upload when back online.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSyncOfflineEdit = async () => {
    if (!doc) return;
    setBusyAction('sync');
    try {
      const queue = await loadOfflineEditQueue();
      const pending = queue.find((q) => q.docId === String(doc.id));
      if (!pending) {
        setHasPendingOfflineEdit(false);
        return;
      }
      await updateDocumentRecord(doc.id, pending.formData, pending.changeSummary);
      await removeOfflineDocumentEdit(String(doc.id));
      setHasPendingOfflineEdit(false);
      setStatusMessage('Synced offline clinical edits to opescdms.com.');
      await loadDoc();
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Still offline — sync retry pending.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSubmitReview = async () => {
    if (!doc) return;
    setBusyAction('review');
    setStatusMessage(null);
    try {
      await submitDocumentForReview(doc.id);
      setStatusMessage('Submitted for physician review.');
      await loadDoc();
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Unable to submit for review.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirmSignAndFinalize = async (useSaved = false) => {
    if (!doc) return;
    const signatureDataUrl = useSaved ? savedSignatureUrl : buildSignatureSvgDataUrl(sigPaths);
    if (!useSaved && sigPaths.length === 0) {
      setStatusMessage('Draw your touch signature in the box above or tap "Use Saved Signature".');
      return;
    }
    if (useSaved && !savedSignatureUrl) {
      setStatusMessage('No saved signature yet. Save one in Clinician Profile first.');
      return;
    }
    setBusyAction('finalize');
    setStatusMessage(null);
    try {
      await signAndFinalizeDocument(doc.id, {
        signatureDataUrl,
        signingPin: signingPin.trim() || undefined,
      });
      setSignOpen(false);
      setSigPaths([]);
      setSigningPin('');
      setStatusMessage('Touch-signed & finalized with cryptographic integrity lock.');
      await loadDoc();
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Unable to finalize record.');
    } finally {
      setBusyAction(null);
    }
  };

  const buildHtml = () => {
    if (!doc) return '';
    const entries = Object.entries(doc.formData || {}).filter(
      ([, v]) => v !== null && v !== undefined && String(v).trim() !== '',
    );
    const rows = entries
      .map(
        ([k, v]) =>
          `<tr><th style="text-align:left;padding:6px;border:1px solid #cbd5e1;background:#f8fafc;">${escapeHtml(k.replace(/_/g, ' '))}</th><td style="padding:6px;border:1px solid #cbd5e1;">${escapeHtml(typeof v === 'object' ? JSON.stringify(v) : v)}</td></tr>`,
      )
      .join('');
    return `<!DOCTYPE html><html><head><meta charset="utf-8" /><style>@page{size:${paperSize};margin:14mm;}body{font-family:Arial,sans-serif;color:#0F2942;font-size:${paperSize === 'A5' ? '10pt' : '11pt'};}</style></head><body>
      <h2 style="margin:0 0 6px 0;border-bottom:2px solid #0F2942;padding-bottom:6px;">OPES CDMS · ${escapeHtml(doc.title)}</h2>
      <p><strong>UID:</strong> ${escapeHtml(doc.uid)} · <strong>Status:</strong> ${escapeHtml(doc.status)} · <strong>QR Verify:</strong> ${escapeHtml(doc.verificationCode)}<br/>
      <strong>Patient:</strong> ${escapeHtml(doc.patientName)} (${escapeHtml(doc.patientMrn)}) · <strong>Dept:</strong> ${escapeHtml(doc.departmentCode)}</p>
      <table style="width:100%;border-collapse:collapse;">${rows}</table>
    </body></html>`;
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={COLORS.navy} />
      </View>
    );
  }

  if (error || !doc) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>{error || 'Record not found.'}</Text>
      </View>
    );
  }

  const fieldEntries = Object.entries(doc.formData || {}).filter(
    ([, v]) => v !== null && v !== undefined && String(v).trim() !== '',
  );
  const isLocked = doc.status === 'FINALIZED' || doc.status === 'VOIDED';

  return (
    <ScrollView
      style={[styles.screen, {backgroundColor: colors.surface}]}
      contentContainerStyle={styles.content}
      scrollEnabled={scrollEnabled}
    >
      {statusMessage && (
        <View style={styles.noticeBox}>
          <Text style={styles.noticeText}>{statusMessage}</Text>
        </View>
      )}

      {hasPendingOfflineEdit && (
        <Pressable
          style={styles.offlineBanner}
          disabled={busyAction === 'sync'}
          onPress={() => void handleSyncOfflineEdit()}
        >
          <CloudOff color={COLORS.navy} size={16} />
          <Text style={styles.offlineText}>
            {busyAction === 'sync' ? 'Syncing offline edits…' : 'Offline edit queued · Tap to Sync Now'}
          </Text>
        </Pressable>
      )}

      <View style={styles.card}>
        <Text style={styles.eyebrow}>
          {doc.uid} · {doc.status}
        </Text>
        <Text style={styles.title}>{doc.title}</Text>
        <Text style={styles.meta}>
          {doc.patientName || 'Unassigned'} · MRN {doc.patientMrn || '—'} · QR {doc.verificationCode}
        </Text>

        {/* A4 / A5 Paper Selector + Print / Share */}
        <View style={styles.rowGap}>
          {(['A4', 'A5'] as const).map((sz) => (
            <Pressable
              key={sz}
              onPress={() => setPaperSize(sz)}
              style={[styles.paperBtn, paperSize === sz && styles.paperBtnActive]}
            >
              <Text style={[styles.paperBtnText, paperSize === sz && {color: COLORS.white}]}>
                {sz}
              </Text>
            </Pressable>
          ))}
          <Pressable
            style={[styles.primaryBtn, {flex: 1}]}
            onPress={() => void Print.printAsync({html: buildHtml()})}
          >
            <Printer color={COLORS.white} size={15} />
            <Text style={styles.primaryBtnText}>Print {paperSize}</Text>
          </Pressable>
          <Pressable
            style={styles.outlineBtn}
            onPress={async () => {
              const {uri} = await Print.printToFileAsync({html: buildHtml()});
              if (await Sharing.isAvailableAsync()) {
                await Sharing.shareAsync(uri, {mimeType: 'application/pdf'});
              }
            }}
          >
            <Share2 color={COLORS.navy} size={15} />
            <Text style={styles.outlineBtnText}>PDF</Text>
          </Pressable>
        </View>

        {/* Native Edit, Submit Review & Touch E-Sign Finalize */}
        {!isLocked && (
          <View style={styles.workflowRow}>
            <Pressable
              style={[styles.outlineBtn, {flex: 1, justifyContent: 'center'}]}
              onPress={() => {
                setEditing((v) => !v);
                setSignOpen(false);
              }}
            >
              <Edit3 color={COLORS.navy} size={14} />
              <Text style={styles.outlineBtnText}>{editing ? 'Cancel' : 'Edit Fields'}</Text>
            </Pressable>
            <Pressable
              disabled={busyAction !== null}
              style={[styles.outlineBtn, {flex: 1, justifyContent: 'center'}]}
              onPress={() => void handleSubmitReview()}
            >
              <Send color={COLORS.navy} size={14} />
              <Text style={styles.outlineBtnText}>
                {busyAction === 'review' ? 'Sending...' : 'Review'}
              </Text>
            </Pressable>
            <Pressable
              disabled={busyAction !== null}
              style={[styles.primaryBtn, {flex: 1}]}
              onPress={() => {
                setSignOpen((v) => !v);
                setEditing(false);
              }}
            >
              <PenTool color={COLORS.white} size={14} />
              <Text style={styles.primaryBtnText}>E-Sign</Text>
            </Pressable>
          </View>
        )}
      </View>

      {/* Native Touch E-Signature Canvas */}
      {signOpen && !isLocked && (
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.eyebrow}>TOUCH E-SIGNATURE &amp; FINALIZE</Text>
            <Pressable
              onPress={() => {
                setSigPaths([]);
                setCurrentPath('');
              }}
              style={styles.clearBtn}
            >
              <Trash2 color={COLORS.navy} size={13} />
              <Text style={styles.clearText}>Clear</Text>
            </Pressable>
          </View>
          <View style={styles.sigPad} {...panResponder.panHandlers}>
            <Svg width="100%" height={140}>
              {sigPaths.map((d, i) => (
                <Path
                  key={i}
                  d={d}
                  stroke={COLORS.navy}
                  strokeWidth={2.5}
                  fill="none"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ))}
              {currentPath ? (
                <Path
                  d={currentPath}
                  stroke={COLORS.navy}
                  strokeWidth={2.5}
                  fill="none"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ) : null}
            </Svg>
            {sigPaths.length === 0 && !currentPath && (
              <Text style={styles.sigPlaceholder}>Sign here with finger or stylus</Text>
            )}
          </View>
          <TextInput
            value={signingPin}
            onChangeText={setSigningPin}
            placeholder="Optional 4–6 digit Signing PIN (if required by role)"
            keyboardType="number-pad"
            secureTextEntry
            maxLength={6}
            style={styles.input}
          />
          {savedSignatureUrl ? (
            <Pressable
              disabled={busyAction === 'finalize'}
              style={[styles.outlineBtn, {justifyContent: 'center', borderColor: colors.teal}]}
              onPress={() => void handleConfirmSignAndFinalize(true)}
            >
              <CheckCircle2 color={colors.teal} size={15} />
              <Text style={[styles.outlineBtnText, {color: colors.teal}]}>
                1-Tap Sign &amp; Finalize with Saved Signature
              </Text>
            </Pressable>
          ) : null}
          <Pressable
            disabled={busyAction === 'finalize'}
            style={styles.primaryBtn}
            onPress={() => void handleConfirmSignAndFinalize(false)}
          >
            <CheckCircle2 color={COLORS.white} size={16} />
            <Text style={styles.primaryBtnText}>
              {busyAction === 'finalize' ? 'Finalizing…' : 'Confirm Drawn Signature & Finalize'}
            </Text>
          </Pressable>
        </View>
      )}

      {/* Structured Multi-Field Editor */}
      {editing && !isLocked && (
        <View style={styles.card}>
          <Text style={styles.eyebrow}>EDIT CLINICAL FORM FIELDS ({Object.keys(editableFields).length})</Text>
          <View style={styles.rowGap}>
            <Mic color={colors.teal} size={14} />
            <Text style={styles.meta}>Tap a clinical phrase or use keyboard microphone dictation:</Text>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap: 6}}>
            {RECORD_PHRASE_MACROS.map((phrase) => (
              <Pressable
                key={phrase}
                style={styles.outlineBtn}
                onPress={() => {
                  const targetKey =
                    focusedFieldKey ||
                    Object.keys(editableFields).find((k) => /note|summary|plan/i.test(k)) ||
                    Object.keys(editableFields)[0] ||
                    'clinical_notes';
                  setEditableFields((prev) => {
                    const cur = (prev[targetKey] || '').trim();
                    return {...prev, [targetKey]: cur ? `${cur} ${phrase}` : phrase};
                  });
                }}
              >
                <Text style={styles.outlineBtnText}>+ {phrase}</Text>
              </Pressable>
            ))}
          </ScrollView>
          {Object.entries(editableFields).map(([k, val]) => {
            const isLong = val.length > 60 || /note|summary|plan|recommend|history/i.test(k);
            return (
              <View key={k} style={{gap: 4}}>
                <Text style={styles.fieldKey}>{k.replace(/_/g, ' ')}</Text>
                <TextInput
                  value={val}
                  onFocus={() => setFocusedFieldKey(k)}
                  onChangeText={(next: string) => setEditableFields((prev) => ({...prev, [k]: next}))}
                  multiline={isLong}
                  style={isLong ? styles.textArea : styles.input}
                />
              </View>
            );
          })}
          <Pressable
            disabled={busyAction === 'save'}
            style={styles.primaryBtn}
            onPress={() => void handleSaveStructuredFields()}
          >
            <Text style={styles.primaryBtnText}>
              {busyAction === 'save' ? 'Saving...' : 'Save Clinical Updates (Offline-Safe)'}
            </Text>
          </Pressable>
        </View>
      )}

      <View style={styles.card}>
        <Text style={styles.eyebrow}>RECORDED CLINICAL FIELDS ({fieldEntries.length})</Text>
        {fieldEntries.map(([key, val]) => (
          <View key={key} style={styles.fieldRow}>
            <Text style={styles.fieldKey}>{key.replace(/_/g, ' ')}</Text>
            {renderFormattedValue(val)}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: COLORS.surface},
  content: {padding: 16, gap: 12, paddingBottom: 36},
  center: {flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24},
  noticeBox: {
    backgroundColor: COLORS.white,
    borderWidth: 1.5,
    borderColor: COLORS.navy,
    borderRadius: 10,
    padding: 12,
  },
  noticeText: {fontSize: 12, fontWeight: '700', color: COLORS.navy},
  offlineBanner: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#D97706',
    borderRadius: 10,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  offlineText: {fontSize: 12, fontWeight: '700', color: COLORS.navy, flex: 1},
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    gap: 10,
  },
  eyebrow: {fontSize: 10, fontFamily: 'monospace', fontWeight: '700', color: COLORS.textMuted},
  title: {fontSize: 17, fontWeight: '800', color: COLORS.navy},
  meta: {fontSize: 12, color: COLORS.textSecondary},
  rowGap: {flexDirection: 'row', gap: 8, alignItems: 'center', paddingTop: 4},
  workflowRow: {flexDirection: 'row', gap: 8, borderTopWidth: 1, borderTopColor: COLORS.border, paddingTop: 10},
  rowBetween: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8},
  paperBtn: {
    height: 42,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  paperBtnActive: {backgroundColor: COLORS.navy, borderColor: COLORS.navy},
  paperBtnText: {fontSize: 12, fontWeight: '700', color: COLORS.navy},
  primaryBtn: {
    height: 42,
    borderRadius: 8,
    backgroundColor: COLORS.navy,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  primaryBtnText: {color: COLORS.white, fontWeight: '700', fontSize: 12},
  outlineBtn: {
    height: 42,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  outlineBtnText: {color: COLORS.navy, fontWeight: '600', fontSize: 12},
  input: {
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: 8,
    paddingHorizontal: 10,
    height: 42,
    fontSize: 13,
    color: COLORS.navy,
    backgroundColor: COLORS.white,
  },
  textArea: {
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: 10,
    padding: 10,
    minHeight: 84,
    textAlignVertical: 'top',
    fontSize: 13,
    color: COLORS.navy,
  },
  sigPad: {
    height: 140,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: COLORS.navy,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    overflow: 'hidden',
    justifyContent: 'center',
  },
  sigPlaceholder: {
    position: 'absolute',
    alignSelf: 'center',
    fontSize: 12,
    color: COLORS.textMuted,
    pointerEvents: 'none',
  },
  clearBtn: {flexDirection: 'row', alignItems: 'center', gap: 4, padding: 4},
  clearText: {fontSize: 11, fontWeight: '700', color: COLORS.navy},
  fieldRow: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 8,
    gap: 4,
  },
  fieldKey: {fontSize: 11, fontWeight: '700', textTransform: 'uppercase', color: COLORS.textMuted},
  fieldVal: {fontSize: 13, color: COLORS.navy, lineHeight: 19},
  gridWrap: {flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2},
  metricCell: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 10,
    paddingVertical: 6,
    minWidth: 82,
  },
  metricKey: {fontSize: 9, fontFamily: 'monospace', fontWeight: '700', color: COLORS.textMuted},
  metricVal: {fontSize: 13, fontWeight: '700', color: COLORS.navy, marginTop: 1},
  tableRowCard: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    backgroundColor: COLORS.surface,
    padding: 10,
    gap: 3,
  },
  tableRowTitle: {fontSize: 13, fontWeight: '700', color: COLORS.navy, flex: 1},
  tableRowValue: {fontSize: 13, fontWeight: '800', color: COLORS.navy},
  tableRowMeta: {fontSize: 11, color: COLORS.textSecondary},
  flagBadge: {
    fontSize: 10,
    fontFamily: 'monospace',
    fontWeight: '700',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    color: COLORS.navy,
  },
  errorText: {fontSize: 13, color: COLORS.navy, fontWeight: '600'},
});
