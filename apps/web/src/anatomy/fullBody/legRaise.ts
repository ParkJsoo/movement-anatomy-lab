import type { Mesh } from 'three';
import { bindLegs, rad, supportedLegs } from './standingRig';

export function raisedLegs(progress:number,bent:boolean) {
  const thigh = -(5+(bent ? 88 : 94)*progress)*rad;
  const knee = (bent ? 10+87*progress : 5)*rad;
  const shin = thigh+knee;
  return supportedLegs(0,shin,thigh,shin+18*rad);
}

export function bindRaisedLegs(meshes:Mesh[],bent:boolean) {
  const apply = bindLegs(meshes,0,true);
  return (progress:number)=>{
    const pose = raisedLegs(progress,bent);
    const hipFlexion = progress*(bent ? 1 : 1.125);
    apply(pose,{
      hipFlexion,
      glutes:progress*(1+.5*(1-progress)),
      hamstrings:hipFlexion,
      quads:progress*(bent ? 1 : .3),
    });
    return pose;
  };
}
