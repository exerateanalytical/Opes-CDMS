import {useLanguage} from '../contexts/LanguageContext.tsx';
import {useState} from 'react';
import {CheckCircle2, KeyRound, Lock, RefreshCw, UserCheck, X} from 'lucide-react';
import {authFetch, setStaffSession} from '../lib/firebase.ts';
import type {UserProfile} from '../shared/types.ts';

interface StaffPinSwitcherModalProps {
  currentUser: UserProfile | null;
  language: 'en' | 'fr';
  onClose: () => void;
  onSwitched: (profile: UserProfile) => void;
  onToast: (message: string) => void;
}

export function StaffPinSwitcherModal({
  currentUser,
  language,
  onClose,
  onSwitched,
  onToast,
}: StaffPinSwitcherModalProps) {
  const {t} = useLanguage();
  const isFr = language === 'fr';
  const [mode, setMode] = useState<'switch' | 'set_pin'>('switch');
  const [identifier, setIdentifier] = useState('');
  const [pin, setPin] = useState('');
  const [newStaffId, setNewStaffId] = useState(currentUser?.staffId ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handlePinDigit = (digit: string) => {
    if (pin.length < 6) setPin((p) => p + digit);
  };

  const handleSwitchUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!identifier.trim() || !/^\d{4,6}$/.test(pin.trim())) {
      setError(
        isFr
          ? 'Entrez l’ID Personnel ou Email et un code PIN à 4–6 chiffres.'
          : 'Enter Staff ID or Email and a 4–6 digit ward PIN.',
      );
      return;
    }
    setBusy(true);
    try {
      const res = await authFetch('/api/v1/auth/pin-switch', {
        method: 'POST',
        body: JSON.stringify({identifier: identifier.trim(), pin: pin.trim()}),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as {error?: string};
        throw new Error(body.error ?? 'PIN switch failed.');
      }
      const data = (await res.json()) as {token: string; profile: UserProfile};
      setStaffSession(data.token, data.profile);
      onSwitched(data.profile);
      onToast(
        isFr
          ? `Session basculée vers ${data.profile.displayName} (${data.profile.role}).`
          : `Switched ward operator to ${data.profile.displayName} (${data.profile.role}).`,
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify Ward PIN.');
    } finally {
      setBusy(false);
    }
  };

  const handleSetOwnPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!/^\d{4,6}$/.test(pin.trim())) {
      setError(isFr ? 'Le PIN doit contenir 4 à 6 chiffres.' : 'Ward PIN must be 4 to 6 digits.');
      return;
    }
    setBusy(true);
    try {
      const res = await authFetch('/api/v1/auth/pin', {
        method: 'POST',
        body: JSON.stringify({
          pin: pin.trim(),
          staffId: newStaffId.trim() || undefined,
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as {error?: string};
        throw new Error(body.error ?? 'Unable to save Ward PIN.');
      }
      const data = (await res.json()) as {profile: UserProfile};
      onSwitched(data.profile);
      onToast(
        isFr
          ? 'Votre PIN de garde a été enregistré avec succès.'
          : 'Your fast ward PIN is now active.',
      );
      setPin('');
      setMode('switch');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save PIN.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy/45 p-4">
      <div className="w-full max-w-md bg-white border border-slate-300 rounded-sm overflow-hidden">
        <div className="px-5 py-3.5 bg-navy text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#14B8A6]" />
            <div>
              <h2 className="text-sm font-bold">
                {isFr ? 'Bascule Rapide Poste de Soins (PIN)' : t('wsx.pinSwitchTitle')}
              </h2>
              <p className="text-xs text-slate-300">
                {isFr
                  ? `Opérateur actuel : ${currentUser?.displayName ?? 'Session'}`
                  : `Active operator: ${currentUser?.displayName ?? 'Session'}`}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose}>
            <X className="w-4 h-4 text-slate-300 hover:text-white" />
          </button>
        </div>

        <div className="flex border-b border-slate-200 bg-slate-50 text-xs font-bold">
          <button
            type="button"
            onClick={() => {
              setMode('switch');
              setPin('');
              setError(null);
            }}
            className={`flex-1 py-2.5 flex items-center justify-center gap-1.5 cursor-pointer border-b-2 ${
              mode === 'switch'
                ? 'border-navy text-navy bg-white'
                : 'border-transparent text-slate-500'
            }`}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            {isFr ? 'Changer d’utilisateur' : 'Switch Staff (PIN)'}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('set_pin');
              setPin('');
              setError(null);
            }}
            className={`flex-1 py-2.5 flex items-center justify-center gap-1.5 cursor-pointer border-b-2 ${
              mode === 'set_pin'
                ? 'border-navy text-navy bg-white'
                : 'border-transparent text-slate-500'
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
            {isFr ? 'Configurer mon PIN' : 'Set My Ward PIN'}
          </button>
        </div>

        <form
          onSubmit={(e) => void (mode === 'switch' ? handleSwitchUser(e) : handleSetOwnPin(e))}
          className="p-5 space-y-4 text-xs"
        >
          {error && (
            <div className="border border-rose-200 bg-rose-50 text-rose-800 px-3 py-2 rounded-sm">
              {error}
            </div>
          )}

          {mode === 'switch' ? (
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {isFr ? 'Matricule / Staff ID ou Email' : 'Staff ID or Email'}
              </label>
              <input
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="e.g., RN-104 or nurse@hospital.org"
                className="w-full border border-slate-300 px-3 py-2 rounded-sm focus:border-navy focus:outline-none"
              />
            </div>
          ) : (
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {isFr ? 'Votre Matricule / Staff ID (optionnel)' : 'Your Staff ID Badge (optional)'}
              </label>
              <input
                type="text"
                value={newStaffId}
                onChange={(e) => setNewStaffId(e.target.value.toUpperCase())}
                placeholder="e.g., MD-001"
                className="w-full border border-slate-300 px-3 py-2 rounded-sm font-mono uppercase focus:border-navy focus:outline-none"
              />
            </div>
          )}

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              {mode === 'switch'
                ? isFr
                  ? 'Code PIN de Garde (4–6 chiffres)'
                  : 'Ward PIN (4–6 digits)'
                : isFr
                  ? 'Nouveau Code PIN (4–6 chiffres)'
                  : 'New Ward PIN (4–6 digits)'}
            </label>
            <input
              type="password"
              inputMode="numeric"
              pattern="\d{4,6}"
              maxLength={6}
              required
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="••••"
              className="w-full border border-slate-300 px-3 py-2 rounded-sm font-mono text-center text-lg tracking-[0.45em]"
            />
          </div>

          {/* Touch-friendly Ward Terminal Keypad */}
          <div className="grid grid-cols-3 gap-2">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'Clear', '0', '⌫'].map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  if (key === 'Clear') setPin('');
                  else if (key === '⌫') setPin((p) => p.slice(0, -1));
                  else handlePinDigit(key);
                }}
                className="py-2.5 border border-slate-300 bg-slate-50 hover:bg-slate-100 font-mono font-bold text-sm text-navy rounded-sm cursor-pointer"
              >
                {key}
              </button>
            ))}
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 bg-navy text-white font-bold text-xs rounded-sm hover:bg-navy-hover disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
          >
            {mode === 'switch' ? <UserCheck className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
            {busy
              ? isFr
                ? 'Vérification…'
                : 'Verifying…'
              : mode === 'switch'
                ? isFr
                  ? 'Basculer l’Opérateur'
                  : 'Switch Ward Operator'
                : isFr
                  ? 'Enregistrer Mon PIN'
                  : 'Save My Ward PIN'}
          </button>
        </form>
      </div>
    </div>
  );
}
