// 仕上げ: ブルーム + 色調整 + 時止め・衝撃の画面効果。
import * as THREE from "three";
import { EffectComposer } from "../../vendor/postprocessing/EffectComposer.js";
import { RenderPass } from "../../vendor/postprocessing/RenderPass.js";
import { ShaderPass } from "../../vendor/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "../../vendor/postprocessing/UnrealBloomPass.js";

const Final = {
  uniforms: { tDiffuse: { value: null }, uT: { value: 0 }, uAspect: { value: 1 }, uStop: { value: 0 }, uR: { value: 0 }, uC: { value: new THREE.Vector2(0.5, 0.5) }, uRadial: { value: 0 }, uLines: { value: 0 }, uLineCol: { value: new THREE.Color("#ffefc8") }, uFlash: { value: 0 }, uFlashCol: { value: new THREE.Color("#ffd27a") }, uImpact: { value: 0 }, uPx: { value: 1 } },
  vertexShader: "varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }",
  fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uT,uAspect,uStop,uR,uRadial,uLines,uFlash,uImpact,uPx; uniform vec2 uC; uniform vec3 uFlashCol,uLineCol;
    float h1(float x){ return fract(sin(x*127.1)*43758.5); }
    void main(){
      vec2 uv=vUv, d=uv-uC, a=vec2(d.x*uAspect,d.y); float r=length(a);
      // 時の波紋
      float ring=exp(-pow((r-uR)*9.,2.))*step(.001,uR)*(1.-smoothstep(1.4,2.2,uR));
      uv+=normalize(d+1e-5)*ring*.05*sin((r-uR)*42.);
      vec3 c=vec3(0.); float ab=.0012+ring*.012+uRadial*.05;
      if(uRadial>.004){ for(int i=0;i<8;i++){ float k=1.-uRadial*float(i)/8.; vec2 p=uC+(uv-uC)*k; c+=vec3(texture2D(tDiffuse,p+d*ab*.4).r,texture2D(tDiffuse,p).g,texture2D(tDiffuse,p-d*ab*.4).b); } c/=8.; }
      else c=vec3(texture2D(tDiffuse,uv+d*ab).r,texture2D(tDiffuse,uv).g,texture2D(tDiffuse,uv-d*ab).b);
      c=max(c,0.); c=mix(c,1.-exp(-(c-.7)/.5)*.3+vec3(0.),step(.7,c)); // 明部をなだらかに飽和
      c=pow(clamp(c,0.,1.),vec3(1./2.2));
      c=mix(c,c*c*(3.-2.*c),.3); // 濃い目のコントラスト
      float l=dot(c,vec3(.3,.59,.11));
      c=mix(vec3(l),c,1.14);
      // 時止め: 藍と生成りの二色刷り。金だけが残る
      float inside=uStop*(1.-smoothstep(uR-.03,uR,r));
      vec2 q=mat2(.707,-.707,.707,.707)*gl_FragCoord.xy/(5.5*uPx); float dotp=length(fract(q)-.5);
      float tone=smoothstep(.0,1.,l*1.12);
      vec3 duo=mix(vec3(.055,.075,.24),vec3(.95,.9,.78),smoothstep(.16,.86,tone));
      duo=mix(duo,vec3(.12,.24,.5),step(dotp,.46*(1.-smoothstep(.12,.62,tone)))*.75);
      float gold=smoothstep(.26,.5,c.r-c.b)*smoothstep(.4,.68,c.g); duo=mix(duo,vec3(.98,.74,.25)*(.5+l*.7),gold*.85);
      c=mix(c,duo,inside);
      c+=ring*vec3(1.,.8,.4)*.85;
      // 集中線
      if(uLines>.01){ float an=atan(a.y,a.x)*(1./6.28318)+.5; float s=0.; for(int k=0;k<2;k++){ float n=90.+float(k)*57.; float id=floor(an*n); float rr=h1(id+floor(uT*14.)*7.3+float(k)*31.); float w=abs(fract(an*n)-.5); s=max(s,step(w,.42*smoothstep(.34+rr*.36,1.15,r))*step(.35,rr)); } c=mix(c,uLineCol,s*uLines); }
      // 強打の一瞬だけ白黒反転気味に
      float g=dot(c,vec3(.3,.59,.11)); c=mix(c,mix(vec3(.12,.05,.16),vec3(1.,.95,.82),smoothstep(.17,.24,g)),uImpact);
      c+=uFlashCol*uFlash;
      vec2 v=vUv-.5; c*=1.-dot(v,v)*.62;
      c+=(h1(dot(gl_FragCoord.xy,vec2(.071,.137))+uT)-.5)*.022;
      gl_FragColor=vec4(c,1.); }`,
};

export function makePost(renderer, scene, camera, samples) {
  const size = renderer.getSize(new THREE.Vector2());
  const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples });
  const comp = new EffectComposer(renderer, rt);
  comp.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.3, 0.5, 0.9);
  comp.addPass(bloom);
  const fin = new ShaderPass(Final);
  comp.addPass(fin);
  return { comp, bloom, u: fin.uniforms };
}
