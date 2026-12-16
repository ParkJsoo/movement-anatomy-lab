export function DeadliftIcon() {
  return <span className="exercise-preview" aria-hidden>
    <svg viewBox="0 0 100 100" width="100%" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <ellipse cx="49" cy="90" rx="37" ry="2.6" fill="#ccdcd5"/>
      <path d="M38 43L58 56L53 80H62M61 30L66 69" stroke="#75a396" strokeWidth="8"/>
      <circle cx="68" cy="18" r="8" fill="#1b665d"/>
      <g stroke="#185c53">
        <path d="M56 30L26 46" strokeWidth="15"/>
        <path d="M26 46L43 61" strokeWidth="12"/>
        <path d="M43 61L36 86H47M52 33L48 73" strokeWidth="8"/>
      </g>
      <path d="M26 46L43 61L36 86" stroke="#8ce0c8" strokeWidth="1.6"/>
      {[[26,46],[43,61],[36,86]].map(([x,y])=><circle key={x} cx={x} cy={y} r="2.5" fill="white"/>)}
      <path d="M8 80L92 64" stroke="#1b665d" strokeWidth="4"/>
      <ellipse cx="81" cy="66" rx="8" ry="12" fill="#1b665d"/>
      <ellipse cx="19" cy="78" rx="9" ry="13" fill="#185c53"/>
      <circle cx="18" cy="78" r="3" fill="#8ce0c8"/>
    </svg>
  </span>;
}
