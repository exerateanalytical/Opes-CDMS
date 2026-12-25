interface DynamicWatermarkProps {
  viewerName?: string;
  viewerEmail?: string;
  viewerRole?: string;
  resourceUid?: string;
}

export function DynamicWatermark({
  viewerName,
  viewerEmail,
  viewerRole,
  resourceUid,
}: DynamicWatermarkProps) {
  const stamp = [
    viewerName || viewerEmail || 'CONFIDENTIAL',
    viewerRole ? viewerRole.toUpperCase() : '',
    resourceUid || '',
    new Date().toISOString().slice(0, 16).replace('T', ' ') + 'Z',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-0 overflow-hidden z-10 grid grid-cols-2 grid-rows-3 place-items-center"
    >
      {Array.from({length: 6}).map((_, idx) => (
        <span
          key={idx}
          className="-rotate-24 text-xs font-mono font-semibold tracking-wider text-slate-900/[0.08] whitespace-nowrap"
        >
          {stamp}
        </span>
      ))}
    </div>
  );
}
