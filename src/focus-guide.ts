import * as THREE from 'three';

/** Composites an XY slice at the convergence plane using the preview's depth.
 * The same depth buffer provides both occlusion and the surface intersection,
 * including animated, instanced and imported meshes, without changing materials. */
export class FocusGuide {
  readonly target=new THREE.WebGLRenderTarget(1,1,{
    depthTexture:new THREE.DepthTexture(1,1,THREE.UnsignedIntType),
  });
  private scene=new THREE.Scene();
  private geometry=new THREE.PlaneGeometry(2,2);
  private material=new THREE.ShaderMaterial({
    uniforms:{
      previewColor:{value:this.target.texture}, previewDepth:{value:this.target.depthTexture},
      nearFar:{value:new THREE.Vector2()}, planeDistance:{value:1}, backdropDistance:{value:0}, planeExtent:{value:new THREE.Vector2()},
    },
    vertexShader:'varying vec2 uvScreen; void main(){uvScreen=uv;gl_Position=vec4(position.xy,0.0,1.0);}',
    fragmentShader:`
      uniform sampler2D previewColor, previewDepth;
      uniform vec2 nearFar, planeExtent;
      uniform float planeDistance, backdropDistance;
      varying vec2 uvScreen;
      #include <packing>
      void main() {
        vec3 color=texture2D(previewColor,uvScreen).rgb;
        float depth=texture2D(previewDepth,uvScreen).r;
        float surface=-perspectiveDepthToViewZ(depth,nearFar.x,nearFar.y);
        float delta=surface-planeDistance;
        // Treat the decorative glass grid as a backdrop, not a focusable surface.
        bool backdrop=abs(surface-backdropDistance)<0.001;
        vec2 p=(uvScreen*2.0-1.0)/planeExtent;
        vec2 a=abs(p);
        // Chamfered corners and a fine grid distinguish the slice from a selection box.
        float edge=max(max(a.x,a.y),(a.x+a.y+0.16)*0.5)-1.0;
        float pixel=fwidth(edge);
        float inside=1.0-smoothstep(-pixel,0.0,edge);
        float rim=inside*smoothstep(-3.0*pixel,-pixel,edge);
        vec2 grid=p*vec2(4.0,3.0);
        vec2 gridDistance=abs(fract(grid+0.5)-0.5)/fwidth(grid);
        float lines=1.0-smoothstep(0.25,1.0,min(gridDistance.x,gridDistance.y));
        vec3 cyan=vec3(0.015,0.51,0.82);
        if (delta>=0.0 || backdrop) {
          color=mix(color,cyan,inside*(0.14+0.14*lines));
          color=mix(color,cyan,rim*0.94);
        }
        // A thin camera-space band lights the visible surface on either side
        // of the plane. Blend rather than discard so the model is never cut.
        float hit=depth<1.0 && !backdrop ? inside*(1.0-smoothstep(0.008,0.039,abs(delta))) : 0.0;
        color=mix(color,vec3(0.025,0.30,0.52),hit*0.85);
        color=mix(color,vec3(0.42,1.0,1.0),hit*hit*0.94);
        gl_FragColor=vec4(color,1.0);
        #include <colorspace_fragment>
      }`,
    depthTest:false, depthWrite:false, toneMapped:false,
  });
  private camera=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  constructor() {
    this.target.texture.colorSpace=THREE.SRGBColorSpace;
    this.scene.add(new THREE.Mesh(this.geometry,this.material));
  }
  composite(renderer:THREE.WebGLRenderer, camera:THREE.PerspectiveCamera, distance:number, width:number, height:number, backdropZ?:number) {
    const uniforms=this.material.uniforms;
    uniforms.nearFar.value.set(camera.near,camera.far);
    uniforms.planeDistance.value=distance;
    uniforms.backdropDistance.value=backdropZ===undefined?0:camera.position.z-backdropZ;
    // The plane faces the same way as the preview camera. Its world footprint
    // is fixed at normal framing, with margins at high zoom / narrow aspects.
    const halfY=distance*Math.tan(THREE.MathUtils.degToRad(camera.fov/2));
    uniforms.planeExtent.value.set(Math.min(0.94,1.82/(halfY*width/height)),Math.min(0.88,1.35/halfY));
    renderer.setRenderTarget(null);
    renderer.setViewport(0,0,width,height);
    renderer.render(this.scene,this.camera);
  }
  dispose() { this.target.dispose(); this.geometry.dispose(); this.material.dispose(); }
}
