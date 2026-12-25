import type {ComponentType} from 'react';
import {
  Activity,
  Award,
  ClipboardList,
  DoorOpen,
  FileBarChart2,
  FileSignature,
  FileText,
  LayoutGrid,
  LineChart,
  ListChecks,
  Pill,
  Stethoscope,
} from 'lucide-react';
import type {DocumentTypeCode} from '../shared/types.ts';

const DOCUMENT_TYPE_ICON_MAP: Record<DocumentTypeCode, ComponentType<{className?: string}>> = {
  NOTE: Stethoscope,
  FORM: FileText,
  CONSENT: FileSignature,
  REPORT: FileBarChart2,
  ORDER: ClipboardList,
  CHECKLIST: ListChecks,
  ASSESSMENT: Activity,
  CERTIFICATE: Award,
  PRESCRIPTION: Pill,
  DISCHARGE: DoorOpen,
  CHART: LineChart,
};

const DOCUMENT_TYPE_COLOR_MAP: Record<DocumentTypeCode, string> = {
  NOTE: 'text-teal-600',
  FORM: 'text-blue-600',
  CONSENT: 'text-indigo-600',
  REPORT: 'text-sky-600',
  ORDER: 'text-amber-600',
  CHECKLIST: 'text-emerald-600',
  ASSESSMENT: 'text-rose-600',
  CERTIFICATE: 'text-violet-600',
  PRESCRIPTION: 'text-cyan-600',
  DISCHARGE: 'text-orange-600',
  CHART: 'text-teal-700',
};

export function getDocumentTypeIcon(type?: string | null): ComponentType<{className?: string}> {
  if (type && type in DOCUMENT_TYPE_ICON_MAP) {
    return DOCUMENT_TYPE_ICON_MAP[type as DocumentTypeCode];
  }
  return FileText;
}

export function getDocumentTypeIconColor(type?: string | null): string {
  if (type && type in DOCUMENT_TYPE_COLOR_MAP) {
    return DOCUMENT_TYPE_COLOR_MAP[type as DocumentTypeCode];
  }
  return 'text-blue-600';
}

interface DocumentTypeIconProps {
  type?: string | null;
  className?: string;
}

export function DocumentTypeIcon({
  type,
  className,
}: DocumentTypeIconProps) {
  const Icon = getDocumentTypeIcon(type);
  const resolvedClass = className ?? `w-4 h-4 shrink-0 ${getDocumentTypeIconColor(type)}`;
  return <Icon className={resolvedClass} aria-hidden="true" />;
}

export function AllTypesIcon({
  className = 'w-3.5 h-3.5 text-indigo-600 shrink-0',
}: {
  className?: string;
}) {
  return <LayoutGrid className={className} aria-hidden="true" />;
}
