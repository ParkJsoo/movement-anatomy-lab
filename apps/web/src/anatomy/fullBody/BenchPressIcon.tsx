export function BenchPressIcon() {
  return <span className="exercise-preview" aria-hidden>
    <svg viewBox="0 0 100 100" width="100%" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <ellipse cx="51" cy="88" rx="44" ry="2.6" fill="#ccdcd5"/>
      <g stroke="#75a396">
        <path d="M18 64V86M54 64V86" strokeWidth="5"/>
        <path d="M9 63H61" strokeWidth="8"/>
        <path d="M38 49L43 19M55 51L78 48L81 82H90" strokeWidth="7"/>
      </g>
      <circle cx="15" cy="51" r="7.5" fill="#1b665d"/>
      <g stroke="#185c53">
        <path d="M31 52Q43 47 56 52" strokeWidth="13"/>
        <path d="M56 52L72 57" strokeWidth="11"/>
        <path d="M72 57L70 86H80M30 52L28 38L29 23" strokeWidth="8"/>
      </g>
      <path d="M30 52L28 38L29 23" stroke="#8ce0c8" strokeWidth="1.6"/>
      {[[30,52],[28,38],[29,23]].map(([x,y])=><circle key={x} cx={x} cy={y} r="2.5" fill="white"/>)}
      <path d="M6 28L66 14" stroke="#1b665d" strokeWidth="4"/>
      <ellipse cx="57" cy="16" rx="7" ry="11" fill="#1b665d"/>
      <ellipse cx="15" cy="26" rx="8" ry="12" fill="#185c53"/>
      <circle cx="14" cy="26" r="3" fill="#8ce0c8"/>
    </svg>
  </span>;
}
