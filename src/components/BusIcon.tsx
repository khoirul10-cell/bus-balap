import React from 'react';

export interface BusIconProps {
  readonly className?: string;
}

/**
 * Custom aerodynamic miniature bus emblem with roof ESP32-CAM camera pod.
 * Uses strict monochrome + functional status accents (no AI blue/purple).
 */
export const BusLogoMark: React.FC<BusIconProps> = ({ className = 'w-6 h-6' }) => (
  <svg
    viewBox="0 0 36 36"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {/* Roof ESP32-CAM camera pod */}
    <rect
      x="13.5"
      y="4"
      width="9"
      height="3.2"
      rx="1.2"
      fill="var(--text-primary)"
    />
    <circle cx="19.8" cy="5.6" r="1" fill="#10B981" />

    {/* Aerodynamic bus chassis */}
    <path
      d="M7 11.5C7 9.01472 9.01472 7 11.5 7H24.5C27.2 7 29.4 9.1 29.7 11.8L30.6 19.6C30.8 21.4 30.8 23.2 30.4 25C30.1 26.2 29.1 27 27.9 27H8.1C6.9 27 5.9 26.2 5.6 25C5.2 23.2 5.2 21.4 5.4 19.6L7 11.5Z"
      fill="var(--text-primary)"
    />

    {/* Panoramic windshield */}
    <path
      d="M8.8 11.4C9.1 10.1 10.2 9.2 11.5 9.2H24.5C25.8 9.2 26.9 10.1 27.2 11.4L28 16.5C28.1 17.3 27.5 18 26.7 18H9.3C8.5 18 7.9 17.3 8 16.5L8.8 11.4Z"
      fill="var(--bg-canvas)"
    />

    {/* Windshield center divider & highlight */}
    <path d="M18 9.2V18" stroke="var(--border-strong)" strokeWidth="1.2" />
    <path
      d="M11 11.5L15 11.5"
      stroke="var(--text-secondary)"
      strokeOpacity="0.6"
      strokeWidth="1.2"
      strokeLinecap="round"
    />

    {/* Side mirrors */}
    <path
      d="M5.5 13H4C3.4 13 3 13.4 3 14V16.5C3 17.1 3.4 17.5 4 17.5H5.5"
      stroke="var(--text-secondary)"
      strokeWidth="1.6"
      strokeLinecap="round"
    />
    <path
      d="M30.5 13H32C32.6 13 33 13.4 33 14V16.5C33 17.1 32.6 17.5 32 17.5H30.5"
      stroke="var(--text-secondary)"
      strokeWidth="1.6"
      strokeLinecap="round"
    />

    {/* Front grille & dual amber LED headlights */}
    <rect x="8" y="20.5" width="4.5" height="2.2" rx="0.8" fill="#F59E0B" />
    <rect x="23.5" y="20.5" width="4.5" height="2.2" rx="0.8" fill="#F59E0B" />
    <rect x="14.5" y="21" width="7" height="1.4" rx="0.5" fill="var(--text-muted)" />

    {/* Wheels */}
    <rect x="7.5" y="27" width="4.5" height="3.2" rx="0.8" fill="var(--text-secondary)" />
    <rect x="24" y="27" width="4.5" height="3.2" rx="0.8" fill="var(--text-secondary)" />
  </svg>
);

/**
 * Side-profile coach silhouette icon for technical fleet & telemetry panels.
 */
export const BusSideIcon: React.FC<BusIconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 28 28"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect x="19" y="5" width="4" height="2" rx="0.8" fill="#10B981" />
    <path
      d="M3 10.5C3 8.84315 4.34315 7.5 6 7.5H20.8C22.2 7.5 23.4 8.4 23.8 9.8L25 14.5V19C25 20.1 24.1 21 23 21H21.5M3 10.5V19C3 20.1 3.9 21 5 21H6.5M3 10.5H23.5"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M6.5 11H10.5M13 11H17M19.5 11H22.2L23 14.2H19.5V11Z"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path d="M11 21H17" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
    <circle cx="8.8" cy="21" r="2.2" stroke="currentColor" strokeWidth="1.75" />
    <circle cx="19.2" cy="21" r="2.2" stroke="currentColor" strokeWidth="1.75" />
  </svg>
);
