import { BoxGeometry, Group, Mesh, MeshStandardMaterial, type Object3D, type OrthographicCamera } from 'three';

export function fixedView(view:string) {
  return view==='bar' || view==='wide';
}

// Fit the entire path of the head and the fixed grips in stage millimetres.
// Detail views retain the original zoom and track the model-space origin.
export function fitCamera(camera:OrthographicCamera,view:string,w:number,h:number) {
  const halfHeight=view==='wide'?1290:view==='bar'?733:380;
  const halfWidth=fixedView(view)?650:430;
  camera.top=Math.max(halfHeight,halfWidth*h/w);
  camera.bottom=-camera.top;
  camera.right=camera.top*w/h;
  camera.left=-camera.right;
  camera.updateProjectionMatrix();
}

export function mountBar(bar:Object3D) {
  const posts=new Group();
  const support=new BoxGeometry(32,1450,32);
  const socket=new BoxGeometry(56,54,52);
  const metal=new MeshStandardMaterial({color:0x739093,metalness:.36,roughness:.55});
  const collar=new MeshStandardMaterial({color:0x3b575e,metalness:.3});
  for (const side of [-1,1]) {
    const column=new Mesh(support,metal);
    const clamp=new Mesh(socket,collar);
    column.position.set(548*side,725,0);
    clamp.position.set(548*side,0,0);
    posts.add(column,clamp);
  }
  bar.add(posts);
  return posts;
}
