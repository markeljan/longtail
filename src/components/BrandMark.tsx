export function BrandMark({ className = "size-8" }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect width="64" height="64" fill="#0d100d" />
      <rect
        x="2.5"
        y="2.5"
        width="59"
        height="59"
        fill="#141913"
        stroke="#3b4635"
        strokeWidth="2.5"
      />
      <rect x="4" y="4" width="56" height="8" fill="#e8a828" />
      <path
        d="M12 4L4 12M24 4L16 12M36 4L28 12M48 4L40 12M60 4L52 12"
        stroke="#0d100d"
        strokeWidth="3"
      />
      <rect x="4" y="12" width="56" height="22" fill="#231a14" />
      <rect
        x="11"
        y="22"
        width="14"
        height="28"
        stroke="#4d5c46"
        strokeWidth="2.5"
        fill="#10150f"
      />
      <circle cx="18" cy="18" r="3.5" fill="#22c55e" />
      <circle cx="18" cy="18" r="6" fill="#22c55e" fillOpacity="0.22" />
      <rect x="15" y="27" width="6" height="23" fill="#22c55e" fillOpacity="0.22" />
      <rect x="9" y="46" width="18" height="4" fill="#e8a828" />
      <rect x="9" y="51" width="18" height="4" fill="#5b6651" />
      <rect x="33" y="34" width="6" height="21" fill="#ef4444" />
      <rect x="42" y="40" width="6" height="15" fill="#e8a828" />
      <rect x="51" y="28" width="6" height="27" fill="#22c55e" />
    </svg>
  );
}
