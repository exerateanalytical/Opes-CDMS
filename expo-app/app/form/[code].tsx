import {useCallback, useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import {useLocalSearchParams, useRouter} from 'expo-router';
import {CloudOff, ExternalLink, Mic, Save} from 'lucide-react-native';
import {useOfflineSync} from '../../src/hooks/useAutoOfflineSync';
import {
  API_BASE_URL,
  createDocumentRecord,
  fetchTemplateDetail,
  type MobileTemplateDetail,
  type MobileTemplateField,
} from '../../src/lib/api';
import {
  enqueueOfflineNewForm,
  loadCachedTemplateSchema,
  saveCachedTemplateSchema,
} from '../../src/lib/offlineCache';
import {useMobileTheme} from '../../src/theme';

const CLINICAL_PHRASE_MACROS = [
  'Patient alert & oriented x3, vitals stable.',
  'Afebrile; lungs clear to auscultation bilaterally.',
  'Abdomen soft, non-tender, normal bowel sounds.',
  'Continue current regimen; review labs in 12h.',
  'Consent explained & obtained from patient/next of kin.',
];

export default function NativeOfflineFormScreen() {
  const params = useLocalSearchParams<{
    code: string;
    patientName?: string;
    patientMrn?: string;
    patientDob?: string;
  }>();
  const router = useRouter();
  const {colors} = useMobileTheme();
  const {refreshCounts} = useOfflineSync();

  const code = decodeURIComponent(String(params.code || ''));
  const [template, setTemplate] = useState<MobileTemplateDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [offlineMode, setOfflineMode] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [patientName, setPatientName] = useState(String(params.patientName || ''));
  const [patientMrn, setPatientMrn] = useState(String(params.patientMrn || ''));
  const [patientDob, setPatientDob] = useState(String(params.patientDob || ''));
  const [encounterNumber, setEncounterNumber] = useState('');
  const [formData, setFormData] = useState<Record<string, unknown>>({});
  const [focusedFieldId, setFocusedFieldId] = useState<string | null>(null);

  const loadTemplate = useCallback(async () => {
    if (!code) return;
    setLoading(true);
    setNotice(null);
    try {
      const res = await fetchTemplateDetail(code);
      if (res.template) {
        setTemplate(res.template);
        setOfflineMode(false);
        await saveCachedTemplateSchema(code, res.template);
      }
    } catch {
      const cached = await loadCachedTemplateSchema<MobileTemplateDetail>(code);
      if (cached?.template) {
        setTemplate(cached.template);
        setOfflineMode(true);
        setNotice(
          `Offline form schema loaded from device cache (${new Date(cached.savedAt).toLocaleDateString()}). Saving will auto-sync when back online.`,
        );
      } else {
        setNotice('Template not yet cached offline. Connect once to download this clinical form.');
      }
    } finally {
      setLoading(false);
    }
  }, [code]);

  useEffect(() => {
    void loadTemplate();
  }, [loadTemplate]);

  const setFieldValue = (fieldId: string, value: unknown) => {
    setFormData((prev) => ({...prev, [fieldId]: value}));
  };

  const insertMacro = (phrase: string) => {
    const targetId = focusedFieldId || 'clinical_notes';
    const current = String(formData[targetId] ?? '').trim();
    setFieldValue(targetId, current ? `${current} ${phrase}` : phrase);
    setNotice(`Inserted bedside phrase into "${targetId.replace(/_/g, ' ')}".`);
  };

  const handleSave = async () => {
    if (!template) return;
    setSaving(true);
    setNotice(null);
    const payload = {
      templateCode: template.code,
      patientName: patientName.trim(),
      patientMrn: patientMrn.trim(),
      patientDob: patientDob.trim(),
      encounterNumber: encounterNumber.trim(),
      formData,
    };
    try {
      const created = await createDocumentRecord(payload);
      setNotice(`Saved ${created.document.uid} to opescdms.com.`);
      router.replace(`/record/${created.document.id}`);
    } catch {
      await enqueueOfflineNewForm({
        ...payload,
        templateTitle: template.title,
      });
      await refreshCounts();
      setNotice('Offline: clinical form saved to device queue. It will auto-sync when connectivity resumes.');
    } finally {
      setSaving(false);
    }
  };

  const renderField = (field: MobileTemplateField) => {
    const type = (field.type || 'text').toLowerCase();
    const rawVal = formData[field.id];

    if (type === 'checkbox' || type === 'boolean' || type === 'toggle') {
      const checked = Boolean(rawVal);
      return (
        <View key={field.id} style={styles.switchRow}>
          <Text style={[styles.fieldLabel, {flex: 1, color: colors.textPrimary}]}>
            {field.label}
            {field.required ? ' *' : ''}
          </Text>
          <Switch value={checked} onValueChange={(v: boolean) => setFieldValue(field.id, v)} />
        </View>
      );
    }

    if ((type === 'select' || type === 'radio') && Array.isArray(field.options) && field.options.length > 0) {
      const selected = String(rawVal ?? '');
      return (
        <View key={field.id} style={styles.fieldBlock}>
          <Text style={[styles.fieldLabel, {color: colors.textSecondary}]}>
            {field.label}
            {field.required ? ' *' : ''}
          </Text>
          <View style={styles.optionWrap}>
            {field.options.map((opt) => {
              const active = selected === opt;
              return (
                <Pressable
                  key={opt}
                  onPress={() => setFieldValue(field.id, opt)}
                  style={[
                    styles.optionChip,
                    {
                      backgroundColor: active ? colors.primaryBtnBg : colors.surface,
                      borderColor: active ? colors.primaryBtnBg : colors.borderStrong,
                    },
                  ]}
                >
                  <Text style={[styles.optionText, {color: active ? colors.primaryBtnText : colors.textPrimary}]}>
                    {opt}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      );
    }

    const isMultiline = type === 'textarea' || /note|summary|plan|history|findings|impression|assessment/i.test(field.id);
    const isNumeric = type === 'number' || type === 'numeric';

    return (
      <View key={field.id} style={styles.fieldBlock}>
        <Text style={[styles.fieldLabel, {color: colors.textSecondary}]}>
          {field.label}
          {field.unit ? ` (${field.unit})` : ''}
          {field.required ? ' *' : ''}
        </Text>
        <TextInput
          value={String(rawVal ?? '')}
          onFocus={() => setFocusedFieldId(field.id)}
          onChangeText={(txt: string) => setFieldValue(field.id, txt)}
          placeholder={field.placeholder || `Enter ${field.label.toLowerCase()}...`}
          placeholderTextColor={colors.textMuted}
          multiline={isMultiline}
          keyboardType={isNumeric ? 'numeric' : 'default'}
          style={[
            isMultiline ? styles.textArea : styles.input,
            {
              borderColor: focusedFieldId === field.id ? colors.teal : colors.borderStrong,
              color: colors.textPrimary,
              backgroundColor: colors.white,
            },
          ]}
        />
      </View>
    );
  };

  if (loading) {
    return (
      <View style={[styles.center, {backgroundColor: colors.surface}]}>
        <ActivityIndicator color={colors.textPrimary} />
      </View>
    );
  }

  if (!template) {
    return (
      <View style={[styles.center, {backgroundColor: colors.surface}]}>
        <Text style={[styles.meta, {color: colors.textPrimary, textAlign: 'center'}]}>
          {notice || 'Unable to load template schema.'}
        </Text>
      </View>
    );
  }

  const sections = template.schemaJson?.sections || [];

  return (
    <ScrollView
      style={[styles.screen, {backgroundColor: colors.surface}]}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      {offlineMode && (
        <View style={[styles.offlineBanner, {backgroundColor: colors.warningBg, borderColor: colors.warningBorder}]}>
          <CloudOff color={colors.warningText} size={16} />
          <Text style={[styles.offlineText, {color: colors.warningText}]}>
            Offline Native Form Mode · Drafts auto-sync on reconnect
          </Text>
        </View>
      )}

      {notice && (
        <View style={[styles.notice, {backgroundColor: colors.card, borderColor: colors.primaryBtnBg}]}>
          <Text style={[styles.noticeText, {color: colors.textPrimary}]}>{notice}</Text>
        </View>
      )}

      {/* Template Header Card */}
      <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
        <Text style={[styles.eyebrow, {color: colors.textMuted}]}>
          {template.code} · {template.departmentCode} · {template.pageSize || 'A4'}
        </Text>
        <Text style={[styles.title, {color: colors.textPrimary}]}>{template.title}</Text>
        {template.description ? (
          <Text style={[styles.meta, {color: colors.textSecondary}]}>{template.description}</Text>
        ) : null}
        <Pressable
          style={[styles.outlineBtn, {borderColor: colors.borderStrong}]}
          onPress={() =>
            router.push({
              pathname: '/(tabs)/forms',
              params: {webUrl: `${API_BASE_URL}/forms/${encodeURIComponent(template.code)}`},
            })
          }
        >
          <ExternalLink color={colors.textPrimary} size={14} />
          <Text style={[styles.outlineBtnText, {color: colors.textPrimary}]}>
            Open Full A4/A5 Web Layout Editor
          </Text>
        </Pressable>
      </View>

      {/* Patient Binding Card */}
      <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
        <Text style={[styles.eyebrow, {color: colors.textMuted}]}>PATIENT IDENTIFICATION</Text>
        <TextInput
          value={patientName}
          onChangeText={setPatientName}
          placeholder="Patient Full Name"
          placeholderTextColor={colors.textMuted}
          style={[styles.input, {borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
        />
        <View style={styles.rowGap}>
          <TextInput
            value={patientMrn}
            onChangeText={setPatientMrn}
            placeholder="Patient MRN"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, {flex: 1, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
          />
          <TextInput
            value={patientDob}
            onChangeText={setPatientDob}
            placeholder="DOB (YYYY-MM-DD)"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, {flex: 1, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
          />
        </View>
        <TextInput
          value={encounterNumber}
          onChangeText={setEncounterNumber}
          placeholder="Encounter / Visit # (optional)"
          placeholderTextColor={colors.textMuted}
          style={[styles.input, {borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
        />
      </View>

      {/* Bedside Dictation & Clinical Phrase Helper */}
      <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
        <View style={styles.rowIcon}>
          <Mic color={colors.teal} size={15} />
          <Text style={[styles.eyebrow, {color: colors.textMuted}]}>
            BEDSIDE DICTATION &amp; QUICK CLINICAL PHRASES
          </Text>
        </View>
        <Text style={[styles.meta, {color: colors.textSecondary}]}>
          Use your device keyboard microphone for voice dictation, or tap a phrase to insert into the active field:
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap: 6}}>
          {CLINICAL_PHRASE_MACROS.map((phrase) => (
            <Pressable
              key={phrase}
              style={[styles.macroChip, {backgroundColor: colors.surface, borderColor: colors.borderStrong}]}
              onPress={() => insertMacro(phrase)}
            >
              <Text style={[styles.macroText, {color: colors.textPrimary}]} numberOfLines={1}>
                + {phrase}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      {/* Dynamic Native Form Sections */}
      {sections.length > 0 ? (
        sections.map((section, sIdx) => (
          <View
            key={section.id || `sec-${sIdx}`}
            style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}
          >
            <Text style={[styles.sectionTitle, {color: colors.textPrimary}]}>{section.title}</Text>
            {section.description ? (
              <Text style={[styles.meta, {color: colors.textMuted}]}>{section.description}</Text>
            ) : null}
            {(section.fields || []).map((field) => renderField(field))}
          </View>
        ))
      ) : (
        <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
          <Text style={[styles.sectionTitle, {color: colors.textPrimary}]}>Clinical Documentation</Text>
          <TextInput
            value={String(formData['clinical_notes'] ?? '')}
            onFocus={() => setFocusedFieldId('clinical_notes')}
            onChangeText={(txt: string) => setFieldValue('clinical_notes', txt)}
            placeholder="Enter bedside clinical findings, assessment, and plan..."
            placeholderTextColor={colors.textMuted}
            multiline
            style={[styles.textArea, {minHeight: 120, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
          />
        </View>
      )}

      {/* Save Online or Queue Offline */}
      <Pressable
        disabled={saving}
        style={[styles.primaryBtn, {backgroundColor: colors.primaryBtnBg, opacity: saving ? 0.6 : 1}]}
        onPress={() => void handleSave()}
      >
        {saving ? (
          <ActivityIndicator color={colors.primaryBtnText} />
        ) : (
          <>
            <Save color={colors.primaryBtnText} size={16} />
            <Text style={[styles.primaryBtnText, {color: colors.primaryBtnText}]}>
              Save Clinical Form (Offline-Safe)
            </Text>
          </>
        )}
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1},
  content: {padding: 16, gap: 12, paddingBottom: 40},
  center: {flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24},
  offlineBanner: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  offlineText: {fontSize: 12, fontWeight: '700', flex: 1},
  notice: {borderWidth: 1.5, borderRadius: 10, padding: 10},
  noticeText: {fontSize: 12, fontWeight: '700'},
  card: {borderRadius: 12, borderWidth: 1, padding: 14, gap: 10},
  rowIcon: {flexDirection: 'row', alignItems: 'center', gap: 6},
  rowGap: {flexDirection: 'row', gap: 8},
  eyebrow: {fontSize: 10, fontFamily: 'monospace', fontWeight: '700', letterSpacing: 0.7},
  title: {fontSize: 17, fontWeight: '800'},
  sectionTitle: {fontSize: 15, fontWeight: '800'},
  meta: {fontSize: 12, lineHeight: 18},
  fieldBlock: {gap: 4},
  fieldLabel: {fontSize: 12, fontWeight: '700'},
  switchRow: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4},
  optionWrap: {flexDirection: 'row', flexWrap: 'wrap', gap: 6},
  optionChip: {borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 7},
  optionText: {fontSize: 12, fontWeight: '600'},
  macroChip: {borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 7, maxWidth: 260},
  macroText: {fontSize: 11, fontWeight: '600'},
  input: {height: 44, borderRadius: 8, borderWidth: 1, paddingHorizontal: 10, fontSize: 13},
  textArea: {
    minHeight: 86,
    borderRadius: 8,
    borderWidth: 1,
    padding: 10,
    fontSize: 13,
    textAlignVertical: 'top',
  },
  primaryBtn: {
    height: 48,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBtnText: {fontSize: 14, fontWeight: '700'},
  outlineBtn: {
    height: 40,
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  outlineBtnText: {fontSize: 12, fontWeight: '700'},
});
