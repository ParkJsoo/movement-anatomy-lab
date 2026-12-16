export function PullUpIcon() {
  return <span className="exercise-preview" aria-hidden>
    <svg viewBox="0 0 100 100" width="100%" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <ellipse cx="50" cy="94" rx="21" ry="2.5" fill="#ccdcd5"/>
      <path d="M8 13H92" stroke="#185c53" strokeWidth="5"/>
      <g stroke="#75a396" strokeWidth="8">
        <path d="M58 31L80 37L76 13"/>
        <path d="M55 57L57 72L49 86"/>
      </g>
      <circle cx="50" cy="19" r="8" fill="#1b665d"/>
      <g stroke="#185c53">
        <path d="M39 35L45 54H55L61 35Z" strokeWidth="9" fill="#185c53"/>
        <path d="M44 57L43 72L53 86M42 31L20 37L24 13" strokeWidth="8"/>
      </g>
      <path d="M50 50V35M42 31L20 37L24 13" stroke="#8ce0c8" strokeWidth="1.6"/>
      {[[42,31],[20,37],[24,13]].map(([x,y])=><circle key={x} cx={x} cy={y} r="2.5" fill="white"/>)}
    </svg>
  </span>;
}

export function ScapularPullUpIcon() {
  return <span className="exercise-preview" aria-hidden>
    <svg viewBox="0 0 100 100" width="100%" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <ellipse cx="50" cy="96" rx="20" ry="2.5" fill="#ccdcd5"/>
      <path d="M8 10H92" stroke="#185c53" strokeWidth="5"/>
      <path d="M60 40L72 10M55 63L56 77L49 90" stroke="#75a396" strokeWidth="8"/>
      <circle cx="50" cy="29" r="7" fill="#1b665d"/>
      <g stroke="#185c53">
        <path d="M39 42L45 61H55L61 42Z" strokeWidth="9" fill="#185c53"/>
        <path d="M45 63L44 77L51 90M40 40L28 10" strokeWidth="8"/>
      </g>
      <path d="M50 58V42M39 42L45 51L46 42ZM61 42L55 51L54 42Z" stroke="#8ce0c8" strokeWidth="1.6"/>
      <path d="M20 25V43M15 38L20 43L25 38M80 25V43M75 38L80 43L85 38" stroke="#1b665d" strokeWidth="3"/>
      {[40,60].map(x=><circle key={x} cx={x} cy="40" r="2.5" fill="white"/>)}
    </svg>
  </span>;
}
