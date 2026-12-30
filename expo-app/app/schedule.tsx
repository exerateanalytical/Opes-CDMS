import {useCallback, useEffect, useMemo, useState} from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {useRouter} from 'expo-router';
import {
  CalendarClock,
  CheckCircle2,
  Clock,
  MessageSquare,
  Plus,
  Stethoscope,
  UserCheck,
} from 'lucide-react-native';
import {
  createTriageAppointment,
  fetchTriageAppointments,
  updateTriageAppointment,
  type TriageAppointmentRecord,
} from '../src/lib/api';
import {useMobileTheme} from '../src/theme';

const TIME_SLOTS = ['08:30', '09:00', '10:00', '11:00', '14:00', '15:30', '16:30'];
const DEPTS = ['OPD', 'MED', 'PED', 'OBG', 'SUR', 'CARD'];
const DEFAULT_PROVIDERS = ['All Doctors', 'Dr. A. Mbah', 'Dr. N. Ewane', 'Dr. F. Tchoupo', 'Dr. S. Ngu'];

export default function DoctorScheduleScreen() {
  const router = useRouter();
  const {colors} = useMobileTheme();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [entries, setEntries] = useState<TriageAppointmentRecord[]>([]);
  const [selectedProvider, setSelectedProvider] = useState('All Doctors');
  const [bookingOpen, setBookingOpen] = useState(false);

  // Quick Outpatient Booking Composer
  const [patientName, setPatientName] = useState('');
  const [patientMrn, setPatientMrn] = useState('');
  const [providerName, setProviderName] = useState('Dr. A. Mbah');
  const [departmentCode, setDepartmentCode] = useState('OPD');
  const [appointmentTime, setAppointmentTime] = useState('09:00');
  const [visitType, setVisitType] = useState<TriageAppointmentRecord['visitType']>('OUTPATIENT');
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [roomLabel, setRoomLabel] = useState('Consult Room 2');

  const loadSchedule = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await fetchTriageAppointments();
      setEntries(res.entries || []);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to load doctor schedule.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadSchedule();
  }, [loadSchedule]);

  const providers = useMemo(() => {
    const set = new Set<string>(DEFAULT_PROVIDERS);
    for (const e of entries) {
      if (e.providerName?.trim()) set.add(e.providerName.trim());
    }
    return Array.from(set);
  }, [entries]);

  const filteredEntries = useMemo(() => {
    if (selectedProvider === 'All Doctors') return entries;
    return entries.filter((e) => (e.providerName || '').trim() === selectedProvider);
  }, [entries, selectedProvider]);

  const handleBookSlot = async () => {
    if (!patientName.trim()) {
      setNotice('Enter the patient name to book an outpatient slot.');
      return;
    }
    setBusyId('book-slot');
    setNotice(null);
    try {
      await createTriageAppointment({
        patientName: patientName.trim(),
        patientMrn: patientMrn.trim() || undefined,
        departmentCode,
        providerName: providerName.trim() || 'Attending Physician',
        appointmentTime,
        visitType,
        esiLevel: visitType === 'EMERGENCY_TRIAGE' ? 2 : 4,
        chiefComplaint: chiefComplaint.trim() || 'Outpatient consultation',
        status: 'SCHEDULED',
        roomLabel: roomLabel.trim() || undefined,
      });
      setPatientName('');
      setPatientMrn('');
      setChiefComplaint('');
      setBookingOpen(false);
      setNotice(`Booked ${appointmentTime} with ${providerName} (${departmentCode}).`);
      await loadSchedule(true);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to create booking.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAdvanceStatus = async (
    entry: TriageAppointmentRecord,
    nextStatus: TriageAppointmentRecord['status'],
  ) => {
    setBusyId(`status-${entry.id}-${nextStatus}`);
    setNotice(null);
    try {
      await updateTriageAppointment(entry.id, {status: nextStatus});
      setNotice(`${entry.patientName} updated to ${nextStatus.replace(/_/g, ' ')}.`);
      await loadSchedule(true);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to update appointment status.');
    } finally {
      setBusyId(null);
    }
  };

  const scheduledCount = entries.filter((e) => e.status === 'SCHEDULED').length;
  const waitingCount = entries.filter((e) => e.status === 'CHECKED_IN' || e.status === 'TRIAGED').length;
  const inConsultCount = entries.filter((e) => e.status === 'IN_CONSULT').length;

  return (
    <ScrollView
      style={[styles.screen, {backgroundColor: colors.surface}]}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadSchedule(true)} />}
    >
      {/* Clinic Flow KPI Strip */}
      <View style={styles.kpiRow}>
        <View style={[styles.kpiCard, {backgroundColor: colors.card, borderColor: colors.border}]}>
          <Text style={[styles.kpiNum, {color: colors.textPrimary}]}>{scheduledCount}</Text>
          <Text style={[styles.kpiLabel, {color: colors.textMuted}]}>Booked</Text>
        </View>
        <View style={[styles.kpiCard, {backgroundColor: colors.card, borderColor: colors.border}]}>
          <Text style={[styles.kpiNum, {color: colors.warningText}]}>{waitingCount}</Text>
          <Text style={[styles.kpiLabel, {color: colors.textMuted}]}>Checked In</Text>
        </View>
        <View style={[styles.kpiCard, {backgroundColor: colors.card, borderColor: colors.border}]}>
          <Text style={[styles.kpiNum, {color: colors.successText}]}>{inConsultCount}</Text>
          <Text style={[styles.kpiLabel, {color: colors.textMuted}]}>In Consult</Text>
        </View>
      </View>

      {/* Doctor / Provider Filter Bar */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap: 8}}>
        {providers.map((doc) => {
          const active = selectedProvider === doc;
          return (
            <Pressable
              key={doc}
              onPress={() => setSelectedProvider(doc)}
              style={[
                styles.smallChip,
                {
                  backgroundColor: active ? colors.primaryBtnBg : colors.card,
                  borderColor: colors.borderStrong,
                },
              ]}
            >
              <Text style={[styles.smallChipText, {color: active ? colors.primaryBtnText : colors.textPrimary}]}>
                {doc}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <Pressable
        style={[styles.primaryBtn, {backgroundColor: colors.primaryBtnBg}]}
        onPress={() => setBookingOpen((v) => !v)}
      >
        <Plus color={colors.primaryBtnText} size={16} />
        <Text style={[styles.primaryBtnText, {color: colors.primaryBtnText}]}>
          {bookingOpen ? 'Close Booking Form' : '1-Tap Book Outpatient Appointment'}
        </Text>
      </Pressable>

      {notice && (
        <View style={[styles.notice, {backgroundColor: colors.card, borderColor: colors.primaryBtnBg}]}>
          <Text style={[styles.noticeText, {color: colors.textPrimary}]}>{notice}</Text>
        </View>
      )}

      {bookingOpen && (
        <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
          <Text style={[styles.eyebrow, {color: colors.textMuted}]}>QUICK OUTPATIENT SLOT BOOKING</Text>

          {/* Time Slot Selector */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap: 6}}>
            {TIME_SLOTS.map((slot) => (
              <Pressable
                key={slot}
                onPress={() => setAppointmentTime(slot)}
                style={[
                  styles.smallChip,
                  {
                    backgroundColor: appointmentTime === slot ? colors.primaryBtnBg : colors.surface,
                    borderColor: colors.borderStrong,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.smallChipText,
                    {color: appointmentTime === slot ? colors.primaryBtnText : colors.textPrimary},
                  ]}
                >
                  {slot}
                </Text>
              </Pressable>
            ))}
          </ScrollView>

          {/* Department Selector */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap: 6}}>
            {DEPTS.map((d) => (
              <Pressable
                key={d}
                onPress={() => setDepartmentCode(d)}
                style={[
                  styles.smallChip,
                  {
                    backgroundColor: departmentCode === d ? colors.primaryBtnBg : colors.surface,
                    borderColor: colors.borderStrong,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.smallChipText,
                    {color: departmentCode === d ? colors.primaryBtnText : colors.textPrimary},
                  ]}
                >
                  {d}
                </Text>
              </Pressable>
            ))}
          </ScrollView>

          <View style={styles.rowGap}>
            <TextInput
              value={patientName}
              onChangeText={setPatientName}
              placeholder="Patient Name *"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, {flex: 1.4, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
            />
            <TextInput
              value={patientMrn}
              onChangeText={setPatientMrn}
              placeholder="MRN (opt)"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, {flex: 1, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
            />
          </View>

          <View style={styles.rowGap}>
            <TextInput
              value={providerName}
              onChangeText={setProviderName}
              placeholder="Doctor / Clinician"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, {flex: 1.3, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
            />
            <TextInput
              value={roomLabel}
              onChangeText={setRoomLabel}
              placeholder="Room"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, {flex: 1, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
            />
          </View>

          <View style={styles.rowGap}>
            {(['OUTPATIENT', 'FOLLOW_UP', 'PROCEDURE'] as const).map((vt) => (
              <Pressable
                key={vt}
                onPress={() => setVisitType(vt)}
                style={[
                  styles.smallChip,
                  {
                    flex: 1,
                    alignItems: 'center',
                    backgroundColor: visitType === vt ? colors.primaryBtnBg : colors.surface,
                    borderColor: colors.borderStrong,
                  },
                ]}
              >
                <Text style={[styles.smallChipText, {color: visitType === vt ? colors.primaryBtnText : colors.textPrimary}]}>
                  {vt.replace(/_/g, ' ')}
                </Text>
              </Pressable>
            ))}
          </View>

          <TextInput
            value={chiefComplaint}
            onChangeText={setChiefComplaint}
            placeholder="Reason for visit / Chief complaint"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, {borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
          />

          <Pressable
            disabled={busyId === 'book-slot'}
            style={[styles.primaryBtn, {backgroundColor: colors.primaryBtnBg}]}
            onPress={() => void handleBookSlot()}
          >
            <CalendarClock color={colors.primaryBtnText} size={15} />
            <Text style={[styles.primaryBtnText, {color: colors.primaryBtnText}]}>
              {busyId === 'book-slot' ? 'Booking...' : `Confirm ${appointmentTime} Appointment`}
            </Text>
          </Pressable>
        </View>
      )}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.textPrimary} />
        </View>
      ) : filteredEntries.length === 0 ? (
        <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
          <Text style={[styles.meta, {color: colors.textSecondary}]}>
            No appointments scheduled for {selectedProvider}. Tap above to book an outpatient slot.
          </Text>
        </View>
      ) : (
        filteredEntries.map((entry) => {
          const isDone = entry.status === 'COMPLETED';
          return (
            <View key={entry.id} style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
              <View style={styles.rowBetween}>
                <View style={styles.rowGap}>
                  <Clock color={colors.teal} size={13} />
                  <Text style={[styles.eyebrow, {color: colors.textPrimary}]}>
                    {entry.appointmentTime || 'Walk-in'} · {entry.departmentCode} · {entry.providerName || 'Clinic Pool'}
                  </Text>
                </View>
                <View
                  style={[
                    styles.badge,
                    {
                      backgroundColor: isDone ? colors.successBg : colors.surface,
                      borderColor: isDone ? colors.successBorder : colors.borderStrong,
                    },
                  ]}
                >
                  <Text style={[styles.badgeText, {color: isDone ? colors.successText : colors.textPrimary}]}>
                    {entry.status.replace(/_/g, ' ')}
                  </Text>
                </View>
              </View>

              <Text style={[styles.cardTitle, {color: colors.textPrimary}]}>
                {entry.patientName} {entry.patientMrn ? `(${entry.patientMrn})` : ''}
              </Text>
              <Text style={[styles.meta, {color: colors.textSecondary}]}>
                {entry.visitType.replace(/_/g, ' ')}
                {entry.roomLabel ? ` · ${entry.roomLabel}` : ''}
                {entry.chiefComplaint ? ` · ${entry.chiefComplaint}` : ''}
              </Text>

              <View style={styles.rowGap}>
                {entry.status === 'SCHEDULED' && (
                  <Pressable
                    disabled={busyId === `status-${entry.id}-CHECKED_IN`}
                    style={[styles.primaryBtn, {flex: 1, height: 36, backgroundColor: colors.primaryBtnBg}]}
                    onPress={() => void handleAdvanceStatus(entry, 'CHECKED_IN')}
                  >
                    <UserCheck color={colors.primaryBtnText} size={14} />
                    <Text style={[styles.primaryBtnText, {color: colors.primaryBtnText}]}>Check In</Text>
                  </Pressable>
                )}

                {(entry.status === 'CHECKED_IN' || entry.status === 'TRIAGED') && (
                  <Pressable
                    disabled={busyId === `status-${entry.id}-IN_CONSULT`}
                    style={[styles.primaryBtn, {flex: 1, height: 36, backgroundColor: colors.primaryBtnBg}]}
                    onPress={() => void handleAdvanceStatus(entry, 'IN_CONSULT')}
                  >
                    <Stethoscope color={colors.primaryBtnText} size={14} />
                    <Text style={[styles.primaryBtnText, {color: colors.primaryBtnText}]}>Start Consult</Text>
                  </Pressable>
                )}

                {entry.status === 'IN_CONSULT' && (
                  <Pressable
                    disabled={busyId === `status-${entry.id}-COMPLETED`}
                    style={[styles.primaryBtn, {flex: 1, height: 36, backgroundColor: colors.successText}]}
                    onPress={() => void handleAdvanceStatus(entry, 'COMPLETED')}
                  >
                    <CheckCircle2 color="#FFFFFF" size={14} />
                    <Text style={[styles.primaryBtnText, {color: '#FFFFFF'}]}>Complete Visit</Text>
                  </Pressable>
                )}

                <Pressable
                  style={[styles.outlineBtn, {borderColor: colors.borderStrong}]}
                  onPress={() =>
                    router.push({
                      pathname: '/messaging',
                      params: {
                        patientName: entry.patientName,
                        presetMessage: `Reminder from OPES CDMS Hospital: Hello ${entry.patientName}, your ${entry.departmentCode} appointment with ${entry.providerName || 'your clinician'} is scheduled for ${entry.appointmentTime || 'today'}${entry.roomLabel ? ` (${entry.roomLabel})` : ''}. Please arrive 15 minutes early.`,
                      },
                    })
                  }
                >
                  <MessageSquare color={colors.textPrimary} size={14} />
                  <Text style={[styles.outlineBtnText, {color: colors.textPrimary}]}>Remind</Text>
                </Pressable>
              </View>
            </View>
          );
        })
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1},
  content: {padding: 16, gap: 12, paddingBottom: 36},
  center: {padding: 36, alignItems: 'center'},
  kpiRow: {flexDirection: 'row', gap: 8},
  kpiCard: {flex: 1, borderRadius: 12, borderWidth: 1, padding: 12, alignItems: 'center', gap: 2},
  kpiNum: {fontSize: 20, fontWeight: '800', fontFamily: 'monospace'},
  kpiLabel: {fontSize: 11, fontWeight: '600'},
  rowGap: {flexDirection: 'row', gap: 8, alignItems: 'center'},
  rowBetween: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8},
  smallChip: {borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 7},
  smallChipText: {fontSize: 11, fontWeight: '700'},
  notice: {borderWidth: 1.5, borderRadius: 10, padding: 10},
  noticeText: {fontSize: 12, fontWeight: '700'},
  card: {borderRadius: 12, borderWidth: 1, padding: 14, gap: 8},
  eyebrow: {fontSize: 10, fontFamily: 'monospace', fontWeight: '700'},
  cardTitle: {fontSize: 15, fontWeight: '700'},
  meta: {fontSize: 12, lineHeight: 17},
  badge: {borderWidth: 1, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3},
  badgeText: {fontSize: 10, fontFamily: 'monospace', fontWeight: '700'},
  input: {height: 42, borderRadius: 8, borderWidth: 1, paddingHorizontal: 10, fontSize: 13},
  primaryBtn: {
    height: 42,
    borderRadius: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  primaryBtnText: {fontSize: 12, fontWeight: '700'},
  outlineBtn: {
    height: 36,
    borderRadius: 9,
    borderWidth: 1,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  outlineBtnText: {fontSize: 12, fontWeight: '700'},
});
