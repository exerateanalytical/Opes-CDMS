import {useEffect, useState} from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  LogOut,
  QrCode,
  Receipt,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';

interface PatientPortalDashboardData {
  hospitalName: string;
  patient: {
    mrn: string;
    opesHealthId: string;
    fullName: string;
    dateOfBirth: string;
    sex: string;
    bloodGroup: string;
    allergies: string;
    phone: string;
    email: string;
    insuranceProvider: string;
    insuranceMemberNo: string;
  };
  documents: Array<{
    uid: string;
    title: string;
    templateCode: string;
    departmentCode: string;
    documentType: string;
    status: string;
    verificationCode: string;
    authorName: string;
    updatedAt: string;
  }>;
  imagingStudies: Array<{
    studyCode: string;
    modality: string;
    studyDescription: string;
    radiologistFindings: string;
    studyDate: string;
    viewerLaunchUrl: string;
  }>;
  invoices: Array<{
    invoiceNumber: string;
    payerType: string;
    payerName: string;
    currency: string;
    subtotalAmount: number;
    insuranceCoveredAmount: number;
    patientDueAmount: number;
    paidAmount: number;
    status: string;
    createdAt: string;
  }>;
}

const PORTAL_TOKEN_KEY = 'opes_patient_portal_token_v1';

interface PatientPortalViewProps {
  onOpenVerifyCode?: (code: string) => void;
}

export function PatientPortalView({onOpenVerifyCode}: PatientPortalViewProps) {
  const [token, setToken] = useState<string>(() => {
    try {
      return localStorage.getItem(PORTAL_TOKEN_KEY) || '';
    } catch {
      return '';
    }
  });
  const [identifier, setIdentifier] = useState('');
  const [dob, setDob] = useState('');
  const [challenge, setChallenge] = useState<{
    challengeUid: string;
    patientName: string;
    contactHint: string;
    demoOtpPreview?: string;
  } | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dashboard, setDashboard] = useState<PatientPortalDashboardData | null>(null);

  const loadDashboard = async (bearer: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/patient-portal/me', {
        headers: {Authorization: `Bearer ${bearer}`},
      });
      if (!res.ok) {
        if (res.status === 401) {
          localStorage.removeItem(PORTAL_TOKEN_KEY);
          setToken('');
          setDashboard(null);
        }
        return;
      }
      const data = (await res.json()) as PatientPortalDashboardData;
      setDashboard(data);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (token) void loadDashboard(token);
  }, [token]);

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/patient-portal/request-otp', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({identifier: identifier.trim(), dateOfBirth: dob.trim()}),
      });
      const data = (await res.json()) as {
        error?: string;
        challengeUid?: string;
        patientName?: string;
        contactHint?: string;
        demoOtpPreview?: string;
      };
      if (!res.ok || !data.challengeUid) {
        setError(data.error || 'Unable to verify patient record.');
        return;
      }
      setChallenge({
        challengeUid: data.challengeUid,
        patientName: data.patientName || 'Patient',
        contactHint: data.contactHint || 'Registered chart',
        demoOtpPreview: data.demoOtpPreview,
      });
      if (data.demoOtpPreview) setOtpCode(data.demoOtpPreview);
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!challenge) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/patient-portal/verify-otp', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({challengeUid: challenge.challengeUid, otpCode: otpCode.trim()}),
      });
      const data = (await res.json()) as {error?: string; token?: string};
      if (!res.ok || !data.token) {
        setError(data.error || 'Invalid verification code.');
        return;
      }
      localStorage.setItem(PORTAL_TOKEN_KEY, data.token);
      setToken(data.token);
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadRecord = async (uid: string) => {
    if (!token) return;
    const res = await fetch(`/api/v1/patient-portal/documents/${encodeURIComponent(uid)}`, {
      headers: {Authorization: `Bearer ${token}`},
    });
    if (!res.ok) return;
    const data = await res.json();
    const blob = new Blob([JSON.stringify(data, null, 2)], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${uid}-patient-copy.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleLogout = () => {
    localStorage.removeItem(PORTAL_TOKEN_KEY);
    setToken('');
    setDashboard(null);
    setChallenge(null);
    setOtpCode('');
  };

  return (
    <div className="max-w-[1100px] mx-auto px-4 sm:px-6 lg:px-10 py-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-teal-700">
            <ShieldCheck className="w-4 h-4" />
            <span>Patient Health Portal</span>
          </div>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-navy tracking-tight">
            {dashboard ? `Welcome, ${dashboard.patient.fullName}` : 'Access Your Clinical Records & Lab Results'}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {dashboard
              ? `${dashboard.hospitalName} · MRN ${dashboard.patient.mrn}${dashboard.patient.opesHealthId ? ` · Health ID ${dashboard.patient.opesHealthId}` : ''}`
              : 'Sign in securely with your hospital MRN or OPES Health ID and one-time verification code.'}
          </p>
        </div>
        {dashboard && (
          <button
            type="button"
            onClick={handleLogout}
            className="h-9 px-3.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:border-navy inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        )}
      </div>

      {!dashboard ? (
        <div className="max-w-md mx-auto bg-white border border-slate-200 rounded-md p-6 space-y-5">
          {error && (
            <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {!challenge ? (
            <form onSubmit={(e) => void handleRequestOtp(e)} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Hospital MRN or OPES Health ID
                </label>
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="e.g. MRN-847291"
                  className="w-full h-10 rounded-md border border-slate-300 px-3 text-sm font-mono text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Date of Birth
                </label>
                <input
                  type="date"
                  value={dob}
                  onChange={(e) => setDob(e.target.value)}
                  className="w-full h-10 rounded-md border border-slate-300 px-3 text-sm text-slate-900"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full h-10 rounded-md bg-navy text-white text-sm font-semibold hover:bg-navy-hover disabled:opacity-60 cursor-pointer"
              >
                {busy ? 'Checking record…' : 'Send One-Time Verification Code'}
              </button>
            </form>
          ) : (
            <form onSubmit={(e) => void handleVerifyOtp(e)} className="space-y-4">
              <div className="rounded-md border border-teal-200 bg-teal-50 p-3 text-xs text-teal-950 space-y-1">
                <div className="font-bold">Verification code ready for {challenge.patientName}</div>
                <div>Destination: {challenge.contactHint}</div>
                {challenge.demoOtpPreview && (
                  <div className="font-mono font-bold text-navy pt-1">
                    Demo OTP Code: {challenge.demoOtpPreview}
                  </div>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  6-Digit Verification Code
                </label>
                <input
                  type="text"
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="123456"
                  className="w-full h-11 rounded-md border border-slate-300 px-3 text-center font-mono text-lg tracking-[0.25em] text-slate-900"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full h-10 rounded-md bg-navy text-white text-sm font-semibold hover:bg-navy-hover disabled:opacity-60 cursor-pointer"
              >
                {busy ? 'Verifying…' : 'Open My Health Records'}
              </button>
              <button
                type="button"
                onClick={() => setChallenge(null)}
                className="w-full text-xs text-slate-500 hover:text-navy cursor-pointer"
              >
                Use a different MRN
              </button>
            </form>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="bg-white border border-slate-200 rounded-md p-4">
              <div className="text-xs font-semibold text-slate-500">Clinical Documents</div>
              <div className="mt-1 font-display text-2xl font-bold text-navy tabular-nums">
                {dashboard.documents.length}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-md p-4">
              <div className="text-xs font-semibold text-slate-500">Blood Group &amp; Sex</div>
              <div className="mt-1 font-display text-lg font-bold text-navy">
                {dashboard.patient.bloodGroup || 'Unknown'} · {dashboard.patient.sex || 'N/A'}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-md p-4">
              <div className="text-xs font-semibold text-slate-500">Recorded Allergies</div>
              <div className="mt-1 text-sm font-bold text-red-700 truncate">
                {dashboard.patient.allergies || 'No Known Allergies'}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-md p-4">
              <div className="text-xs font-semibold text-slate-500">Insurance / Coverage</div>
              <div className="mt-1 text-sm font-bold text-navy truncate">
                {dashboard.patient.insuranceProvider || 'Self-Pay'}
              </div>
            </div>
          </div>

          {/* Clinical Documents & Results */}
          <section className="bg-white border border-slate-200 rounded-md overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <div className="inline-flex items-center gap-2 text-sm font-bold text-navy">
                <FileText className="w-4 h-4 text-blue-600" />
                <span>Verified Visits, Labs &amp; Certificates</span>
              </div>
            </div>
            {dashboard.documents.length === 0 ? (
              <div className="p-6 text-sm text-slate-500">No finalized documents are attached to your record yet.</div>
            ) : (
              <div className="divide-y divide-slate-100">
                {dashboard.documents.map((doc) => (
                  <div key={doc.uid} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-navy">{doc.uid}</span>
                        <span className="text-sm font-semibold text-slate-900">{doc.title}</span>
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {doc.status}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500">
                        {doc.departmentCode} · {doc.authorName} · Updated {new Date(doc.updatedAt).toLocaleDateString()}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {onOpenVerifyCode && (
                        <button
                          type="button"
                          onClick={() => onOpenVerifyCode(doc.verificationCode)}
                          className="h-8 px-2.5 rounded-md border border-slate-300 text-xs font-semibold text-navy hover:border-navy inline-flex items-center gap-1 cursor-pointer"
                        >
                          <QrCode className="w-3.5 h-3.5 text-teal-600" />
                          <span>Verify Seal</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleDownloadRecord(doc.uid)}
                        className="h-8 px-2.5 rounded-md bg-navy text-white text-xs font-semibold hover:bg-navy-hover inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Imaging Studies & Billing */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <section className="bg-white border border-slate-200 rounded-md overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 inline-flex items-center gap-2 text-sm font-bold text-navy w-full">
                <ImageIcon className="w-4 h-4 text-indigo-600" />
                <span>Radiology &amp; Imaging Studies</span>
              </div>
              {dashboard.imagingStudies.length === 0 ? (
                <div className="p-5 text-xs text-slate-500">No DICOM imaging studies linked.</div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {dashboard.imagingStudies.map((st) => (
                    <div key={st.studyCode} className="px-5 py-3 flex items-start justify-between gap-3">
                      <div className="space-y-0.5">
                        <div className="text-xs font-bold text-navy">
                          {st.modality} · {st.studyDescription || st.studyCode}
                        </div>
                        <div className="text-xs text-slate-600">{st.radiologistFindings || 'Report attached in chart'}</div>
                      </div>
                      {st.viewerLaunchUrl && (
                        <a
                          href={st.viewerLaunchUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-semibold text-teal-700 inline-flex items-center gap-1 shrink-0"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          View
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="bg-white border border-slate-200 rounded-md overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 inline-flex items-center gap-2 text-sm font-bold text-navy w-full">
                <Receipt className="w-4 h-4 text-emerald-600" />
                <span>Statements &amp; Insurance Coverage</span>
              </div>
              {dashboard.invoices.length === 0 ? (
                <div className="p-5 text-xs text-slate-500">No billing statements issued yet.</div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {dashboard.invoices.map((inv) => (
                    <div key={inv.invoiceNumber} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
                      <div>
                        <div className="font-mono font-bold text-navy">{inv.invoiceNumber}</div>
                        <div className="text-slate-500">{inv.payerName} · {inv.status}</div>
                      </div>
                      <div className="text-right tabular-nums">
                        <div className="font-bold text-slate-900">
                          {inv.patientDueAmount.toLocaleString()} {inv.currency} due
                        </div>
                        <div className="text-slate-500">
                          Paid: {inv.paidAmount.toLocaleString()} / Covered: {inv.insuranceCoveredAmount.toLocaleString()}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
