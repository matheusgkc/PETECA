'use client';

interface BranchIconProps {
  type: 'income' | 'expense';
  size?: number;
  className?: string;
}

/**
 * Botanical twig/branch motif used to distinguish income (living leafy branch)
 * and expense (bare autumn twig) uniformly across the UI.
 */
export default function BranchIcon({
  type,
  size = 18,
  className = '',
}: BranchIconProps) {
  if (type === 'income') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-hidden="true"
      >
        {/* Main upward sprouting stem */}
        <path
          d="M6 20C7.5 14.5 11.5 9.5 18 5"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
        {/* Top leaf */}
        <path
          d="M18 5C18.5 8.5 16.2 11 13.5 10.5C13 7.5 15.2 5.2 18 5Z"
          fill="currentColor"
        />
        {/* Left sprouting leaf */}
        <path
          d="M11 13C7.2 12.8 5.2 10.4 5.8 7.5C8.8 7.8 11 10 11 13Z"
          fill="currentColor"
          fillOpacity="0.88"
        />
        {/* Right lower leaf */}
        <path
          d="M13 14.2C16.2 14.6 18.2 13 18.5 10.5C15.8 10.2 13.6 11.8 13 14.2Z"
          fill="currentColor"
          fillOpacity="0.8"
        />
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Woody main branch */}
      <path
        d="M5 19C8 14.5 12 10 18.5 5.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
      {/* Upper forked twig */}
      <path
        d="M12.5 11L11.5 6.5"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      {/* Lower forked twig */}
      <path
        d="M9.5 14L14.5 15.5"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      {/* Small dry leaf falling */}
      <path
        d="M17.5 16C18.8 17.2 18.5 19 17 19.6C15.8 18.5 16 16.8 17.5 16Z"
        fill="currentColor"
        fillOpacity="0.85"
      />
    </svg>
  );
}
