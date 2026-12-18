// Shared by the navigation index and the two generated surfaces.
export const latNames = (['left','right'] as const).map(side=>({
  id:'latissimus-'+side, label:'넓은등근', side, area:'upper-back',
  layer:'muscle', en:side+' latissimus dorsi',
} as const));
