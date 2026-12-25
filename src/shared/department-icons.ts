import type {ComponentType} from 'react';
import {
  Activity,
  Baby,
  Bone,
  Brain,
  Briefcase,
  Building2,
  ClipboardList,
  Droplets,
  Ear,
  FileText,
  FlaskConical,
  HeartPulse,
  Microscope,
  Package,
  Pill,
  Scan,
  Scissors,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  Syringe,
  Thermometer,
  Users,
  Wallet,
  Wind,
  Wrench,
} from 'lucide-react';

const DEPT_ICON_MAP: Record<string, ComponentType<{className?: string}>> = {
  NOTES: Stethoscope,
  ER: ShieldAlert,
  SURG: Scissors,
  ANES: Syringe,
  ICU: Activity,
  IM: ClipboardList,
  NURS: HeartPulse,
  CARD: HeartPulse,
  RESP: Wind,
  NEUR: Brain,
  GAST: Microscope,
  NEPH: Droplets,
  ENDO: Thermometer,
  ONCO: FlaskConical,
  ID: ShieldAlert,
  PEDS: Baby,
  OBGYN: Baby,
  ORTHO: Bone,
  PSYCH: Brain,
  ENT: Ear,
  LAB: FlaskConical,
  RAD: Scan,
  PHARM: Pill,
  ADMIN: FileText,
  HR: Users,
  INV: Package,
  FIN: Wallet,
  FAC: Wrench,
  IT: ShieldCheck,
};

const DEPT_COLOR_MAP: Record<string, string> = {
  NOTES: 'text-teal-600',
  ER: 'text-red-600',
  SURG: 'text-indigo-600',
  ANES: 'text-violet-600',
  ICU: 'text-rose-600',
  IM: 'text-blue-600',
  NURS: 'text-teal-600',
  CARD: 'text-rose-600',
  RESP: 'text-sky-600',
  NEUR: 'text-indigo-600',
  GAST: 'text-emerald-600',
  NEPH: 'text-cyan-600',
  ENDO: 'text-amber-600',
  ONCO: 'text-purple-600',
  ID: 'text-orange-600',
  PEDS: 'text-sky-600',
  OBGYN: 'text-pink-600',
  ORTHO: 'text-blue-700',
  PSYCH: 'text-violet-600',
  ENT: 'text-teal-600',
  LAB: 'text-emerald-600',
  RAD: 'text-cyan-700',
  PHARM: 'text-emerald-700',
  ADMIN: 'text-blue-600',
  HR: 'text-indigo-600',
  INV: 'text-amber-600',
  FIN: 'text-emerald-700',
  FAC: 'text-orange-600',
  IT: 'text-sky-700',
};

export function getDepartmentIcon(code?: string | null): ComponentType<{className?: string}> {
  if (!code) return Building2;
  const upper = code.toUpperCase();
  return DEPT_ICON_MAP[upper] ?? (upper.includes('FIN') ? Briefcase : Building2);
}

export function getDepartmentIconColor(code?: string | null): string {
  if (!code) return 'text-blue-600';
  return DEPT_COLOR_MAP[code.toUpperCase()] ?? 'text-teal-600';
}
