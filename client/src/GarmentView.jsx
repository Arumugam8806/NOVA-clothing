import React,{useEffect,useRef,useState} from 'react';
import * as THREE from 'three';
export default function GarmentView(){
  const host=useRef(null);const [failed,setFailed]=useState(false);
  useEffect(()=>{
    const el=host.current;if(!el)return;
    let renderer;
    try{renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});}catch{setFailed(true);return;}
    renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.outputColorSpace=THREE.SRGBColorSpace;
    el.appendChild(renderer.domElement);
    const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(35,1,0.1,100);
    camera.position.set(0,0.25,7.2);camera.lookAt(0,0,0);
    scene.add(new THREE.HemisphereLight(0xfff1ce,0x566517,2.3));
    const light=new THREE.DirectionalLight(0xfff1d4,3);light.position.set(3,4,5);scene.add(light);
    const group=new THREE.Group();scene.add(group);
    const fabric=new THREE.MeshStandardMaterial({color:0xb7a273,roughness:0.92,side:THREE.DoubleSide});
    const seam=new THREE.MeshStandardMaterial({color:0x8e7951,roughness:0.85});
    function mesh(g,m=fabric){const o=new THREE.Mesh(g,m);group.add(o);return o;}
    function tube(rings){
      const pos=[],idx=[],n=48;
      for(let j=0;j<rings.length;j++)for(let i=0;i<n;i++){
        const t=i/n*Math.PI*2,[y,rx,rz]=rings[j],fold=1+0.025*Math.sin(t*12+j*.4);
        pos.push(Math.cos(t)*rx*fold,y,Math.sin(t)*rz*fold);
      }
      for(let j=0;j<rings.length-1;j++)for(let i=0;i<n;i++){const a=j*n+i,b=j*n+(i+1)%n;idx.push(a,b,a+n,b,b+n,a+n);}
      const g=new THREE.BufferGeometry();g.setIndex(idx);g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.computeVertexNormals();return g;
    }
    mesh(tube([[-1.5,.78,.32],[-1.35,.78,.32],[-.6,.72,.3],[.2,.75,.32],[.85,.87,.33],[1.08,.76,.3],[1.3,.28,.22]]));
    for(const side of [-1,1]){
      const sleeve=mesh(new THREE.CylinderGeometry(.25,.17,1.65,32,8,true));
      sleeve.position.set(side*.98,.19,0);sleeve.rotation.z=side*.31;
      const cuff=mesh(new THREE.CylinderGeometry(.18,.18,.17,32,1,true));cuff.position.set(side*1.23,-.63,0);cuff.rotation.z=side*.31;
      const collar=mesh(new THREE.BoxGeometry(.32,.46,.055));collar.position.set(side*.19,1.09,.24);collar.rotation.z=side*.46;collar.rotation.x=-.3;
    }
    const placket=mesh(new THREE.BoxGeometry(.09,2.55,.025));placket.position.set(0,-.18,.326);
    for(let y=-1.25;y<.95;y+=.36){const b=mesh(new THREE.SphereGeometry(.035,12,8),seam);b.position.set(0,y,.355);}
    let dragging=false,lastX=0,lastY=0,angle=0,tilt=0,frame;
    const down=e=>{dragging=true;lastX=e.clientX;lastY=e.clientY;renderer.domElement.setPointerCapture(e.pointerId);};
    const move=e=>{if(!dragging)return;angle+=(e.clientX-lastX)*.012;tilt=Math.max(-.6,Math.min(.6,tilt+(e.clientY-lastY)*.008));lastX=e.clientX;lastY=e.clientY;};
    const up=()=>{dragging=false;};
    const canvas=renderer.domElement;canvas.addEventListener('pointerdown',down);canvas.addEventListener('pointermove',move);canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',up);
    const resize=()=>{const w=el.clientWidth||300,h=el.clientHeight||350;renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();};
    const observer=new ResizeObserver(resize);observer.observe(el);resize();
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    function draw(){frame=requestAnimationFrame(draw);if(!dragging&&!reduced)angle+=.003;group.rotation.y=angle;group.rotation.x=tilt;renderer.render(scene,camera);}
    draw();
    return()=>{cancelAnimationFrame(frame);observer.disconnect();scene.traverse(o=>{o.geometry?.dispose();if(o.material)o.material.dispose();});renderer.dispose();canvas.remove();};
  },[]);
  return <div className="model-stage" ref={host}>{failed&&<p>3D preview requires WebGL.</p>}</div>;
}
