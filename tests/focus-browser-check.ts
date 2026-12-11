import * as THREE from 'three';
import {PortraitRenderer,type OutputMode} from '../src/renderer';
import {worldFocus,type FocusPoint} from '../src/focus';
import {parseCalibration,profiles} from '../src/calibration';

/** Browser GPU integration: inspect the cameras actually submitted for each tile. */
export function checkFocusGPU() {
  const canvas=document.createElement('canvas'),renderer=new PortraitRenderer(canvas);
  const scene=new THREE.Scene(),content=new THREE.Group();scene.add(content);
  const geometry=new THREE.SphereGeometry(.1,12,8),material=new THREE.MeshBasicMaterial({color:'red'});
  const mesh=new THREE.Mesh(geometry,material);content.add(mesh);mesh.frustumCulled=false;mesh.position.set(.4,.2,.7);
  const selected:FocusPoint=[.4,.2,.7],results=[];
  try {
    for(const profile of ['eco','balanced','detail'] as const) {
      renderer.configure(profile,null);
      for(const yaw of [0,1.6,3.2])for(const zoom of [.5,3]) {
        content.rotation.set(.12,yaw,0);
        const point=worldFocus(content,selected),samples:THREE.Vector3[]=[];
        mesh.onBeforeRender=(_r,_s,camera)=>{samples.push(point.clone().project(camera));};
        renderer.render(scene,'quilt',300,400,zoom,point.z);
        const expected=profiles[profile].columns*profiles[profile].rows;
        if(samples.length!==expected)throw new Error('Wrong number of rendered views');
        const error=Math.max(...samples.map(p=>Math.hypot(p.x-samples[0].x,p.y-samples[0].y)));
        if(error>1e-10)throw new Error(`Focus drifted across quilt: ${error}`);
        if(renderer.renderer.getContext().getError()!==0)throw new Error('GPU error');
        results.push({profile,yaw,zoom,views:samples.length,maxDisparity:error});
      }
    }
    return {passed:true,cases:results.length,maxDisparity:Math.max(...results.map(r=>r.maxDisparity))};
  } finally {geometry.dispose();material.dispose();renderer.dispose();}
}

/** Compare actual preview pixels and ensure the guide cannot enter output modes. */
export function checkFocusGuideGPU() {
  const renderer=new PortraitRenderer(document.createElement('canvas'));
  const calibration=parseCalibration({serial:'SYNTHETIC-TEST-NOT-FOR-DEVICE',pitch:50,slope:-7,center:.2,DPI:324,screenW:1536,screenH:2048,viewCone:40,invView:1});
  renderer.configure('eco',calibration);
  const scene=new THREE.Scene();scene.background=new THREE.Color('#13151a');
  const geometry=new THREE.PlaneGeometry(1,1),material=new THREE.MeshBasicMaterial({color:'#e25a28'});
  scene.add(new THREE.Mesh(geometry,material));
  const gl=renderer.renderer.getContext(),size=192;
  const read=(mode:OutputMode,depth:number,guide:boolean,width=size)=>{
    renderer.render(scene,mode,width,size,1,depth,guide);
    const pixels=new Uint8Array(width*size*4);
    gl.readPixels(0,0,width,size,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    if(gl.getError()!==gl.NO_ERROR) throw new Error(`GL error rendering ${mode}`);
    return pixels;
  };
  const pixel=(pixels:Uint8Array,x:number,y:number)=>pixels.slice(4*(y*size+x),4*(y*size+x)+3);
  const diff=(a:Uint8Array,b:Uint8Array)=>a.reduce((max,v,i)=>Math.max(max,Math.abs(v-b[i])),0);
  try {
    const hidden=read('preview',0,false), atSurface=read('preview',0,true);
    const behind=read('preview',-.5,true), inFront=read('preview',.5,true);
    const center=(pixels:Uint8Array)=>pixel(pixels,96,96);
    if(center(atSurface)[2]<200||center(atSurface)[1]<200) throw new Error('Surface at focus depth was not highlighted');
    if(diff(center(behind),center(hidden))>2) throw new Error('Plane showed through foreground geometry');
    if(center(inFront)[0]<150||diff(center(inFront),center(hidden))<20) throw new Error('Plane in front was not translucent');
    if(diff(pixel(behind,142,96),pixel(hidden,142,96))<20) throw new Error('Slice outside the model was not visible');
    if(diff(read('preview',0,false),hidden)!==0) throw new Error('Guide did not clear from preview');
    read('preview',0,true,size/2); // Reallocate the color and depth targets after resize.
    if(diff(read('preview',0,true),atSurface)!==0) throw new Error('Guide changed after resizing back');
    const backdrop=new THREE.Mesh(geometry,material);
    backdrop.scale.setScalar(20);backdrop.position.z=-1.1;scene.add(backdrop);
    const obscured=read('preview',-1.7,true);
    scene.userData.focusBackdropZ=backdrop.position.z;
    const overBackdrop=read('preview',-1.7,true);
    if(diff(pixel(obscured,142,96),pixel(overBackdrop,142,96))<20) throw new Error('Decorative backdrop obscured the guide');
    for(const mode of ['quilt','hologram','test'] as const) {
      if(diff(read(mode,0,true),read(mode,0,false))!==0) throw new Error(`Guide leaked into ${mode}`);
    }
    return {passed:true,outputsCompared:['quilt','hologram','test']};
  } finally {geometry.dispose();material.dispose();renderer.dispose();}
}
