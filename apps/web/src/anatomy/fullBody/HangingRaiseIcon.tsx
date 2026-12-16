function HangingRaiseIcon({bent}:{bent:boolean}) {
  const leg = bent ? 'M34 63L56 47L57 74L66 77' : 'M34 63L58 59L83 55L86 47';
  const joints = bent ? [[34,63],[56,47],[57,74]] : [[34,63],[58,59],[83,55]];
  return <span className="exercise-preview" aria-hidden>
    <svg viewBox="0 0 100 100" width="100%" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <ellipse cx="52" cy="90" rx="37" ry="2.5" fill="#ccdcd5"/>
      <path d="M10 15L67 7" stroke="#185c53" strokeWidth="5"/>
      <g stroke="#75a396" strokeWidth="8">
        <path d="M40 39L51 10"/>
        <path d={leg} transform="translate(4 -4)"/>
      </g>
      <circle cx="39" cy="28" r="7" fill="#1b665d"/>
      <g stroke="#185c53">
        <path d="M35 41L34 63" strokeWidth="14"/>
        <path d="M34 39L25 13" strokeWidth="8"/>
        <path d={leg} strokeWidth="9"/>
      </g>
      <path d={leg} stroke="#8ce0c8" strokeWidth="1.6"/>
      {joints.map(([x,y])=><circle key={x} cx={x} cy={y} r="2.5" fill="white"/>)}
    </svg>
  </span>;
}

export const HangingKneeRaiseIcon = ()=><HangingRaiseIcon bent/>;
export const HangingLegRaiseIcon = ()=><HangingRaiseIcon bent={false}/>;
