import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function IconBase({ size = 18, children, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.65}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

export function ThryveLogoMark({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M5.5 7.5h13" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
      <path d="M12 7.5v11" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
      <path
        d="M7.5 13c1.3-1.8 2.8-2.6 4.5-2.6s3.2.8 4.5 2.6"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        opacity="0.72"
      />
      <circle cx="12" cy="4.2" r="1.2" fill="currentColor" opacity="0.82" />
    </svg>
  );
}

export function ArrowLeftIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M15 18l-6-6 6-6" />
    </IconBase>
  );
}

export function ArrowRightIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M5 12h14" />
      <path d="m13 6 6 6-6 6" />
    </IconBase>
  );
}

export function ChevronRightIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="m9 6 6 6-6 6" />
    </IconBase>
  );
}

export function ChevronLeftIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="m15 6-6 6 6 6" />
    </IconBase>
  );
}

export function CheckIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="m5.5 12.5 4.2 4.2L18.5 7.8" />
    </IconBase>
  );
}

export function ClockIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.8v4.5l3 1.7" />
    </IconBase>
  );
}

export function CalendarClockIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
      <path d="M8 3.2v3.2M16 3.2v3.2M3.5 9.5h17" />
      <path d="M12 12.5v3l2 1.2" />
    </IconBase>
  );
}

export function MapPinIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M12 20.5s-6-5.2-6-10.3a6 6 0 1 1 12 0c0 5.1-6 10.3-6 10.3Z" />
      <circle cx="12" cy="10.2" r="2.1" />
    </IconBase>
  );
}

export function ScissorsIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <circle cx="6.5" cy="6.8" r="2.3" />
      <circle cx="6.5" cy="17.2" r="2.3" />
      <path d="M8.5 8.5 18.8 18" />
      <path d="M14.5 11.5 18.8 6" />
      <path d="M8.5 15.5 12.3 12" />
    </IconBase>
  );
}

export function BeardIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M5.5 10.5c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6" />
      <path d="M5.5 11c0 5 2.8 8.5 6.5 9.5 3.7-1 6.5-4.5 6.5-9.5l-2.5 1.2-2-.9L12 12.5l-2-1.2-2 .9L5.5 11Z" />
    </IconBase>
  );
}

export function FacialIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <circle cx="12" cy="12" r="7.5" />
      <path d="M9.2 10.5h.01M14.8 10.5h.01" strokeWidth={2.2} />
      <path d="M9.5 14.8c.7.9 1.6 1.3 2.5 1.3s1.8-.4 2.5-1.3" />
    </IconBase>
  );
}

export function StorefrontIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M4.5 9.5V19a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5V9.5" />
      <path d="M3.5 9.5 5 4.8h14l1.5 4.7a2.4 2.4 0 0 1-4.2 1.2 2.4 2.4 0 0 1-4.3 0 2.4 2.4 0 0 1-4.3 0 2.4 2.4 0 0 1-4.2-1.2Z" />
      <path d="M9.8 20.5v-5.2a2.2 2.2 0 0 1 4.4 0v5.2" />
    </IconBase>
  );
}

export function GridListIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <rect x="4" y="4.5" width="6.5" height="6.5" rx="1.6" />
      <rect x="13.5" y="4.5" width="6.5" height="6.5" rx="1.6" />
      <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6" />
      <path d="M13.5 15.2h6.5M13.5 18.8h4.5" />
    </IconBase>
  );
}

export function MoreDotsIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <circle cx="6.5" cy="12" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="17.5" cy="12" r="1.4" fill="currentColor" stroke="none" />
    </IconBase>
  );
}

export function SparkleIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M12 3.5l1.7 4.8 4.8 1.7-4.8 1.7L12 16.5l-1.7-4.8-4.8-1.7 4.8-1.7L12 3.5Z" />
      <path d="M18.8 15.5l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7.7-2Z" />
    </IconBase>
  );
}

export function UsersIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <circle cx="9.5" cy="8.5" r="3" />
      <path d="M3.8 19.2c0-3 2.5-4.7 5.7-4.7s5.7 1.7 5.7 4.7" />
      <path d="M16 6.4a2.7 2.7 0 0 1 0 5" />
      <path d="M20.2 19.2c0-2.3-1.3-3.8-3.3-4.5" />
    </IconBase>
  );
}

export function UserIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <circle cx="12" cy="8.5" r="3.3" />
      <path d="M5.2 19.2c0-3.2 3-5.2 6.8-5.2s6.8 2 6.8 5.2" />
    </IconBase>
  );
}

export function PhoneIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M6.2 4h3l1.3 3.6-1.8 1.5a12.5 12.5 0 0 0 6.2 6.2l1.5-1.8 3.6 1.3v3a1.9 1.9 0 0 1-2.1 2A15.4 15.4 0 0 1 4.2 6.1 1.9 1.9 0 0 1 6.2 4Z" />
    </IconBase>
  );
}

export function MailIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <rect x="3.5" y="5.5" width="17" height="13" rx="2.4" />
      <path d="m4.5 7.2 7.5 5.2 7.5-5.2" />
    </IconBase>
  );
}

export function NoteIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <rect x="4.5" y="3.8" width="15" height="16.4" rx="2.4" />
      <path d="M8.2 8.6h7.6M8.2 12.4h7.6M8.2 16.2h4.6" />
    </IconBase>
  );
}

export function MessageCircleIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M12 19.8a7.8 7.8 0 1 0-6.7-3.9L4.2 19.8l4-1a7.8 7.8 0 0 0 3.8 1Z" />
      <path d="M9.6 10.2c.2.9 1.6 2.7 3.5 3.4.6.2 1.1-.2 1.5-.6" />
    </IconBase>
  );
}

export function ShareIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M12 15.5V4.5" />
      <path d="m7.8 8.5 4.2-4 4.2 4" />
      <path d="M5 14v4.2a1.8 1.8 0 0 0 1.8 1.8h10.4a1.8 1.8 0 0 0 1.8-1.8V14" />
    </IconBase>
  );
}

export function RefreshIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M19.8 11a7.8 7.8 0 0 0-14.2-4.4L4 8.2" />
      <path d="M4 4.2v4h4" />
      <path d="M4.2 13a7.8 7.8 0 0 0 14.2 4.4L20 15.8" />
      <path d="M20 19.8v-4h-4" />
    </IconBase>
  );
}

export function TicketIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M4 8.6A2.4 2.4 0 0 1 6.4 6.2h11.2A2.4 2.4 0 0 1 20 8.6v1.5a1.9 1.9 0 0 0 0 3.8v1.5a2.4 2.4 0 0 1-2.4 2.4H6.4A2.4 2.4 0 0 1 4 15.4v-1.5a1.9 1.9 0 0 0 0-3.8V8.6Z" />
      <path d="M10 6.5v11" strokeDasharray="2 2.2" />
    </IconBase>
  );
}

export function InfoCircleIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11.2v4.6" />
      <circle cx="12" cy="8.2" r="0.7" fill="currentColor" stroke="none" />
    </IconBase>
  );
}

export function HomeIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="m4.5 10.5 7.5-6 7.5 6V19a1.5 1.5 0 0 1-1.5 1.5h-12A1.5 1.5 0 0 1 4.5 19v-8.5Z" />
      <path d="M9.8 20.5v-5.8h4.4v5.8" />
    </IconBase>
  );
}

export function AlertCircleIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 8v4.5" />
      <circle cx="12" cy="15.8" r="0.7" fill="currentColor" stroke="none" />
    </IconBase>
  );
}

export function SearchIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <circle cx="11" cy="11" r="6.2" />
      <path d="m15.8 15.8 4.2 4.2" />
    </IconBase>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="m6.5 6.5 11 11M17.5 6.5l-11 11" />
    </IconBase>
  );
}

export function TrashIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M4.5 6.5h15" />
      <path d="M9.5 6.5V4.8a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v1.7" />
      <path d="M6.8 6.5l.8 12.2a1.5 1.5 0 0 0 1.5 1.4h5.8a1.5 1.5 0 0 0 1.5-1.4l.8-12.2" />
    </IconBase>
  );
}

export function CategoryFallbackIcon({ category, size = 18 }: { category: string; size?: number }) {
  const normalized = category.toLowerCase();
  if (normalized.includes("beard") || normalized.includes("shave")) return <BeardIcon size={size} />;
  if (normalized.includes("skin") || normalized.includes("facial") || normalized.includes("spa")) {
    return <FacialIcon size={size} />;
  }
  if (normalized.includes("combo") || normalized.includes("package")) return <SparkleIcon size={size} />;
  return <ScissorsIcon size={size} />;
}

export function HistoryIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M3.8 12a8.2 8.2 0 1 0 2.4-5.8L3.8 8.6" />
      <path d="M3.8 4.2v4.4h4.4" />
      <path d="M12 7.8v4.5l3 1.8" />
    </IconBase>
  );
}

export function StarIcon({ filled = false, ...props }: IconProps & { filled?: boolean }) {
  return (
    <IconBase {...props}>
      <path
        d="M12 3.2l2.6 5.3 5.9.9-4.3 4.2 1 5.9L12 16.7l-5.2 2.8 1-5.9-4.3-4.2 5.9-.9L12 3.2z"
        fill={filled ? "currentColor" : "none"}
      />
    </IconBase>
  );
}

export function EmptyQueueIllustration() {
  return (
    <svg width="108" height="88" viewBox="0 0 108 88" fill="none" aria-hidden="true">
      <rect
        x="18"
        y="16"
        width="72"
        height="52"
        rx="14"
        fill="var(--surface-elevated)"
        stroke="var(--border-strong)"
        strokeWidth="1.5"
      />
      <path
        d="M36 16v52"
        stroke="var(--border-strong)"
        strokeWidth="1.5"
        strokeDasharray="4 4"
      />
      <circle cx="18" cy="42" r="5" fill="var(--bg-canvas)" stroke="var(--border-strong)" strokeWidth="1.5" />
      <circle cx="90" cy="42" r="5" fill="var(--bg-canvas)" stroke="var(--border-strong)" strokeWidth="1.5" />
      <rect x="46" y="30" width="28" height="6" rx="3" fill="var(--bg-subtle)" />
      <rect x="46" y="42" width="20" height="5" rx="2.5" fill="var(--accent-primary-soft)" />
      <circle cx="27" cy="42" r="2.5" fill="var(--accent-primary)" opacity="0.5" />
    </svg>
  );
}
