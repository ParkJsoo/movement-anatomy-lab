import { CylinderGeometry, Group, Mesh, MeshStandardMaterial } from 'three';

export function rail() {
  const bar = new Group();
  const steel = new MeshStandardMaterial({color:0x426165,roughness:.38,metalness:.4});
  const rubber = new MeshStandardMaterial({color:0x213c40,roughness:.85});
  const trim = new MeshStandardMaterial({color:0x78b6a6});
  const parts:Mesh[] = [];
  function cylinder(length:number,r:number,x:number,material:MeshStandardMaterial) {
    const part = new Mesh(new CylinderGeometry(r,r,length,32),material);
    part.rotation.z = Math.PI/2;
    part.position.x = x;
    bar.add(part);
    parts.push(part);
  }
  cylinder(1200,13.5,0,steel);
  for (const side of [1,-1]) {
    cylinder(224,14,side*340,rubber);
    cylinder(8,15,side*462,trim);
    cylinder(28,21,side*600,rubber);
  }
  return {bar,dispose(){
    parts.forEach(part=>part.geometry.dispose());
    for (const mat of [steel,rubber,trim]) mat.dispose();
  }};
}
