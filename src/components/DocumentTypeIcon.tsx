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

export function getDocumentTypeIcon(type?: string | null): ComponentType<{className?: string}> {
  if (type && type in DOCUMENT_TYPE_ICON_MAP) {
    return DOCUMENT_TYPE_ICON_MAP[type as DocumentTypeCode];
  }
  return FileText;
}

export function getDocumentTypeIconColor(_type?: string | null): string {
  return 'text-slate-700';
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
  className = 'w-3.5 h-3.5 text-slate-700 shrink-0',
}: {
  className?: string;
}) {
  return <LayoutGrid className={className} aria-hidden="true" />;
}
