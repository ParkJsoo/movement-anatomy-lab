export function SquatIcon() {
  return <span className="exercise-preview" aria-hidden>
    <svg viewBox="0 0 100 100" width="100%" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <ellipse cx="49" cy="90" rx="32" ry="2.6" fill="#ccdcd5"/>
      <g stroke="#75a396" strokeWidth="8">
        <path d="M42 31L76 29M37 54L64 59L54 83L64 84"/>
      </g>
      <circle cx="50" cy="17" r="8" fill="#1b665d"/>
      <g stroke="#185c53">
        <path d="M43 32L28 57" strokeWidth="15"/>
        <path d="M28 58L53 65" strokeWidth="12"/>
        <path d="M54 65L43 86H55M43 34L82 35" strokeWidth="8"/>
      </g>
      <path d="M28 58L53 65L43 85" stroke="#8ce0c8" strokeWidth="1.6"/>
      {[ [28,58],[53,65],[43,85] ].map(([x,y])=><circle key={x} cx={x} cy={y} r="2.5" fill="white"/>)}
    </svg>
  </span>;
}
