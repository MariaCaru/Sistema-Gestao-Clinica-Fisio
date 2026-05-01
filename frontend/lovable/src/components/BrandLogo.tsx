type BrandLogoProps = {
  className?: string;
};

/**
 * Clínica Vida+ logo: green heart with a white "+" centered inside.
 */
export function BrandLogo({ className }: BrandLogoProps) {
  return (
    <svg
      viewBox="0 0 32 32"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      role="img"
    >
      {/* Heart shape filled with green */}
      <path
        fill="#16a34a"
        d="M16 27.5s-10-6.2-10-13.4C6 10.2 8.9 7.5 12.4 7.5c2 0 3.7 1 4.6 2.4 0.9-1.4 2.6-2.4 4.6-2.4C25.1 7.5 28 10.2 28 14.1 28 21.3 16 27.5 16 27.5Z"
      />
      {/* White plus sign */}
      <rect x="14.7" y="11.4" width="2.6" height="8.2" rx="0.6" fill="#ffffff" />
      <rect x="11.9" y="14.2" width="8.2" height="2.6" rx="0.6" fill="#ffffff" />
    </svg>
  );
}
