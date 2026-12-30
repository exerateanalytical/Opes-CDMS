import type {ComponentType} from 'react';
import {
  Activity,
  Baby,
  Bone,
  Brain,
  Briefcase,
  Building2,
  ClipboardList,
  Database,
  Droplets,
  Ear,
  FileText,
  FlaskConical,
  FolderCheck,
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
  EDC: Database,
  ETMF: FolderCheck,
};

export function getDepartmentIcon(code?: string | null): ComponentType<{className?: string}> {
  if (!code) return Building2;
  const upper = code.toUpperCase();
  return DEPT_ICON_MAP[upper] ?? (upper.includes('FIN') ? Briefcase : Building2);
}

export function getDepartmentIconColor(_code?: string | null): string {
  return 'text-slate-700';
}
