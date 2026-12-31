import {useCallback, useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {useLocalSearchParams} from 'expo-router';
import {
  CheckCircle2,
  MessageCircle,
  MessageSquare,
  Search,
  Send,
  ShieldAlert,
} from 'lucide-react-native';
import {
  fetchMessagingStatus,
  fetchPatients,
  sendPatientSmsOrWhatsapp,
  type MessagingGatewayStatus,
  type MobilePatientRecord,
} from '../src/lib/api';
import {useMobileTheme} from '../src/theme';

const MESSAGE_TEMPLATES = [
  {
    id: 'appt',
    label: 'Appointment Reminder',
    build: (name: string) =>
      `Reminder from OPES CDMS Hospital: Hello ${name || 'Patient'}, your outpatient appointment is scheduled for tomorrow. Please bring your hospital card and arrive 15 minutes early.`,
  },
  {
    id: 'lab',
    label: 'Lab Result Ready',
    build: (name: string) =>
      `Hello ${name || 'Patient'}, your laboratory results are ready and have been reviewed by your care team at OPES CDMS Hospital. Please visit the clinic or contact your doctor for follow-up.`,
  },
  {
    id: 'rx',
    label: 'Medication Pickup',
    build: (name: string) =>
      `Hello ${name || 'Patient'}, your prescribed medications are dispensed and ready for collection at the OPES CDMS Hospital Pharmacy window.`,
  },
  {
    id: 'discharge',
    label: 'Discharge Follow-Up',
    build: (name: string) =>
      `Hello ${name || 'Patient'}, checking in after your discharge from OPES CDMS Hospital. Please continue your medications as instructed and return immediately if symptoms worsen.`,
  },
  {
    id: 'receipt',
    label: 'Billing Receipt',
    build: (name: string) =>
      `Thank you ${name || 'Patient'}. Your payment has been recorded at OPES CDMS Hospital Billing. Keep this message as your digital receipt reference.`,
  },
];

export default function PatientMessagingScreen() {
  const {colors} = useMobileTheme();
  const params = useLocalSearchParams<{
    patientName?: string;
    phone?: string;
    presetMessage?: string;
  }>();

  const [gateway, setGateway] = useState<MessagingGatewayStatus | null>(null);
  const [channel, setChannel] = useState<'SMS' | 'WHATSAPP'>('WHATSAPP');
  const [patientName, setPatientName] = useState(params.patientName || '');
  const [phone, setPhone] = useState(params.phone || '');
  const [body, setBody] = useState(params.presetMessage || '');

  const [patientQuery, setPatientQuery] = useState('');
  const [matches, setMatches] = useState<MobilePatientRecord[]>([]);
  const [searching, setSearching] = useState(false);

  const [sending, setSending] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ok: boolean; text: string} | null>(null);
  const [sentHistory, setSentHistory] = useState<
    Array<{id: string; to: string; channel: 'SMS' | 'WHATSAPP'; preview: string; time: string}>
  >([]);

  useEffect(() => {
    void fetchMessagingStatus()
      .then((res) => {
        setGateway(res.messaging);
        if (res.messaging && res.messaging.whatsappEnabled === false) {
          setChannel('SMS');
        }
      })
      .catch(() => setGateway({configured: false, provider: 'Not Configured', whatsappEnabled: false}));
  }, []);

  useEffect(() => {
    if (params.patientName) setPatientName(params.patientName);
    if (params.phone) setPhone(params.phone);
    if (params.presetMessage) setBody(params.presetMessage);
  }, [params.patientName, params.phone, params.presetMessage]);

  const handlePatientLookup = useCallback(async (q: string) => {
    setPatientQuery(q);
    if (q.trim().length < 2) {
      setMatches([]);
      return;
    }
    setSearching(true);
    try {
      const res = await fetchPatients(q.trim());
      setMatches((res.patients || []).slice(0, 5));
    } catch {
      setMatches([]);
    } finally {
      setSearching(false);
    }
  }, []);

  const handleSend = async () => {
    if (!phone.trim() || !body.trim()) {
      setStatusMsg({ok: false, text: 'Enter recipient phone number (with country code, e.g. +237...) and message text.'});
      return;
    }
    setSending(true);
    setStatusMsg(null);
    try {
      const res = await sendPatientSmsOrWhatsapp({
        to: phone.trim(),
        body: body.trim(),
        channel,
      });
      if (res.delivered) {
        setStatusMsg({
          ok: true,
          text: `${channel} delivered via ${res.provider}${res.sid ? ` (${res.sid})` : ''}.`,
        });
        setSentHistory((prev) => [
          {
            id: `${Date.now()}`,
            to: phone.trim(),
            channel,
            preview: body.trim().slice(0, 90),
            time: new Date().toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'}),
          },
          ...prev.slice(0, 9),
        ]);
      } else {
        setStatusMsg({
          ok: false,
          text: res.error || `Gateway (${res.provider}) did not confirm delivery. Verify Twilio / messaging credentials on server.`,
        });
      }
    } catch (err) {
      setStatusMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to send patient message.',
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <ScrollView style={[styles.screen, {backgroundColor: colors.surface}]} contentContainerStyle={styles.content}>
      {/* Gateway Status Banner */}
      <View
        style={[
          styles.banner,
          {
            backgroundColor: gateway?.configured ? colors.successBg : colors.warningBg,
            borderColor: gateway?.configured ? colors.successBorder : colors.warningBorder,
          },
        ]}
      >
        {gateway?.configured ? (
          <CheckCircle2 color={colors.successText} size={18} />
        ) : (
          <ShieldAlert color={colors.warningText} size={18} />
        )}
        <View style={{flex: 1}}>
          <Text style={[styles.bannerTitle, {color: gateway?.configured ? colors.successText : colors.warningText}]}>
            {gateway?.configured
              ? `Messaging Gateway Live (${gateway.provider})`
              : 'Messaging Gateway Needs Pilot Credentials'}
          </Text>
          <Text style={[styles.meta, {color: colors.textSecondary}]}>
            {gateway?.configured
              ? `SMS active · WhatsApp ${gateway.whatsappEnabled ? 'enabled' : 'ready when configured'}`
              : 'Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN & TWILIO_FROM_NUMBER on server to deliver live SMS/WhatsApp.'}
          </Text>
        </View>
      </View>

      {/* Quick Patient Directory Picker */}
      <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
        <Text style={[styles.eyebrow, {color: colors.textMuted}]}>1-TAP PATIENT LOOKUP</Text>
        <View style={[styles.searchBox, {backgroundColor: colors.surface, borderColor: colors.borderStrong}]}>
          <Search color={colors.textMuted} size={15} />
          <TextInput
            value={patientQuery}
            onChangeText={(v: string) => void handlePatientLookup(v)}
            placeholder="Search patient name or MRN to auto-fill phone..."
            placeholderTextColor={colors.textMuted}
            style={[styles.searchInput, {color: colors.textPrimary}]}
          />
          {searching && <ActivityIndicator size="small" color={colors.textPrimary} />}
        </View>
        {matches.map((p) => (
          <Pressable
            key={p.id}
            style={[styles.matchRow, {borderColor: colors.border}]}
            onPress={() => {
              setPatientName(p.fullName);
              if (p.phone) setPhone(p.phone);
              setMatches([]);
              setPatientQuery('');
            }}
          >
            <View style={{flex: 1}}>
              <Text style={[styles.matchName, {color: colors.textPrimary}]}>
                {p.fullName} ({p.mrn})
              </Text>
              <Text style={[styles.meta, {color: colors.textMuted}]}>
                {p.phone || 'No phone on file'} · {p.wardUnit || 'Outpatient'}
              </Text>
            </View>
            <Text style={[styles.useText, {color: colors.teal}]}>Select</Text>
          </Pressable>
        ))}
      </View>

      {/* Channel Toggle + Recipient */}
      <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
        <Text style={[styles.eyebrow, {color: colors.textMuted}]}>DELIVERY CHANNEL &amp; RECIPIENT</Text>
        <View style={styles.rowGap}>
          <Pressable
            style={[
              styles.channelBtn,
              {
                backgroundColor: channel === 'WHATSAPP' ? colors.primaryBtnBg : colors.surface,
                borderColor: colors.borderStrong,
              },
            ]}
            onPress={() => setChannel('WHATSAPP')}
          >
            <MessageCircle color={channel === 'WHATSAPP' ? colors.primaryBtnText : colors.textPrimary} size={15} />
            <Text style={[styles.channelText, {color: channel === 'WHATSAPP' ? colors.primaryBtnText : colors.textPrimary}]}>
              WhatsApp
            </Text>
          </Pressable>
          <Pressable
            style={[
              styles.channelBtn,
              {
                backgroundColor: channel === 'SMS' ? colors.primaryBtnBg : colors.surface,
                borderColor: colors.borderStrong,
              },
            ]}
            onPress={() => setChannel('SMS')}
          >
            <MessageSquare color={channel === 'SMS' ? colors.primaryBtnText : colors.textPrimary} size={15} />
            <Text style={[styles.channelText, {color: channel === 'SMS' ? colors.primaryBtnText : colors.textPrimary}]}>
              Standard SMS
            </Text>
          </Pressable>
        </View>

        <TextInput
          value={patientName}
          onChangeText={setPatientName}
          placeholder="Patient Name (used in templates)"
          placeholderTextColor={colors.textMuted}
          style={[styles.input, {borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
        />
        <TextInput
          value={phone}
          onChangeText={setPhone}
          placeholder="Phone with country code (e.g. +2376XXXXXXXX) *"
          placeholderTextColor={colors.textMuted}
          keyboardType="phone-pad"
          style={[styles.input, {borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
        />

        <Text style={[styles.eyebrow, {color: colors.textMuted, marginTop: 4}]}>1-TAP CLINICAL TEMPLATES</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap: 6}}>
          {MESSAGE_TEMPLATES.map((tpl) => (
            <Pressable
              key={tpl.id}
              onPress={() => setBody(tpl.build(patientName))}
              style={[styles.chip, {backgroundColor: colors.surface, borderColor: colors.borderStrong}]}
            >
              <Text style={[styles.chipText, {color: colors.textPrimary}]}>{tpl.label}</Text>
            </Pressable>
          ))}
        </ScrollView>

        <TextInput
          value={body}
          onChangeText={setBody}
          placeholder="Write appointment reminder, lab notification, or pharmacy pickup notice..."
          placeholderTextColor={colors.textMuted}
          multiline
          numberOfLines={5}
          style={[
            styles.input,
            {
              height: 112,
              textAlignVertical: 'top',
              paddingTop: 10,
              borderColor: colors.borderStrong,
              color: colors.textPrimary,
              backgroundColor: colors.white,
            },
          ]}
        />

        {statusMsg && (
          <View
            style={[
              styles.statusBox,
              {
                backgroundColor: statusMsg.ok ? colors.successBg : colors.dangerBg,
                borderColor: statusMsg.ok ? colors.successBorder : colors.dangerBorder,
              },
            ]}
          >
            <Text style={[styles.meta, {color: statusMsg.ok ? colors.successText : colors.dangerText, fontWeight: '700'}]}>
              {statusMsg.text}
            </Text>
          </View>
        )}

        <Pressable
          disabled={sending}
          style={[styles.primaryBtn, {backgroundColor: colors.primaryBtnBg}, sending && {opacity: 0.6}]}
          onPress={() => void handleSend()}
        >
          {sending ? (
            <ActivityIndicator color={colors.primaryBtnText} />
          ) : (
            <>
              <Send color={colors.primaryBtnText} size={15} />
              <Text style={[styles.primaryBtnText, {color: colors.primaryBtnText}]}>
                Send {channel === 'WHATSAPP' ? 'WhatsApp' : 'SMS'} Notification
              </Text>
            </>
          )}
        </Pressable>
      </View>

      {/* Session Dispatch Log */}
      {sentHistory.length > 0 && (
        <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
          <Text style={[styles.eyebrow, {color: colors.textMuted}]}>SENT THIS SHIFT ({sentHistory.length})</Text>
          {sentHistory.map((item) => (
            <View key={item.id} style={[styles.matchRow, {borderColor: colors.border}]}>
              <View style={{flex: 1}}>
                <Text style={[styles.matchName, {color: colors.textPrimary}]}>
                  {item.channel} → {item.to} ({item.time})
                </Text>
                <Text style={[styles.meta, {color: colors.textSecondary}]} numberOfLines={2}>
                  {item.preview}
                </Text>
              </View>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1},
  content: {padding: 16, gap: 12, paddingBottom: 36},
  banner: {borderWidth: 1.5, borderRadius: 12, padding: 12, flexDirection: 'row', gap: 10, alignItems: 'flex-start'},
  bannerTitle: {fontSize: 13, fontWeight: '800'},
  card: {borderRadius: 12, borderWidth: 1, padding: 14, gap: 10},
  eyebrow: {fontSize: 10, fontFamily: 'monospace', fontWeight: '700'},
  meta: {fontSize: 12, lineHeight: 17},
  searchBox: {
    height: 40,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: {flex: 1, fontSize: 13},
  matchRow: {
    borderTopWidth: 1,
    paddingTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  matchName: {fontSize: 13, fontWeight: '700'},
  useText: {fontSize: 12, fontWeight: '800'},
  rowGap: {flexDirection: 'row', gap: 8},
  channelBtn: {
    flex: 1,
    height: 40,
    borderRadius: 9,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  channelText: {fontSize: 12, fontWeight: '700'},
  chip: {borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 7},
  chipText: {fontSize: 11, fontWeight: '700'},
  input: {height: 42, borderRadius: 8, borderWidth: 1, paddingHorizontal: 10, fontSize: 13},
  statusBox: {borderWidth: 1, borderRadius: 8, padding: 10},
  primaryBtn: {
    height: 46,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBtnText: {fontSize: 13, fontWeight: '700'},
});
