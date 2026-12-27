import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import { floorY } from './floor';

// AtlasView's decoration layer uses world millimetres.
export function ground() {
  const group=new Group();
  const mat=new MeshStandardMaterial({color:0x7ba39b,roughness:.9});
  const trim=new MeshStandardMaterial({color:0x23665c});
  const slab=new BoxGeometry(640,10,420), strip=new BoxGeometry(80,1,256);
  const board=new Mesh(slab,mat);
  board.position.set(0,floorY-5,122);
  group.add(board);
  for(const sign of [-1,1]) {
    const pad=new Mesh(strip,trim);
    pad.position.set(sign*95,floorY,131);
    pad.rotation.y=.24*sign;
    group.add(pad);
  }
  return {group,dispose(){for(const resource of [slab,strip,mat,trim]) resource.dispose();}};
}
