import type { ComponentType } from 'react';
import type { Group, Mesh, OrthographicCamera, Scene, ShaderMaterial, WebGLRenderer, Object3D, Quaternion, Vector3 } from 'three';
import type { Focus, Surface } from '../atlas';
import type { BodyAreaId } from '../bodyAreas';

// Only this inexpensive entry belongs in navigation. The definition and
// deformation code are loaded together on entry to the full-body viewer.
export interface MotionEntry {
  id:string;
  label:string;
  areas:readonly BodyAreaId[];
  terms:readonly string[];
  structures:readonly string[];
  additionalStructures?:readonly Omit<Surface,'fit'>[];
  boneView?:{
    id:string; label:string; area:BodyAreaId;
    terms:readonly string[]; muscles:readonly string[];
  };
  Icon?:ComponentType;
  load:()=>Promise<{default:MotionDefinition}>;
}

// Phase is the only transport state, including after a direct manipulation.
// The movement decides how to invert its own timing curve on each leg.
export interface MotionControl {
  axis:'x'|'y';
  label:string;
  part:string;
  dockOnFollow?:boolean;
  travel:number; // metres of motion per full gesture
  drag:(phase:number, displacement:number)=>number;
  step:(phase:number,direction:1|-1)=>number;
  toggle:(phase:number)=>number;
}

interface BaseRig {
  apply:(phase:number,alternate?:boolean,original?:boolean)=>void;
  // Place the anatomical model (metres) in the stage (millimetres).
  // Equipment belongs to the stage and stays put during solo viewing.
  placement?:{origin:Vector3;rotation:Quaternion};
  // Initial direction towards the camera in model space, before user orbit.
  followDirection?:(mesh:Mesh)=>Vector3|undefined;
  // Frame a fixed region in atlas metres with the equipment visible.
  followContext?:(mesh:Mesh)=>{center:Vector3;span:number;direction:Vector3}|undefined;
  // Absolute orientation of the reference segment in model space.
  orientation?:(mesh:Mesh)=>Quaternion|undefined;
  decoration?:Object3D;
  // Keep close-ups free of equipment and its drag handle.
  hideEquipmentOnFollow?:boolean;
  dispose?:()=>void;
}

export interface ControlledRig extends BaseRig {
  // Return a point in local metres, given the model-space unit vector toward the camera.
  anchor:(view:Vector3)=>Vector3;
}

type Playback = {
  durationMs:number;
  muscleMaterial?:(mesh:Mesh)=>ShaderMaterial;
  landmark?:{labels:readonly string[];solidAreas:readonly BodyAreaId[];side:'left'|'right';note:string};
  muscleFit?:{id:string;phase:number};
  cue?:{label:string;phase:number};
  info:readonly string[];
};

export type BackView = 'bar'|'back'|'angle'|'detail';
export type MotionFocus = Focus & {view?:BackView; widthRatio?:number};

export type MotionDefinition = Playback & {
  backFocus?:(view:BackView)=>MotionFocus;
  lighting?:(renderer:WebGLRenderer,camera:OrthographicCamera)=>((world:Scene)=>void) & {dispose:()=>void};
  // A paired exercise shares this rig, camera and normalized cycle.
  comparison?:Playback & {id:string;control:MotionControl};
  // Optional motion-specific surfaces join picking and disposal with the atlas.
  addSurfaces?:(model:Group)=>void;
  initialFocus:()=>Focus;
  widthRatio:number;
} & (
  | {control:MotionControl;bind:(meshes:Mesh[])=>ControlledRig}
  | {control?:undefined;bind:(meshes:Mesh[])=>BaseRig & {anchor?:never}}
);
