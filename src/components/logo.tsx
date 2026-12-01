export function Logo({ className = "mark" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 64 64" fill="none" role="img" aria-label="BJJ Journal">
      <rect width="64" height="64" rx="18" fill="#C69B54" />
      <circle cx="32" cy="32" r="17" stroke="#1B1408" strokeWidth="3.5" />
      <path d="M13 33.5h38" stroke="#1B1408" strokeWidth="6" strokeLinecap="round" />
      <rect x="26" y="26" width="12" height="15" rx="2.5" fill="#1B1408" />
      <path d="M32 27.5v12" stroke="#C69B54" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}
