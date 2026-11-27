interface AppLogoProps {
  className?: string;
}

/**
 * 与桌面快捷方式 assets/icon.svg 保持完全一致的专属矢量图标
 */
export function AppLogo({ className = 'w-8 h-8' }: AppLogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 256 256"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="unitune-logo-bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#13162b" />
          <stop offset="50%" stopColor="#22194a" />
          <stop offset="100%" stopColor="#0f293a" />
        </linearGradient>
        <linearGradient id="unitune-logo-ring" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="50%" stopColor="#818cf8" />
          <stop offset="100%" stopColor="#f43f5e" />
        </linearGradient>
        <linearGradient id="unitune-logo-disc" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#22d3ee" />
          <stop offset="100%" stopColor="#10b981" />
        </linearGradient>
      </defs>
      <rect x="12" y="12" width="232" height="232" rx="54" fill="url(#unitune-logo-bg)" />
      <circle
        cx="128"
        cy="128"
        r="84"
        fill="none"
        stroke="url(#unitune-logo-ring)"
        strokeWidth="16"
      />
      <circle
        cx="128"
        cy="128"
        r="54"
        fill="#0b1020"
        stroke="#ffffff"
        strokeOpacity="0.16"
        strokeWidth="4"
      />
      <circle cx="128" cy="128" r="24" fill="url(#unitune-logo-disc)" />
      <circle cx="128" cy="128" r="8" fill="#0b1020" />
    </svg>
  );
}
