import {
  Activity,
  Ambulance,
  Baby,
  Bone,
  Brain,
  Briefcase,
  Building2,
  ClipboardCheck,
  Database,
  DollarSign,
  Droplets,
  Ear,
  FlaskConical,
  FolderCheck,
  HeartPulse,
  Laptop,
  Microscope,
  Package,
  Pill,
  Ribbon,
  ScanLine,
  Scissors,
  ShieldAlert,
  Stethoscope,
  Syringe,
  TestTube2,
  UserCheck,
  Users,
  Wind,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import {getDepartmentIconColor} from '../shared/department-icons.ts';

const DEPT_ICON_MAP: Record<string, LucideIcon> = {
  // Clinical Departments
  NOTES: Stethoscope,
  ER: Ambulance,
  SURG: Scissors,
  ANES: Syringe,
  ICU: Activity,
  IM: ClipboardCheck,
  NURS: UserCheck,
  CARD: HeartPulse,
  RESP: Wind,
  NEUR: Brain,
  GAST: TestTube2,
  NEPH: Droplets,
  ENDO: Microscope,
  ONCO: Ribbon,
  ID: ShieldAlert,
  PEDS: Baby,
  OBGYN: HeartPulse,
  ORTHO: Bone,
  PSYCH: Brain,
  ENT: Ear,
  LAB: FlaskConical,
  RAD: ScanLine,
  PHARM: Pill,
  // Administrative & Operational Departments
  ADMIN: Building2,
  HR: Users,
  INV: Package,
  FIN: DollarSign,
  FAC: Wrench,
  IT: Laptop,
  // Clinical Research & Trials Departments
  EDC: Database,
  ETMF: FolderCheck,
};

export function getDepartmentIcon(code: string): LucideIcon {
  return DEPT_ICON_MAP[code.toUpperCase()] ?? Briefcase;
}

export function DepartmentIcon({
  code,
  className,
}: {
  code: string;
  className?: string;
}) {
  const Icon = getDepartmentIcon(code);
  const resolved = className ?? `w-4 h-4 shrink-0 ${getDepartmentIconColor(code)}`;
  return <Icon className={resolved} aria-hidden="true" />;
}
