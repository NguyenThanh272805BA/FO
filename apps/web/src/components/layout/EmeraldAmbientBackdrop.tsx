import { Ambient3DConstellation } from '@/components/ui/Motion3D';

/**
 * Unified lively animated emerald ambient backdrop shared across Login,
 * Loading, Desktop Operational Shell, and Mobile Parent/Delivery Shell.
 * Visible through iOS light frosted glass surfaces; respects prefers-reduced-motion.
 */
export function EmeraldAmbientBackdrop({ fixed = true }: { fixed?: boolean }) {
  const positionClass = fixed ? 'fixed inset-0 z-0' : 'absolute inset-0 z-0';

  return (
    <div
      aria-hidden="true"
      className={`${positionClass} pointer-events-none overflow-hidden bg-[#14532D]`}
    >
      {/* Layer 1: Gentle Ken Burns background photography */}
      <img
        src="/images/meal-main.jpg"
        alt=""
        className="animate-fo-ken-burns h-full w-full object-cover opacity-[0.22]"
      />

      {/* Layer 2: Moving emerald / mint / teal aurora gradient */}
      <div
        className="animate-fo-aurora absolute inset-0"
        style={{
          backgroundImage:
            'linear-gradient(125deg, rgba(16,185,129,0.72) 0%, rgba(15,118,110,0.74) 30%, rgba(21,128,61,0.76) 62%, rgba(52,211,153,0.68) 100%)',
        }}
      />

      {/* Layer 3: Soft luminous drifting depth orbs visible behind frosted glass */}
      <div className="animate-fo-drift-a absolute -left-24 -top-24 h-[520px] w-[520px] rounded-full bg-[#A7F3D0]/55 blur-[95px]" />
      <div className="animate-fo-drift-b absolute -bottom-32 -right-20 h-[560px] w-[560px] rounded-full bg-[#5EEAD4]/50 blur-[105px]" />
      <div
        className="animate-fo-drift-a absolute left-[48%] top-[36%] h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#86EFAC]/45 blur-[95px]"
        style={{ animationDelay: '-8s' }}
      />
      <div
        className="animate-fo-drift-b absolute bottom-[12%] left-[12%] h-[340px] w-[340px] rounded-full bg-[#15803D]/55 blur-[90px]"
        style={{ animationDelay: '-11s' }}
      />

      {/* Layer 4: Delicate architectural dot grid + 3D perspective floor */}
      <div
        className="absolute inset-0 opacity-[0.14]"
        style={{
          backgroundImage:
            'radial-gradient(circle at 1px 1px, #ffffff 1.1px, transparent 0)',
          backgroundSize: '28px 28px',
        }}
      />
      <div className="fo-grid-floor-3d" />

      {/* Layer 4.5: Lightweight 3D-projected particle constellation */}
      <Ambient3DConstellation />

      {/* Layer 5: Animated supply-chain traceability paths */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 h-full w-full"
      >
        <g fill="none" strokeLinecap="round">
          <path
            d="M -60 720 C 240 620, 420 790, 720 560 C 980 360, 1180 420, 1520 220"
            stroke="rgba(255, 255, 255, 0.22)"
            strokeWidth="1.5"
          />
          <path
            d="M -40 240 C 260 360, 480 150, 790 340 C 1060 500, 1240 310, 1500 540"
            stroke="rgba(255, 255, 255, 0.18)"
            strokeWidth="1.5"
          />
          <path
            d="M 180 940 C 320 690, 560 740, 760 490 C 940 265, 1160 190, 1360 -40"
            stroke="rgba(255, 255, 255, 0.14)"
            strokeWidth="1.25"
          />

          <path
            d="M -60 720 C 240 620, 420 790, 720 560 C 980 360, 1180 420, 1520 220"
            stroke="rgba(255, 255, 255, 0.85)"
            strokeWidth="2.4"
            pathLength="240"
            className="animate-fo-trace-flow"
          />
          <path
            d="M -40 240 C 260 360, 480 150, 790 340 C 1060 500, 1240 310, 1500 540"
            stroke="rgba(236, 253, 245, 0.78)"
            strokeWidth="2"
            pathLength="240"
            className="animate-fo-trace-flow-slow"
          />
          <path
            d="M 180 940 C 320 690, 560 740, 760 490 C 940 265, 1160 190, 1360 -40"
            stroke="rgba(209, 250, 229, 0.75)"
            strokeWidth="1.8"
            pathLength="240"
            className="animate-fo-trace-flow"
            style={{ animationDelay: '-4s' }}
          />
        </g>

        <g>
          <circle cx="290" cy="672" r="5" fill="#FFFFFF" className="animate-fo-node-pulse" />
          <circle
            cx="720"
            cy="560"
            r="5.5"
            fill="#FFFFFF"
            className="animate-fo-node-pulse"
            style={{ animationDelay: '-1.5s' }}
          />
          <circle
            cx="500"
            cy="238"
            r="4.5"
            fill="#ECFDF5"
            className="animate-fo-node-pulse"
            style={{ animationDelay: '-2.6s' }}
          />
          <circle
            cx="1115"
            cy="392"
            r="5"
            fill="#D1FAE5"
            className="animate-fo-node-pulse"
            style={{ animationDelay: '-0.8s' }}
          />
        </g>
      </svg>
    </div>
  );
}
