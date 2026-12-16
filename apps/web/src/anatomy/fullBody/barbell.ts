import { MathUtils, CylinderGeometry, ExtrudeGeometry, Group, Mesh, MeshStandardMaterial, Path, Shape } from 'three';

// Millimetres, like the stage. Three through-holes leave a view of the
// moving joints even when the camera looks down the shaft.
export function barbell(radius:number) {
  const bar = new Group();
  const steel = new MeshStandardMaterial({color:0x9aa7ab,roughness:.35,metalness:.32});
  const rubber = new MeshStandardMaterial({color:0x253c40,roughness:.76,transparent:true,depthWrite:false});
  const trim = new MeshStandardMaterial({color:0x518c85,roughness:.58});
  const profile = new Shape();
  profile.absarc(0,0,radius-4,0,2*Math.PI,false);
  for (let i=0;i<3;i++) {
    const a = i*2*Math.PI/3;
    const hole = new Path();
    hole.absarc(Math.cos(a)*radius*.55,Math.sin(a)*radius*.55,radius*.285,0,2*Math.PI,true);
    profile.holes.push(hole);
  }
  const disc = new ExtrudeGeometry(profile,{depth:38,bevelThickness:4,bevelSize:4,bevelSegments:3,curveSegments:32});
  disc.center();
  const shaft = new CylinderGeometry(14,14,1180,32);
  const sleeve = new CylinderGeometry(24,24,182,32);
  const hub = new CylinderGeometry(46,46,66,48);
  const inset = new CylinderGeometry(57,57,50,48);
  function cylinder(geometry:CylinderGeometry,material:MeshStandardMaterial,x:number) {
    const part = new Mesh(geometry,material);
    part.rotation.z = Math.PI/2;
    part.position.x = x;
    bar.add(part);
  }
  cylinder(shaft,steel,0);
  for (const side of [-1,1]) {
    const plate = new Mesh(disc,rubber);
    // Looking along the bar would obscure the knee and hip. Fade the
    // rims continuously as the orthographic camera turns to a side view.
    plate.onBeforeRender = (_renderer,_scene,camera)=>{
      rubber.opacity = 1-.89*MathUtils.smoothstep(Math.abs(camera.matrixWorld.elements[8]),.75,.96);
    };
    plate.rotation.y = Math.PI/2;
    plate.position.x = side*590;
    bar.add(plate);
    cylinder(inset,trim,side*590);
    cylinder(hub,steel,side*590);
    cylinder(sleeve,steel,side*649);
  }
  return {bar,dispose() {
    for (const resource of [steel,rubber,trim,disc,shaft,sleeve,hub,inset]) resource.dispose();
  }};
}
