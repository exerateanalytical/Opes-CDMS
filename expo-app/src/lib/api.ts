import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';

declare const process: {env: Record<string, string | undefined>};

export const API_BASE_URL: string = (
  process.env.EXPO_PUBLIC_API_URL ||
  (Constants.expoConfig?.extra?.apiBaseUrl as string | undefined) ||
  'https://opescdms.com'
).replace(/\/+$/, '');

const TOKEN_STORAGE_KEY = 'opes_cdms_auth_token_v1';
const USER_STORAGE_KEY = 'opes_cdms_auth_user_v1';
const TENANT_STORAGE_KEY = 'opes_cdms_active_tenant_id_v1';

export interface MobileAuthUser {
  email: string;
  displayName: string;
  role: string;
}

export interface ExtractedLabRow {
  testName: string;
  result: string;
  unit: string;
  referenceRange: string;
  flag: '' | 'LOW' | 'HIGH' | 'CRITICAL' | 'NORMAL';
}

export interface ExtractedMedicationRow {
  medication: string;
  dose: string;
  route: string;
  frequency: string;
  instructions: string;
}

export interface ExtractedClinicalDocument {
  documentTitle: string;
  documentType: 'LAB' | 'RADIOLOGY' | 'DISCHARGE' | 'PRESCRIPTION' | 'NOTE' | 'CONSENT' | 'REFERRAL' | 'OTHER';
  sourceFacility: string;
  documentDate: string;
  patientName: string;
  patientMrn: string;
  patientDob: string;
  patientSex: string;
  suggestedWard: string;
  suggestedDepartmentCode: string;
  bedLabel: string;
  chiefComplaintOrReason: string;
  diagnoses: string[];
  vitals: {
    bp: string;
    hr: string;
    rr: string;
    temp: string;
    spo2: string;
    weight: string;
    height: string;
  };
  labResults: ExtractedLabRow[];
  medications: ExtractedMedicationRow[];
  clinicalSummary: string;
  recommendations: string;
  rawText: string;
  confidenceNotes: string;
}

export interface OcrDuplicateMatch {
  documentId: number;
  uid: string;
  title: string;
  patientName: string;
  patientMrn: string;
  createdAt: string;
}

export interface ScanDocumentResponse {
  extracted: ExtractedClinicalDocument;
  suggestedTemplates: Array<{
    code: string;
    title: string;
    departmentCode: string;
    documentType: string;
  }>;
  availableWards: string[];
  modelUsed: string;
  scannedAt: string;
  contentFingerprint?: string;
  duplicateMatch?: OcrDuplicateMatch | null;
  splitDocuments?: Array<{
    documentIndex: number;
    pageIndices: number[];
    extracted: ExtractedClinicalDocument;
    contentFingerprint: string;
  }>;
}

export interface CommitWardResponse {
  ok: true;
  document: {
    id: number;
    uid: string;
    title: string;
    templateCode: string;
    departmentCode: string;
    patientName: string;
    patientMrn: string;
    verificationCode: string;
    status: string;
  };
  patient: {
    id: number;
    mrn: string;
    fullName: string;
    wardUnit: string;
    bedLabel: string;
  } | null;
  vaultFile: {id: number; uid: string; title: string} | null;
  wardUnit: string;
  savedAt: string;
}

export async function getAuthToken(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export async function setAuthSession(token: string, user: MobileAuthUser): Promise<void> {
  await SecureStore.setItemAsync(TOKEN_STORAGE_KEY, token);
  await SecureStore.setItemAsync(USER_STORAGE_KEY, JSON.stringify(user));
}

export async function getStoredUser(): Promise<MobileAuthUser | null> {
  try {
    const raw = await SecureStore.getItemAsync(USER_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as MobileAuthUser) : null;
  } catch {
    return null;
  }
}

export async function clearAuthSession(): Promise<void> {
  await SecureStore.deleteItemAsync(TOKEN_STORAGE_KEY);
  await SecureStore.deleteItemAsync(USER_STORAGE_KEY);
}

export async function getActiveTenantId(): Promise<number | null> {
  try {
    const raw = await SecureStore.getItemAsync(TENANT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

export async function setActiveTenantId(tenantId: number | null): Promise<void> {
  try {
    if (tenantId && Number.isInteger(tenantId) && tenantId > 0) {
      await SecureStore.setItemAsync(TENANT_STORAGE_KEY, String(tenantId));
    } else {
      await SecureStore.deleteItemAsync(TENANT_STORAGE_KEY);
    }
  } catch {
    // Non-fatal
  }
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const [token, tenantId] = await Promise.all([getAuthToken(), getActiveTenantId()]);
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (tenantId && !headers.has('X-Tenant-Id')) {
    headers.set('X-Tenant-Id', String(tenantId));
  }
  const url = path.startsWith('http') ? path : `${API_BASE_URL}${path}`;
  const res = await fetch(url, {...init, headers});
  const data = (await res.json().catch(() => ({}))) as T & {error?: string};
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data;
}

export async function loginWithStaffCredentials(
  identifier: string,
  password: string,
): Promise<
  | {mfaRequired: false; token: string; user: MobileAuthUser}
  | {mfaRequired: true; challengeToken: string; userEmail?: string}
> {
  const res = await apiRequest<{
    token?: string;
    mfaRequired?: boolean;
    challengeToken?: string;
    user?: {email: string; displayName?: string; role?: string};
  }>('/api/v1/auth/staff-login', {
    method: 'POST',
    body: JSON.stringify({identifier, password}),
  });
  if (res.mfaRequired && res.challengeToken) {
    return {
      mfaRequired: true,
      challengeToken: res.challengeToken,
      userEmail: res.user?.email,
    };
  }
  if (!res.token || !res.user) {
    throw new Error('Authentication failed. Check your credentials or Ward PIN.');
  }
  const user: MobileAuthUser = {
    email: res.user.email,
    displayName: res.user.displayName || res.user.email,
    role: res.user.role || 'CLINICIAN',
  };
  await setAuthSession(res.token, user);
  return {mfaRequired: false, token: res.token, user};
}

export async function verifyStaffMfaLogin(
  challengeToken: string,
  code: string,
): Promise<{token: string; user: MobileAuthUser}> {
  const res = await apiRequest<{
    token: string;
    user: {email: string; displayName?: string; role?: string};
  }>('/api/v1/auth/staff-mfa-verify', {
    method: 'POST',
    body: JSON.stringify({challengeToken, code}),
  });
  const user: MobileAuthUser = {
    email: res.user.email,
    displayName: res.user.displayName || res.user.email,
    role: res.user.role || 'CLINICIAN',
  };
  await setAuthSession(res.token, user);
  return {token: res.token, user};
}

export async function loginWithStaffPin(
  identifier: string,
  pin: string,
): Promise<{token: string; user: MobileAuthUser}> {
  const res = await apiRequest<{
    token: string;
    user: {email: string; displayName?: string; role?: string};
  }>('/api/v1/auth/staff-pin-login', {
    method: 'POST',
    body: JSON.stringify({identifier, pin}),
  });
  const user: MobileAuthUser = {
    email: res.user.email,
    displayName: res.user.displayName || res.user.email,
    role: res.user.role || 'CLINICIAN',
  };
  await setAuthSession(res.token, user);
  return {token: res.token, user};
}

export async function switchShiftWithPin(
  identifier: string,
  pin: string,
): Promise<{token: string; user: MobileAuthUser}> {
  const res = await apiRequest<{
    token: string;
    user: {email: string; displayName?: string; role?: string};
  }>('/api/v1/auth/pin-switch', {
    method: 'POST',
    body: JSON.stringify({identifier, pin}),
  });
  const user: MobileAuthUser = {
    email: res.user.email,
    displayName: res.user.displayName || res.user.email,
    role: res.user.role || 'CLINICIAN',
  };
  await setAuthSession(res.token, user);
  return {token: res.token, user};
}

export function setOwnWardPinMobile(pin: string, staffId?: string): Promise<{profile: Record<string, unknown>}> {
  return apiRequest('/api/v1/auth/pin', {
    method: 'POST',
    body: JSON.stringify({pin, staffId: staffId || undefined}),
  });
}

export function scanClinicalDocumentOcr(
  payload:
    | {
        fileName: string;
        mimeType: string;
        fileDataBase64: string;
        autoSplit?: boolean;
      }
    | {
        pages: Array<{fileName: string; mimeType: string; fileDataBase64: string}>;
        autoSplit?: boolean;
      },
): Promise<ScanDocumentResponse> {
  return apiRequest<ScanDocumentResponse>('/api/v1/ocr/scan-document', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchRecentOcrScans(): Promise<{
  scans: Array<{
    id: number;
    uid: string;
    title: string;
    patientName: string;
    patientMrn: string;
    wardUnit: string;
    bedLabel: string;
    documentType: string;
    verificationCode: string;
    criticalFlagCount: number;
    createdAt: string;
  }>;
}> {
  return apiRequest('/api/v1/ocr/recent-scans');
}

export interface MobilePatientRecord {
  id: number;
  mrn: string;
  fullName: string;
  dateOfBirth?: string;
  sex?: string;
  bloodGroup?: string;
  allergies?: string;
  wardUnit?: string;
  bedLabel?: string;
  phone?: string;
  address?: string;
  emergencyContact?: string;
  notes?: string;
}

export function fetchPatients(q = ''): Promise<{patients: MobilePatientRecord[]}> {
  const qs = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : '';
  return apiRequest(`/api/v1/patients${qs}`);
}

export function upsertPatientProfile(payload: {
  mrn: string;
  fullName: string;
  dateOfBirth?: string;
  sex?: string;
  phone?: string;
  address?: string;
  bloodGroup?: string;
  allergies?: string;
  wardUnit?: string;
  bedLabel?: string;
  emergencyContact?: string;
  notes?: string;
}): Promise<{patient: MobilePatientRecord}> {
  return apiRequest('/api/v1/patients', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function createDocumentRecord(payload: {
  templateCode: string;
  patientName?: string;
  patientMrn?: string;
  patientDob?: string;
  encounterNumber?: string;
  formData: Record<string, unknown>;
}): Promise<{document: {id: number; uid: string; title: string; status: string}}> {
  return apiRequest('/api/v1/documents', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateDocumentRecord(
  id: number | string,
  formData: Record<string, unknown>,
  changeSummary = 'Updated from OPES CDMS Mobile',
): Promise<{document: Record<string, unknown>}> {
  return apiRequest(`/api/v1/documents/${encodeURIComponent(String(id))}`, {
    method: 'PUT',
    body: JSON.stringify({formData, summary: changeSummary}),
  });
}

export function submitDocumentForReview(
  id: number | string,
): Promise<{document: Record<string, unknown>}> {
  return apiRequest(`/api/v1/documents/${encodeURIComponent(String(id))}/submit-review`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export function finalizeDocumentRecord(
  id: number | string,
): Promise<{document: Record<string, unknown>}> {
  return apiRequest(`/api/v1/documents/${encodeURIComponent(String(id))}/finalize`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export function commitReviewedOcrToWard(payload: {
  confirmedByClinician: true;
  templateCode: string;
  departmentCode: string;
  wardUnit: string;
  bedLabel: string;
  extracted: ExtractedClinicalDocument;
  archiveToVault: boolean;
  allowDuplicate?: boolean;
  syncMedicationsToEmar?: boolean;
  sourceFileName?: string;
  sourceMimeType?: string;
  sourceFileBase64?: string;
  sourcePages?: Array<{fileName: string; mimeType: string; fileDataBase64: string}>;
}): Promise<CommitWardResponse & {criticalAlertsCreated?: number; emarOrdersCreated?: number}> {
  return apiRequest<CommitWardResponse & {criticalAlertsCreated?: number; emarOrdersCreated?: number}>(
    '/api/v1/ocr/commit-to-ward',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export function fetchOtaServerManifest(): Promise<{
  appName: string;
  apiBaseUrl: string;
  runtimeVersion: string;
  otaChannel: string;
  capabilities: string[];
}> {
  return apiRequest('/api/v1/mobile/ota-manifest');
}

export function registerPushToken(
  expoPushToken: string,
  platform: 'ios' | 'android' | 'web' | 'unknown',
): Promise<{ok: boolean}> {
  return apiRequest('/api/v1/mobile/push-token', {
    method: 'POST',
    body: JSON.stringify({expoPushToken, platform}),
  });
}

export interface MobileNotificationItem {
  id: string;
  kind: string;
  title: string;
  subtitle: string;
  documentId: number | null;
  documentUid: string | null;
  departmentCode: string | null;
  actionRequired: boolean;
  createdAt: string;
}

export function fetchNotifications(): Promise<{
  notifications: MobileNotificationItem[];
  readIds?: string[];
}> {
  return apiRequest('/api/v1/notifications');
}

export function markNotificationsRead(ids: string[]): Promise<{ok: boolean}> {
  return apiRequest('/api/v1/notifications/read', {
    method: 'POST',
    body: JSON.stringify({ids}),
  });
}

export interface MobileVaultFile {
  id: number;
  uid: string;
  title: string;
  fileName: string;
  mimeType: string;
  departmentCode: string;
  patientMrn?: string;
  patientName?: string;
  category?: string;
  createdAt: string;
}

export function fetchVaultFiles(q = ''): Promise<{files: MobileVaultFile[]}> {
  const qs = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : '';
  return apiRequest(`/api/v1/dms/vault${qs}`);
}

export function fetchPatientTrends(mrn: string): Promise<{
  trends: {
    patientMrn: string;
    vitalPoints: Array<{
      recordedAt: string;
      bpSystolic: number | null;
      bpDiastolic: number | null;
      heartRate: number | null;
      spo2Pct: number | null;
      temperatureC: number | null;
      news2Score: number | null;
    }>;
    labSeries: Array<{
      testName: string;
      unit: string;
      points: Array<{recordedAt: string; value: number; rawValue: string; flag: string}>;
    }>;
    latestNews2: {
      score: number;
      riskBand: 'LOW' | 'LOW_MEDIUM' | 'MEDIUM' | 'HIGH';
      clinicalResponse: string;
    } | null;
  };
}> {
  return apiRequest(`/api/v1/ward-ops/patients/${encodeURIComponent(mrn)}/trends`);
}

export function transferPatientBed(
  mrn: string,
  targetWardUnit: string,
  targetBedLabel: string,
): Promise<{ok: boolean}> {
  return apiRequest(`/api/v1/ward-ops/patients/${encodeURIComponent(mrn)}/transfer`, {
    method: 'POST',
    body: JSON.stringify({targetWardUnit, targetBedLabel}),
  });
}

export function dischargePatientFromWard(
  mrn: string,
  disposition = 'Discharged Home',
): Promise<{ok: boolean}> {
  return apiRequest(`/api/v1/ward-ops/patients/${encodeURIComponent(mrn)}/discharge`, {
    method: 'POST',
    body: JSON.stringify({disposition}),
  });
}

export function signAndFinalizeDocument(
  id: number | string,
  payload: {signatureDataUrl: string; signingPin?: string; signerName?: string},
): Promise<{document: Record<string, unknown>}> {
  return apiRequest(`/api/v1/documents/${encodeURIComponent(String(id))}/finalize`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// ── Inpatient Care Hub (Ward Ops: Beds, SBAR, eMAR, Triage, CPOE) ────────────
export interface WardBedRecord {
  id: number;
  wardUnit: string;
  bedLabel: string;
  status: 'AVAILABLE' | 'OCCUPIED' | 'CLEANING' | 'ISOLATION' | 'MAINTENANCE';
  isolationType?: string;
  patientMrn?: string | null;
  patientName?: string | null;
  notes?: string;
  updatedAt?: string;
}

export function fetchWardBeds(ward = ''): Promise<{beds: WardBedRecord[]}> {
  const qs = ward.trim() ? `?ward=${encodeURIComponent(ward.trim())}` : '';
  return apiRequest(`/api/v1/ward-ops/beds${qs}`);
}

export function updateWardBedStatus(payload: {
  wardUnit: string;
  bedLabel: string;
  status: WardBedRecord['status'];
  isolationType?: string;
  notes?: string;
}): Promise<{bed: WardBedRecord}> {
  return apiRequest('/api/v1/ward-ops/beds/status', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export interface SbarHandoverRecord {
  id: number;
  wardUnit: string;
  bedLabel?: string;
  patientMrn?: string;
  patientName: string;
  shiftLabel?: string;
  acuity: 'STABLE' | 'WATCH' | 'UNSTABLE' | 'CRITICAL';
  situation: string;
  background?: string;
  assessment?: string;
  recommendation?: string;
  authoredBy?: string;
  acknowledgedBy?: string | null;
  acknowledgedAt?: string | null;
  createdAt: string;
}

export function fetchSbarHandovers(ward = ''): Promise<{handovers: SbarHandoverRecord[]}> {
  const qs = ward.trim() ? `?ward=${encodeURIComponent(ward.trim())}` : '';
  return apiRequest(`/api/v1/ward-ops/sbar${qs}`);
}

export function createSbarHandover(payload: {
  wardUnit: string;
  bedLabel?: string;
  patientMrn?: string;
  patientName: string;
  shiftLabel?: string;
  acuity: SbarHandoverRecord['acuity'];
  situation: string;
  background?: string;
  assessment?: string;
  recommendation?: string;
}): Promise<{handover: SbarHandoverRecord}> {
  return apiRequest('/api/v1/ward-ops/sbar', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function acknowledgeSbarHandover(id: number): Promise<{handover: SbarHandoverRecord}> {
  return apiRequest(`/api/v1/ward-ops/sbar/${id}/acknowledge`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export interface EmarOrderRecord {
  id: number;
  patientMrn: string;
  patientName: string;
  wardUnit: string;
  bedLabel?: string;
  medication: string;
  dose?: string;
  route?: string;
  frequency?: string;
  scheduledTime?: string;
  status: 'DUE' | 'DISPENSED' | 'GIVEN' | 'HELD' | 'REFUSED';
  pharmacyStatus?: string;
  barcodeVerified?: boolean;
  administeredBy?: string | null;
  administeredAt?: string | null;
  notes?: string;
}

export function fetchEmarOrders(mrn = ''): Promise<{orders: EmarOrderRecord[]}> {
  const qs = mrn.trim() ? `?mrn=${encodeURIComponent(mrn.trim())}` : '';
  return apiRequest(`/api/v1/ward-ops/emar${qs}`);
}

export function createEmarOrder(payload: {
  patientMrn: string;
  patientName: string;
  wardUnit: string;
  bedLabel?: string;
  medication: string;
  dose?: string;
  route?: string;
  frequency?: string;
  scheduledTime?: string;
}): Promise<{order: EmarOrderRecord}> {
  return apiRequest('/api/v1/ward-ops/emar', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function administerEmarOrder(
  id: number,
  payload: {
    status: EmarOrderRecord['status'];
    pharmacyStatus?: 'PENDING' | 'VERIFIED' | 'DISPENSED';
    barcodeVerified?: boolean;
    notes?: string;
  },
): Promise<{order: EmarOrderRecord}> {
  return apiRequest(`/api/v1/ward-ops/emar/${id}/administer`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export interface TriageAppointmentRecord {
  id: number;
  patientMrn?: string;
  patientName: string;
  departmentCode: string;
  providerName?: string;
  appointmentTime?: string;
  visitType: 'OUTPATIENT' | 'EMERGENCY_TRIAGE' | 'FOLLOW_UP' | 'PROCEDURE';
  esiLevel: 1 | 2 | 3 | 4 | 5;
  chiefComplaint?: string;
  vitalsSummary?: string;
  status: 'SCHEDULED' | 'CHECKED_IN' | 'TRIAGED' | 'IN_CONSULT' | 'COMPLETED' | 'NO_SHOW';
  roomLabel?: string;
}

export function fetchTriageAppointments(): Promise<{entries: TriageAppointmentRecord[]}> {
  return apiRequest('/api/v1/ward-ops/appointments');
}

export function createTriageAppointment(payload: {
  patientMrn?: string;
  patientName: string;
  departmentCode: string;
  providerName?: string;
  appointmentTime?: string;
  visitType: TriageAppointmentRecord['visitType'];
  esiLevel: 1 | 2 | 3 | 4 | 5;
  chiefComplaint?: string;
  vitalsSummary?: string;
  status?: TriageAppointmentRecord['status'];
  roomLabel?: string;
}): Promise<{entry: TriageAppointmentRecord}> {
  return apiRequest('/api/v1/ward-ops/appointments', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateTriageAppointment(
  id: number,
  payload: Partial<Pick<TriageAppointmentRecord, 'status' | 'esiLevel' | 'roomLabel' | 'vitalsSummary' | 'providerName'>>,
): Promise<{entry: TriageAppointmentRecord}> {
  return apiRequest(`/api/v1/ward-ops/appointments/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export interface CpoeOrderRecord {
  id: number;
  orderNumber?: string;
  patientMrn: string;
  patientName: string;
  wardUnit: string;
  category: 'LAB' | 'RADIOLOGY' | 'PATHOLOGY' | 'CARDIOLOGY';
  testName: string;
  priority: 'ROUTINE' | 'URGENT' | 'STAT';
  status: 'ORDERED' | 'COLLECTED' | 'IN_LAB' | 'RESULTED' | 'CRITICAL_ACK';
  specimenId?: string;
  resultSummary?: string;
  isCritical?: boolean;
  criticalCallbackLog?: string;
  orderedBy?: string;
  createdAt?: string;
}

export function fetchCpoeOrders(mrn = ''): Promise<{orders: CpoeOrderRecord[]}> {
  const qs = mrn.trim() ? `?mrn=${encodeURIComponent(mrn.trim())}` : '';
  return apiRequest(`/api/v1/ward-ops/orders${qs}`);
}

export function createCpoeOrder(payload: {
  patientMrn: string;
  patientName: string;
  wardUnit: string;
  category: CpoeOrderRecord['category'];
  testName: string;
  priority: CpoeOrderRecord['priority'];
}): Promise<{order: CpoeOrderRecord}> {
  return apiRequest('/api/v1/ward-ops/orders', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateCpoeOrder(
  id: number,
  payload: {
    status?: CpoeOrderRecord['status'];
    specimenId?: string;
    resultSummary?: string;
    isCritical?: boolean;
    criticalCallbackLog?: string;
  },
): Promise<{order: CpoeOrderRecord}> {
  return apiRequest(`/api/v1/ward-ops/orders/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

// ── Pharmacy Inventory & Formulary Stock ─────────────────────────────────────
export interface PharmacyStockItem {
  id: number;
  sku: string;
  medicationName: string;
  genericName: string;
  category: string;
  strength: string;
  unit: string;
  stockQty: number;
  reorderLevel: number;
  lotNumber: string;
  expiryDate: string;
  location: string;
  updatedAt: string;
}

export function fetchPharmacyInventory(q = ''): Promise<{
  items: PharmacyStockItem[];
  lowStockCount: number;
  expiringSoonCount: number;
}> {
  const qs = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : '';
  return apiRequest(`/api/v1/pharmacy/inventory${qs}`);
}

export function upsertPharmacyStockItem(payload: {
  sku?: string;
  medicationName: string;
  genericName?: string;
  category?: string;
  strength?: string;
  unit?: string;
  stockQty: number;
  reorderLevel?: number;
  lotNumber?: string;
  expiryDate?: string;
  location?: string;
}): Promise<{item: PharmacyStockItem}> {
  return apiRequest('/api/v1/pharmacy/inventory', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function adjustPharmacyStock(
  id: number,
  delta: number,
  reason = 'Dispensed from mobile pharmacy queue',
): Promise<{item: PharmacyStockItem}> {
  return apiRequest(`/api/v1/pharmacy/inventory/${id}/adjust`, {
    method: 'PATCH',
    body: JSON.stringify({delta, reason}),
  });
}

// ── Patient SMS & WhatsApp Clinical Messaging ────────────────────────────────
export interface MessagingGatewayStatus {
  configured: boolean;
  provider: string;
  whatsappEnabled?: boolean;
}

export function fetchMessagingStatus(): Promise<{messaging: MessagingGatewayStatus}> {
  return apiRequest('/api/v1/ops/messaging-status');
}

export function sendPatientSmsOrWhatsapp(payload: {
  to: string;
  body: string;
  channel: 'SMS' | 'WHATSAPP';
}): Promise<{delivered: boolean; provider: string; sid?: string; error?: string}> {
  return apiRequest('/api/v1/ops/send-sms', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// ── Hospital Executive Analytics & Pilot Setup Branding ──────────────────────
export interface HospitalAnalyticsSummary {
  totalDocuments?: number;
  finalizedDocuments?: number;
  pendingReviewCount?: number;
  totalPatients?: number;
  totalTemplates?: number;
  byStatus?: Array<{status: string; count: number}>;
  byDepartment?: Array<{departmentCode: string; count: number}>;
  dailyTrend?: Array<{date: string; count: number}>;
}

export function fetchHospitalAnalytics(days = 30): Promise<HospitalAnalyticsSummary> {
  return apiRequest(`/api/v1/analytics?days=${days}`);
}

export interface HospitalBrandingInfo {
  hospitalName: string;
  tagline?: string;
  address?: string;
  phone?: string;
  email?: string;
  healthDistrict?: string;
  healthArea?: string;
  primaryColor?: string;
}

export function fetchHospitalBranding(): Promise<{branding: HospitalBrandingInfo}> {
  return apiRequest('/api/v1/branding');
}

export function updateHospitalBranding(payload: Partial<HospitalBrandingInfo>): Promise<{branding: HospitalBrandingInfo}> {
  return apiRequest('/api/v1/branding', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

// ── Hospital Billing & Insurance Claims (RCM) ────────────────────────────────
export interface RcmSummary {
  totalBilled: number;
  totalCollected: number;
  totalOutstanding: number;
  totalInvoices: number;
  pendingClaims: number;
  approvedClaims: number;
  currency?: string;
}

export interface RcmInvoiceRecord {
  id: number;
  invoiceNumber: string;
  patientMrn: string;
  patientName: string;
  departmentCode: string;
  payerType: 'CASH' | 'CNPS' | 'NHIS' | 'MUTUELLE' | 'PRIVATE_INSURANCE' | 'MTN_MOMO';
  payerName?: string;
  currency: string;
  totalAmount: number;
  amountPaid: number;
  balanceDue: number;
  status: string;
  createdAt: string;
}

export interface RcmClaimRecord {
  id: number;
  claimNumber: string;
  invoiceId: number;
  invoiceNumber?: string;
  patientName?: string;
  patientMrn?: string;
  payerName?: string;
  memberNumber?: string;
  icd10Codes?: string[];
  claimedAmount: number;
  approvedAmount: number;
  status: string;
  denialReason?: string;
  createdAt: string;
}

export function fetchRcmSummary(): Promise<{summary: RcmSummary}> {
  return apiRequest('/api/v1/rcm/summary');
}

export function fetchRcmInvoices(status = ''): Promise<{invoices: RcmInvoiceRecord[]}> {
  const qs = status ? `?status=${encodeURIComponent(status)}` : '';
  return apiRequest(`/api/v1/rcm/invoices${qs}`);
}

export function createRcmInvoice(payload: {
  patientMrn: string;
  patientName: string;
  departmentCode: string;
  payerType: RcmInvoiceRecord['payerType'];
  payerName?: string;
  currency?: string;
  insuranceCoverageRatio?: number;
  lineItems: Array<{code: string; description: string; qty: number; unitPrice: number}>;
}): Promise<{invoice: RcmInvoiceRecord}> {
  return apiRequest('/api/v1/rcm/invoices', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function recordRcmPayment(invoiceId: number, amount: number): Promise<{invoice: RcmInvoiceRecord}> {
  return apiRequest(`/api/v1/rcm/invoices/${invoiceId}/record-payment`, {
    method: 'POST',
    body: JSON.stringify({amount}),
  });
}

export function fetchRcmClaims(): Promise<{claims: RcmClaimRecord[]}> {
  return apiRequest('/api/v1/rcm/claims');
}

export function submitRcmClaim(payload: {
  invoiceId: number;
  memberNumber?: string;
  icd10Codes?: string[];
}): Promise<{claim: RcmClaimRecord}> {
  return apiRequest('/api/v1/rcm/claims', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateRcmClaimStatus(
  claimId: number,
  payload: {
    status: 'IN_REVIEW' | 'APPROVED' | 'PARTIAL' | 'REJECTED' | 'SETTLED';
    approvedAmount?: number;
    denialReason?: string;
  },
): Promise<{claim: RcmClaimRecord}> {
  return apiRequest(`/api/v1/rcm/claims/${claimId}/status`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

// ── Global Search, Template Schemas, Campuses & Clinician Profile ────────────
export interface GlobalSearchResponse {
  query: string;
  patients?: Array<{id: number; mrn: string; fullName: string; wardUnit?: string; bedLabel?: string}>;
  documents?: Array<{id: number; uid: string; title: string; patientName?: string; status: string}>;
  templates?: Array<{code: string; title: string; departmentCode: string; pageSize?: string}>;
  vaultFiles?: Array<{id: number; uid: string; title: string; fileName: string; departmentCode?: string}>;
}

export function fetchGlobalSearch(q: string): Promise<GlobalSearchResponse> {
  return apiRequest(`/api/v1/search?q=${encodeURIComponent(q.trim())}&scope=ALL&limit=10`);
}

export interface MobileTemplateField {
  id: string;
  label: string;
  type: string;
  placeholder?: string;
  required?: boolean;
  options?: string[];
  unit?: string;
}

export interface MobileTemplateSection {
  id?: string;
  title: string;
  description?: string;
  fields: MobileTemplateField[];
}

export interface MobileTemplateDetail {
  code: string;
  title: string;
  departmentCode: string;
  documentType: string;
  pageSize?: string;
  description?: string;
  schemaJson?: {
    sections?: MobileTemplateSection[];
  };
}

export function fetchTemplateDetail(code: string): Promise<{template: MobileTemplateDetail}> {
  return apiRequest(`/api/v1/templates/${encodeURIComponent(code)}`);
}

export interface MobileInstitutionCampus {
  id: number;
  name: string;
  slug: string;
  region?: string;
  isActive: boolean;
}

export function fetchInstitutions(): Promise<{institutions: MobileInstitutionCampus[]}> {
  return apiRequest('/api/v1/institutions');
}

export interface MobileClinicianProfile {
  uid: string;
  email: string;
  displayName: string;
  role: string;
  departmentCode?: string | null;
  jobTitle?: string;
  facility?: string;
  education?: string;
  licenseNumber?: string;
  licensingBody?: string;
  phone?: string;
  signatureDataUrl?: string;
}

export function fetchAccountProfile(): Promise<{profile: MobileClinicianProfile}> {
  return apiRequest('/api/v1/account');
}

export function updateAccountProfile(payload: {
  displayName: string;
  role: string;
  departmentCode?: string | null;
  jobTitle?: string;
  facility?: string;
  education?: string;
  licenseNumber?: string;
  licensingBody?: string;
  phone?: string;
  signatureDataUrl?: string;
}): Promise<{profile: MobileClinicianProfile}> {
  return apiRequest('/api/v1/account', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

// ── Specialty Operations (v1.5–v1.7: Radiology, OR, Blood Bank, Referrals) ──
export interface MobileRadiologyOrder {
  id: number;
  accessionNumber: string;
  patientMrn: string;
  patientName: string;
  modality: string;
  bodyPart: string;
  priority: string;
  status: string;
  impression?: string;
  criticalFlag?: boolean;
}

export interface MobileSurgicalCase {
  id: number;
  caseNumber: string;
  patientMrn: string;
  patientName: string;
  procedureName: string;
  theatreRoom: string;
  surgeonName: string;
  scheduledAt: string;
  status: string;
  whoSignInDone: boolean;
  whoTimeOutDone: boolean;
  whoSignOutDone: boolean;
}

export interface MobileBloodUnit {
  id: number;
  unitCode: string;
  bloodGroup: string;
  component: string;
  volumeMl: number;
  expiryDate: string;
  status: string;
  reservedForName?: string;
  reactionFlag?: boolean;
}

export interface MobileAmbulanceReferral {
  id: number;
  transferCode: string;
  direction: string;
  patientName: string;
  originatingUnit: string;
  destinationFacility: string;
  urgency: string;
  ambulanceUnit?: string;
  status: string;
}

export function fetchRadiologyOrders(): Promise<{orders: MobileRadiologyOrder[]}> {
  return apiRequest('/api/v1/radiology/orders');
}

export function fetchSurgicalCases(): Promise<{cases: MobileSurgicalCase[]}> {
  return apiRequest('/api/v1/specialty/or-cases');
}

export function fetchBloodBankUnits(): Promise<{units: MobileBloodUnit[]}> {
  return apiRequest('/api/v1/specialty/blood-bank');
}

export function fetchAmbulanceReferrals(): Promise<{referrals: MobileAmbulanceReferral[]}> {
  return apiRequest('/api/v1/clinical/ambulance-referrals');
}

// ── Command Wallboard, Safety Incidents & Housekeeping (v1.9.0 Mobile Parity) ──
export interface MobileWallboardSummary {
  generatedAt: string;
  orActive: number;
  orTotal: number;
  whoCompliancePct: number;
  bloodAvailable: number;
  bloodReactions: number;
  radPending: number;
  radCritical: number;
  icuTracked: number;
  ambulancesEnRoute: number;
  ipcCompliancePct: number;
  haiActiveCases: number;
  pendingBookings: number;
  backupsCount: number;
  netSurplusXaf: number;
}

export interface MobileSafetyIncident {
  id: number;
  incidentCode: string;
  category: string;
  severity: string;
  wardUnit: string;
  patientName?: string;
  description: string;
  correctiveAction?: string;
  status: string;
}

export interface MobileHousekeepingTask {
  id: number;
  wardUnit: string;
  bedLabel: string;
  taskType: string;
  checklistSummary: string;
  chlorinePpm: number;
  status: string;
  assignedTo?: string;
}

export function fetchWallboardSummary(): Promise<MobileWallboardSummary> {
  return apiRequest('/api/v1/wallboard/summary');
}

export function fetchSafetyIncidents(): Promise<{incidents: MobileSafetyIncident[]}> {
  return apiRequest('/api/v1/quality/incidents');
}

export function fetchHousekeepingTasks(): Promise<{tasks: MobileHousekeepingTask[]}> {
  return apiRequest('/api/v1/facility/housekeeping');
}

export function verifyHousekeepingClean(id: number): Promise<{task: MobileHousekeepingTask}> {
  return apiRequest(`/api/v1/facility/housekeeping/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({status: 'VERIFIED_CLEAN'}),
  });
}
