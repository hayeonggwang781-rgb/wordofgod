/** 달란트 동전 아이콘 (장식) */
export function Coin({ size = 22, className = "" }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true" className={`inline-block shrink-0 ${className}`}>
      <circle cx="16" cy="16" r="15" fill="#F2B230" />
      <circle cx="16" cy="15" r="13" fill="#FFD25E" />
      <circle cx="16" cy="15" r="9.5" fill="none" stroke="#E9A51E" strokeWidth="1.6" />
      <path d="M16 9.2 l1.8 3.7 4 .6 -2.9 2.8 .7 4 -3.6 -1.9 -3.6 1.9 .7 -4 -2.9 -2.8 4 -.6z" fill="#E9A51E" />
      <path d="M7.5 10 a10 10 0 0 1 5 -4.2" stroke="#FFF3C4" strokeWidth="1.8" strokeLinecap="round" fill="none" />
    </svg>
  );
}
