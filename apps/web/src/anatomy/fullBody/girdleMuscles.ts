import { MathUtils, type Vector3 } from 'three';
import type { Path } from './armMuscles';

// Interpolate from thoracic and cervical attachments to the moving girdle.
// Weights use rest coordinates, independent of the exercise and its phase.
export function girdleSample(label:string,area:string,p:Vector3):[Path,number]|undefined {
  const {y,z}=p, x=Math.abs(p.x);
  const linear = (v:number,a:number,b:number)=>MathUtils.clamp((v-a)/(b-a),0,1);
  if (area==='upper-back') {
    if (label==='등세모근 위부분') return ['clavicle',linear(x+z*.4,.041,.112)];
    if (label==='등세모근 중간부분') return ['scapula',linear(x,.01,.122)];
    if (label==='등세모근 아래부분') return ['scapula',linear(x,.012,.115)];
    return ['scapula',linear(x,.012,.058)];
  }
  if (label==='목빗근') return ['clavicle',linear(x,.013,.028)*(1-linear(y,1.337,1.39))];
  if (label==='어깨올림근') return ['scapula',1-linear(y,1.347,1.424)];
  if (label==='작은가슴근') return ['scapula',1-linear(z,.098,.152)];
  if (label==='앞톱니근') return ['scapula',1-linear(z,.014,.055)];
  if (label==='큰가슴근 빗장부분') return ['upperPec',MathUtils.smoothstep(x-.6*z,.019,.115)*(1-MathUtils.smoothstep(y,1.29,1.33))];
}
