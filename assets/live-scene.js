"use strict";
function model(low=false){
 const groups={},C={gold:0xbfa168,green:0x315a48,lime:0xa3b18a,glass:0x4f7884,frame:0x98aaa3,stone:0xb6b8a9,road:0x344248,grass:0x507b51};
 function group(n){return groups[n]={name:n,v:[],faces:[]};}
 function face(g,v,n,c,m=0){const rgb=[(c>>16&255)/255,(c>>8&255)/255,(c&255)/255];g.faces.push({v,n,rgb});const A=v[1].map((x,i)=>x-v[0][i]),B=v[2].map((x,i)=>x-v[0][i]);const cr=[A[1]*B[2]-A[2]*B[1],A[2]*B[0]-A[0]*B[2],A[0]*B[1]-A[1]*B[0]];const flip=cr.reduce((sum,x,i)=>sum+x*n[i],0)<0;const idx=v.length===3?(flip?[0,2,1]:[0,1,2]):(flip?[0,2,1,0,3,2]:[0,1,2,0,2,3]);for(const i of idx)g.v.push(...v[i],...n,...rgb,m);}
 function box(g,x,y,z,w,h,d,c,m=0){if(w<=0||h<=0||d<=0)return;let a=x-w/2,b=x+w/2,l=z-d/2,r=z+d/2,t=y+h;let v=[[a,y,l],[b,y,l],[b,y,r],[a,y,r],[a,t,l],[b,t,l],[b,t,r],[a,t,r]];// Tiny surface details use planar faces instead of closed cuboids.
 const faces=[[[4,7,6,5],[0,1,0]],[[0,1,2,3],[0,-1,0]],[[0,4,5,1],[0,0,-1]],[[1,5,6,2],[1,0,0]],[[2,6,7,3],[0,0,1]],[[3,7,4,0],[-1,0,0]]];
 let ids=[0,2,3,4,5];if(h<=.04&&w>=h*2&&d>=h*2)ids=[0];else if(d<=.035&&w>d*2&&h>d*2)ids=[2,4];else if(w<=.035&&d>w*2&&h>w*2)ids=[3,5];
 for(const j of ids){const [i,n]=faces[j];face(g,i.map(k=>v[k]),n,c,m);}}
 function cyl(g,x,y,z,r,h,c,n=10,rt=r){if(low)n=Math.min(n,6);for(let i=0;i<n;i++){let a=i*2*Math.PI/n,b=(i+1)*2*Math.PI/n,mid=(a+b)/2;let p=[x+r*Math.cos(a),y,z+r*Math.sin(a)],q=[x+r*Math.cos(b),y,z+r*Math.sin(b)],u=[x+rt*Math.cos(a),y+h,z+rt*Math.sin(a)],v=[x+rt*Math.cos(b),y+h,z+rt*Math.sin(b)];face(g,[p,q,v,u],[Math.cos(mid),0,Math.sin(mid)],c);face(g,[[x,y+h,z],v,u],[0,1,0],c);}}
 function line(g,x,z,a,b,y,w,c){let dx=a-x,dz=b-z,d=Math.hypot(dx,dz);if(!d)return;let k=-dz/d*w/2,l=dx/d*w/2;face(g,[[x+k,y,z+l],[a+k,y,b+l],[a-k,y,b-l],[x-k,y,z-l]],[0,1,0],c,.35);}
 const board=group("board"),pkg=group("package"),die=group("die"),lid=group("lid"),roads=group("roads"),city=group("city"),car=group("car"),pulse=group("pulse");
 box(board,0,-.83,0,23,.46,23,0x102e2a,.15);box(board,0,-.37,0,22.8,.13,22.8,0x21443c,.1);
 for(let i=0;i<32;i++){let a=-10.6+i*.68,k=(i-15.5)*.31;for(const s of [-1,1]){box(board,a,-.23,s*11.05,.22,.035,.57,C.gold,.8);box(board,s*11.05,-.23,a,.57,.035,.22,C.gold,.8);if(i%2===0){line(board,k,s*5.4,k,s*6.3,-.21,.055,C.gold);line(board,k,s*6.3,a,s*8.4,-.21,.055,C.gold);line(board,a,s*8.4,a,s*10.55,-.21,.055,C.gold);line(board,s*5.4,k,s*6.3,k,-.21,.055,C.green);line(board,s*6.3,k,s*8.4,a,-.21,.055,C.green);line(board,s*8.4,a,s*10.55,a,-.21,.055,C.green);}}}
 for(const s of [-1,1])for(const t of [-1,1]){cyl(board,s*9.5,-.24,t*9.5,.48,.055,C.gold,16);cyl(board,s*9.5,-.18,t*9.5,.23,.045,0x0e2527,16);for(let i=0;i<9;i++){let x=s*(6.9+i*.38),z=t*(6.0+i%3*.74);box(board,x,-.23,z,.32,.14,.22,0x26363a);box(board,x-.16,-.23,z,.06,.10,.22,C.gold,.6);box(board,x+.16,-.23,z,.06,.10,.22,C.gold,.6);}}
 box(pkg,0,-.22,0,12.5,.32,12.5,0x14282b,.2);box(pkg,0,.10,0,11.7,.30,11.7,0x293337,.25);box(pkg,0,.40,0,11.2,.12,11.2,0x8b9688,.5);
 for(let i=0;i<30;i++){let x=-5.43+i*.375;for(const s of [-1,1]){box(pkg,x,.02,s*6.12,.14,.10,1.06,C.gold,.8);box(pkg,x,-.13,s*6.58,.14,.15,.14,C.gold,.8);box(pkg,s*6.12,.02,x,1.06,.10,.14,C.gold,.8);box(pkg,s*6.58,-.13,x,.14,.15,.14,C.gold,.8);}}
 box(die,0,.52,0,10.66,.10,10.66,0x718978,.5);box(die,0,.62,0,10.18,.11,10.18,0x355852,.4);
 for(let i=0;i<32;i+=low?2:1)for(let j=0;j<32;j+=low?2:1)if((i*13+j*7)%5!==0)box(die,-4.8+i*.31,.74,-4.8+j*.31,low?.48:.24,.018,low?.48:.24,(i+j)%5===0?0xa89e61:(i+j)%3===0?0x719981:0x477268,.35);
 for(let i=-4.8;i<=4.8;i+=.44){line(die,i,-4.98,i,4.98,.769,.035,C.gold);line(die,-4.98,i,4.98,i,.771,.025,C.green);}
 // Physically liftable package cap, brushed top and etched interconnect mark.
 box(lid,0,.52,0,10.95,.15,10.95,0x9da59b,.55);box(lid,0,.67,0,10.76,.52,10.76,0x29353a,.5);box(lid,0,1.19,0,10.48,.055,10.48,0x414d50,.6);
 for(let k=-4.8;k<4.9;k+=.18)line(lid,-4.95,k,4.95,k,1.247,.009,0x586661);
 for(let x of [-4.64,4.64])for(let z of [-4.64,4.64]){cyl(lid,x,1.25,z,.16,.03,C.gold,16);cyl(lid,x,1.28,z,.07,.02,0x152528,12);}
 // Circuit S artwork in the lid's local coordinates. The lid retains its original motion.
 const sage=0xa3b18a;
 for(const side of [1,-1]){
  const unit=side*.031;
  const xy=(x,z)=>[(x-80)*unit,(z-80)*unit];
  const trace=[[140,24],[52,24],[19,57],[19,67],[32,80],[60,80]];
  for(let i=1;i<trace.length;i++)line(lid,...xy(...trace[i-1]),...xy(...trace[i]),1.27,.372,sage);
  // Close the bevel gaps where adjoining rectangular strokes meet.
  for(const point of trace.slice(1,-1)){
   const [x,z]=xy(...point),r=.186;
   face(lid,[[x-r,1.27,z],[x,1.27,z-r],[x+r,1.27,z],[x,1.27,z+r]],[0,1,0],sage,.35);
  }
  line(lid,...xy(115,51),...xy(63,51),1.27,.372,sage);
  for(const [x,z,r] of [[140,24,13],[115,51,11],[60,80,12]]){
   const [u,v]=xy(x,z);
   cyl(lid,u,1.27,v,r*.031,.02,sage,16);
  }
 }
 // City foundations grow directly from the die, with actual roads and intersections.
 box(roads,0,.78,0,10.05,.09,10.05,0x668373);
 function road(x,z,w,d){box(roads,x,.87,z,w,.04,d,C.road);if(w>d){for(let i=-w/2+.3;i<w/2;i+=.55)box(roads,x+i,.912,z,.25,.009,.025,0xd4c9a0);}else{for(let i=-d/2+.3;i<d/2;i+=.55)box(roads,x,.912,z+i,.025,.009,.25,0xd4c9a0);}}
 road(0,0,.9,10.05);road(0,-1.11,10.05,.77);road(0,2.08,10.05,.77);for(let x of [-4.79,4.79])road(x,0,.32,10);road(0,-4.82,10.05,.3);road(0,4.81,10.05,.3);
 for(let z of [-3.02,.45,3.42])for(let x of [-2.62,2.62])box(roads,x,.88,z,3.93,.025,z===3.42?1.96:2.29,0xa0ae9c);
 cyl(roads,0,.914,-1.11,.43,.05,0xa8b1a0,20);cyl(roads,0,.964,-1.11,.28,.035,C.grass,20);
 const Y=.92;
 function tree(x,z,s=.9){cyl(city,x,Y,z,.045*s,.22*s,0x75664d,7);cyl(city,x,Y+.18*s,z,.18*s,.33*s,0x4a7755,9,.11*s);cyl(city,x,Y+.44*s,z,.12*s,.11*s,0x315b43,9,.015);}
 function building(x,z,w,d,h,kind){let glass=kind==="glass",factory=kind==="factory",academic=kind==="academy",b=Y+.088;
 box(city,x,Y,z,w+.22,.06,d+.22,0xa4ad9d);box(city,x,Y+.065,z,w+.09,.022,d+.09,C.grass);box(city,x,b,z,w,h,d,glass?0x29464e:factory?0x879a9c:academic?C.stone:0x99a99e,glass?.32:.05);
 if(factory){for(let i=0;i<Math.floor(w/.52);i++){let a=x-w/2+.25+i*.52;box(city,a,b+.075,z+d/2+.014,.34,.33,.028,0x364b50);for(let j=0;j<3;j++)box(city,a,b+.12+j*.09,z+d/2+.031,.34,.012,.008,0x80908c);}}
 else {let rows=Math.max(2,Math.round(h/(low?.45:.28)));for(let row=0;row<rows;row++){let yy=b+.12+row*(h-.18)/rows,wh=(h-.18)/rows*.66;let nx=Math.max(2,Math.floor(w/(low?.45:.24))),nz=Math.max(2,Math.floor(d/(low?.45:.26)));for(let col=0;col<nx;col++){let xx=x-w/2+(col+.5)*w/nx;for(let s of [-1,1])box(city,xx,yy,z+s*(d/2+.008),w/nx*.70,wh,.016,(row+col)%7===0?0xeac58d:glass?C.glass:0x29464e,.28);}
 for(let col=0;col<nz;col++){let zz=z-d/2+(col+.5)*d/nz;for(let s of [-1,1])box(city,x+s*(w/2+.009),yy,zz,.017,wh,d/nz*.70,glass?0x70939b:0x29464e,.27);}
 if(glass)box(city,x,yy+wh+.02,z,w+.035,.025,d+.035,C.frame,.15);}}
 box(city,x,b+h,z,w+.055,.075,d+.055,factory?0xb9c3bf:0x909e9d,.15);
 for(let s of [-1,1]){box(city,x,b+h+.075,z+s*(d/2-.05),w,.065,.06,0xdce3d8);box(city,x+s*(w/2-.05),b+h+.075,z,.06,.065,d,0xdce3d8);}
 let n=factory?3:1;for(let i=0;i<n;i++){let xx=x+(i-(n-1)/2)*.42;box(city,xx,b+h+.09,z,.29,.13,.25,0x6b807d,.2);box(city,xx,b+h+.22,z,.22,.02,.20,0xa2b1aa,.2);}
 if(academic){box(city,x,b+.05,z+d/2+.10,.52,.27,.24,C.stone);for(let a of [-.21,.21])box(city,x+a,b+.12,z+d/2+.22,.07,.40,.07,0xdce3d8);box(city,x,b+.52,z+d/2+.14,.66,.08,.31,C.stone);}}
 // Academy — classical research campus.
 building(-3.50,-3.03,1.20,1.50,.68,"academy");building(-1.86,-3.14,1.45,1.43,.72,"academy");building(-2.67,-4.13,1.48,.72,.58,"academy");for(let k=0;k<3;k++)tree(-3.92+k*1.15,-1.98,.83);
 // Network — glass offices and collaboration pavilion.
 building(1.66,-3.13,1.08,1.46,1.25,"glass");building(3.06,-3.52,1.35,1.14,1.60,"glass");building(3.83,-2.31,.86,.78,.62,"glass");tree(2.76,-2.28);tree(1.38,-4.13);
 // Marketplace — exhibition building and engineering studios.
 building(-2.79,.49,2.74,1.66,.84,"commercial");building(-1.18,.65,.64,1.18,.53,"glass");box(city,-2.79,1.98,.49,1.38,.10,1.14,0x668b8b,.4);for(let i=0;i<6;i++)box(city,-3.38+i*.23,2.08,.49,.035,.035,1.13,0xdce3d8);for(let i=0;i<4;i++)tree(-4.37+i*.76,1.49,.79);
 // Careers — innovation campus.
 building(1.52,.43,1.1,1.70,1.12,"glass");building(3.06,.29,1.45,1.38,1.5,"glass");building(3.91,1.22,.78,.61,.63,"commercial");tree(2.45,1.44,.8);tree(4.15,-.64,.8);
 // Industry — fabrication halls, loading bays and utility tanks.
 building(-2.48,3.54,3.4,1.50,.63,"factory");building(1.92,3.53,2.3,1.46,.67,"factory");for(let i=0;i<3;i++){cyl(city,3.45+i*.43,Y,3.57,.17,.53,0xb2c1bd,14);cyl(city,3.45+i*.43,Y+.53,3.57,.19,.055,0xdce3d8,14);cyl(city,3.45+i*.43,Y+.585,3.57,.08,.09,0x586866,10);}
 for(let x=-3.9;x<=-1.1;x+=.55)box(city,x,Y+.01,4.45,.36,.015,.24,0x6c7d73);for(let i=0;i<3;i++)tree(.61+i*.85,4.40,.7);
 cyl(city,0,Y,-1.11,.20,.13,0xc6d2c7,18);cyl(city,0,Y+.13,-1.11,.13,.035,0xa3b18a,18);
 for(let z of [-4,-2.2,.1,1.5,3.2,4.2])for(let s of [-1,1]){cyl(city,s*.58,Y,z,.017,.38,0x66736e,6);box(city,s*.58,Y+.38,z,.11,.035,.045,0xdce3d8);}
 // Vehicles and signal pulses are modeled objects; position changes with time/scroll.
 box(car,0,0,0,.16,.055,.32,0x171f23);box(car,0,.055,0,.145,.08,.29,0xe6e5db);box(car,0,.135,-.025,.12,.052,.15,0x29464e);for(let x of [-.077,.077])for(let z of [-.10,.10])box(car,x,.005,z,.04,.06,.068,0x162329);
 box(pulse,0,0,0,.09,.04,.30,C.lime,.25);
 return {groups,anchors:[[2.8,2.05,-3],[-2.65,1.88,-3],[-2.65,2.08,.5],[2.9,2.25,.5],[0,1.78,3.55]]};
}

function maths(){
 const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),smooth=x=>{x=clamp(x);return x*x*(3-2*x);},seg=(p,a,b)=>smooth((p-a)/(b-a)),mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t),sub=(a,b)=>a.map((x,i)=>x-b[i]),dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],norm=a=>{let d=Math.hypot(...a)||1;return a.map(x=>x/d);};
 function camera(p,w,h,map=false){const aspect=w/h,fit=aspect<.86?Math.min(2.4,.90/aspect):1,dive=seg(p,.32,.62),retreat=seg(p,.68,.97);let focus=[0,.70,0],eye=mix([10.4*fit,15.1*fit,17.6*fit],[.32,6.15*(aspect<.86?1.35:1),1.60],dive);eye=mix(eye,[7.8*fit,15.4*fit,15.8*fit],retreat);if(map)eye=[5.6,15.2,14.5];const forward=norm(sub(focus,eye)),right=norm(cross(forward,[0,1,0])),up=cross(right,forward),f=1/Math.tan(40*Math.PI/360);return {eye,forward,right,up,f,aspect,w,h};}
 function project(v,c){let d=sub(v,c.eye),z=dot(d,c.forward);return [(dot(d,c.right)*c.f/c.aspect/z*.5+.5)*c.w,(.5-dot(d,c.up)*c.f/z*.5)*c.h,z];}
 function state(p,time=0){let open=seg(p,.24,.48),travel=seg(p,.38,.57),rise=seg(p,.57,.85),floor=seg(p,.52,.69),parts=[];const add=(name,scale=[1,1,1],offset=[0,0,0],pivot=[0,0,0])=>parts.push({name,scale,offset,pivot});add("board");add("package");if(open>.001&&floor<.999)add("die");if(travel<.999)add("lid",[1,1,1],[0,open*3.2,-travel*15.5]);if(floor>.002)add("roads",[1,Math.max(.001,floor),1],[0,0,0],[0,.78,0]);if(rise>.004)add("city",[1,Math.max(.001,rise),1],[0,0,0],[0,.92,0]);if(rise>.92)for(let i=0;i<4;i++){let f=(time*.16+i*.25)%1;add("car",[1,1,1],[i%2?-.23:.23,.91,i%2?4.3-f*8.6:-4.3+f*8.6]);}if(p>.26&&p<.61)for(let i=0;i<4;i++)add("pulse",[1,1,1],[-4.1+i*2.6,.78,-4.3+((p*8+i*.25)%1)*8.6]);return parts;}
 return {clamp,seg,sub,dot,norm,camera,project,state};
}

function webgl(canvas,m){
 const gl=canvas.getContext("webgl",{alpha:false,antialias:false,powerPreference:"high-performance",depth:true,stencil:false,preserveDrawingBuffer:false});if(!gl)throw Error("WebGL unavailable");
 // Flat architectural surfaces are lit per vertex; the fragment shader only interpolates.
 const vs=`attribute vec3 position;attribute vec3 normal;attribute vec3 color;attribute float metal;uniform vec3 eye,right,up,forward,offset,scale,pivot;uniform float focal,aspect;varying vec3 lit;void main(){vec3 world=(position-pivot)*scale+pivot+offset;vec3 d=world-eye;float z=dot(d,forward);gl_Position=vec4(dot(d,right)*focal/aspect,dot(d,up)*focal,1.0010005*z-.2001,z);vec3 n=normalize(normal/max(scale,vec3(.001)));vec3 sun=normalize(vec3(-.65,1.,-.45));vec3 fill=normalize(vec3(.65,.5,.8));float diffuse=max(0.,dot(n,sun));float sky=max(0.,n.y)*.14;float rim=max(0.,dot(n,fill))*.18;vec3 base=color*(.44+diffuse*.49+sky+rim);vec3 view=normalize(eye-world);vec3 halfway=normalize(sun+view);float spec=pow(max(dot(n,halfway),0.),mix(10.,38.,metal))*(.10+.30*metal);vec3 shade=base*vec3(1.05,1.03,.96)+spec*vec3(1.,.91,.72);lit=mix(shade,vec3(.028,.071,.08),smoothstep(38.,88.,length(d)));}`;
 const fs=`precision mediump float;varying vec3 lit;void main(){gl_FragColor=vec4(lit,1.);}`;
 function shader(t,s){let sh=gl.createShader(t);gl.shaderSource(sh,s);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));return sh;}
 let pr=gl.createProgram();gl.attachShader(pr,shader(gl.VERTEX_SHADER,vs));gl.attachShader(pr,shader(gl.FRAGMENT_SHADER,fs));gl.linkProgram(pr);if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(pr));gl.useProgram(pr);
 let at=Object.fromEntries(["position","normal","color","metal"].map(n=>[n,gl.getAttribLocation(pr,n)])),u=Object.fromEntries(["eye","right","up","forward","offset","scale","pivot","focal","aspect"].map(n=>[n,gl.getUniformLocation(pr,n)])),buf={};
 for(let [n,g] of Object.entries(m.groups)){let b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(g.v),gl.STATIC_DRAW);buf[n]={b,count:g.v.length/10};}
 for(const a of Object.values(at))gl.enableVertexAttribArray(a);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.enable(gl.CULL_FACE);gl.cullFace(gl.BACK);gl.clearColor(.028,.071,.08,1);
 function render(c,parts){gl.viewport(0,0,canvas.width,canvas.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);for(const n of ["eye","right","up","forward"])gl.uniform3fv(u[n],c[n]);gl.uniform1f(u.focal,c.f);gl.uniform1f(u.aspect,c.aspect);for(const o of parts){let g=buf[o.name];gl.bindBuffer(gl.ARRAY_BUFFER,g.b);for(const [n,s,k] of [["position",3,0],["normal",3,12],["color",3,24],["metal",1,36]])gl.vertexAttribPointer(at[n],s,gl.FLOAT,false,40,k);for(const n of ["offset","scale","pivot"])gl.uniform3fv(u[n],o[n]);gl.drawArrays(gl.TRIANGLES,0,g.count);}}
 return {render,kind:"WebGL"};
}

// Canvas has no depth buffer. Paint the raised lid over the die, then its
// brushed surface and etched artwork in model order, independent of camera angle.
function fallback(canvas,m,M){let ctx=canvas.getContext("2d");if(!ctx)throw Error("Canvas unavailable");let sun=M.norm([-.65,1,-.45]);function render(c,parts){ctx.fillStyle="#071318";ctx.fillRect(0,0,canvas.width,canvas.height);let faces=[],lidFaces=[];for(const o of parts)for(const f of m.groups[o.name].faces){let vs=f.v.map(v=>v.map((x,i)=>(x-o.pivot[i])*o.scale[i]+o.pivot[i]+o.offset[i])),n=M.norm(f.n.map((x,i)=>x/Math.max(.001,o.scale[i])));if(M.dot(n,M.sub(c.eye,vs[0]))<=0)continue;let pp=vs.map(v=>M.project(v,c));if(pp.some(v=>v[2]<.1||v.some(x=>!Number.isFinite(x))))continue;let z=pp.reduce((s,v)=>s+v[2],0)/pp.length,shade=.47+Math.max(0,M.dot(n,sun))*.49+Math.max(0,n[1])*.13;(o.name==="lid"?lidFaces:faces).push({pp,z,col:"rgb("+f.rgb.map(x=>Math.round(Math.min(1,x*shade)*255)).join(",")+")"});}faces.sort((a,b)=>b.z-a.z);faces.push(...lidFaces);for(let f of faces){ctx.beginPath();f.pp.forEach((v,i)=>i?ctx.lineTo(v[0],v[1]):ctx.moveTo(v[0],v[1]));ctx.closePath();ctx.fillStyle=f.col;ctx.fill();}}return {render,kind:"Canvas geometry"};}

function qualityPolicy(width,height,dpr,weak,gpu,mode,quality=1){
 const w=Math.max(1,width),h=Math.max(1,height);
 const native=Math.min(Math.max(1,dpr||1),mode==="still"||mode==="map"?2:1.35);
 const budget=mode==="still"||mode==="map"?(gpu?3200000:1600000):(gpu?(weak?950000:1700000):600000);
 const base=Math.min(native,Math.sqrt(budget/(w*h)));
 // Never compound multiple resolution reductions. Keep a CSS-pixel floor on normal displays.
 const lower=Math.min(base,gpu?.8:.7);
 return mode==="motion"?Math.max(lower,base*Math.max(.78,Math.min(1,quality))):base;
}

function start({
 host=document.getElementById("liveScene"),
 map=document.getElementById("cityMap"),
 mapCanvas=document.getElementById("cityRender"),
 notice=document.getElementById("sceneNotice")
}={}){
 if(!host)return null;
 const hasMap=Boolean(map&&mapCanvas);
 let canvas=document.createElement("canvas");canvas.setAttribute("aria-hidden","true");host.append(canvas);
 const M=maths();let m,renderer;const reduced=matchMedia("(prefers-reduced-motion: reduce)");
 const weak=(navigator.hardwareConcurrency||8)<=4||(navigator.deviceMemory||8)<=3;
 try{m=model(weak);renderer=webgl(canvas,m);}catch(e){canvas.remove();canvas=document.createElement("canvas");canvas.setAttribute("aria-hidden","true");host.append(canvas);try{m=model(true);renderer=fallback(canvas,m,M);}catch(e){if(notice)notice.hidden=false;return null;}}
 host.dataset.renderer=renderer.kind;host.classList.add("active");
 const gpu=renderer.kind==="WebGL";
 let w=0,h=0,frame=0,idleTimer=0,active=false,target=0,shown=-1,dirty=true,mapPending=false,mapReady=false,elapsed=0,lastTick=0,lastDraw=0,slow=0,fast=0,quality=1,contextLost=false,moving=false,lastMode="";
 function measure(){const nw=host.clientWidth,nh=host.clientHeight;if(nw!==w||nh!==h){w=nw;h=nh;dirty=true;}}
 measure();
 function resizeCanvas(width,height,ratio){
  const a=Math.max(1,Math.round(width*ratio)),b=Math.max(1,Math.round(height*ratio));if(canvas.width!==a)canvas.width=a;if(canvas.height!==b)canvas.height=b;
 }
 function resolution(width,height,mode){return qualityPolicy(width,height,window.devicePixelRatio,weak,gpu,mode,quality);}
 function draw(p,mode){
  if(!w||!h||contextLost)return;
  resizeCanvas(w,h,resolution(w,h,mode));renderer.render(M.camera(p,canvas.width,canvas.height),M.state(p,elapsed));shown=p;dirty=false;lastMode=mode;
  host.dataset.renderMode=mode;host.dataset.renderSize=canvas.width+"x"+canvas.height;
 }
 function snapshot(){
  if(!mapPending||contextLost||active)return;
  const mw=map.clientWidth,mh=mapCanvas.clientHeight;if(!mw||!mh)return;
  mapPending=false;resizeCanvas(mw,mh,resolution(mw,mh,"map"));const c=M.camera(1,canvas.width,canvas.height,true);
  renderer.render(c,M.state(1,0));mapCanvas.width=canvas.width;mapCanvas.height=canvas.height;
  const ctx=mapCanvas.getContext("2d");if(ctx){ctx.drawImage(canvas,0,0);map.classList.add("live-map");mapReady=true;for(const b of map.querySelectorAll("[data-district]")){const a=m.anchors[Number(b.dataset.district)],p=M.project(a,c);b.style.left=(M.clamp(p[0]/c.w,.09,.91)*100)+"%";b.style.top=(M.clamp(p[1]/c.h-.065,.12,.85)*100)+"%";}}
  dirty=true;lastMode="";
 }
 function schedule(){if(!frame&&!document.hidden&&!contextLost)frame=requestAnimationFrame(tick);}
 function clearIdle(){if(idleTimer){clearTimeout(idleTimer);idleTimer=0;}}
 function armIdle(){clearIdle();idleTimer=setTimeout(()=>{idleTimer=0;if(active&&!contextLost){moving=false;dirty=true;slow=0;fast=0;lastTick=0;schedule();}},180);}
 function tick(t){
  frame=0;if(document.hidden||contextLost){lastTick=0;return;}
  if(!active){lastTick=0;lastDraw=0;snapshot();return;}
  const dt=lastTick?Math.min(100,t-lastTick):16.7;lastTick=t;
  // Only adapt during scroll; idle geometry always restores its sharp pixel budget.
  if(gpu&&moving&&shown>=0&&lastDraw&&t-lastDraw<110){
   if(dt>27){slow++;fast=0;}else if(dt<19){fast++;slow=Math.max(0,slow-1);}else{fast=0;slow=Math.max(0,slow-1);}
   const next=slow>=7?Math.max(.78,quality-.11):fast>=50?Math.min(1,quality+.11):quality;
   if(next!==quality){quality=next;slow=0;fast=0;dirty=true;}
  }
  const mode=moving?"motion":"still",changed=Math.abs(target-shown)>.00025;
  const traffic=target>=.86&&!reduced.matches&&gpu;
  // Prefer sharp idle frames and a lower traffic cadence over lowering image quality.
  const interval=gpu?(moving?12:50):41;
  const mustDraw=dirty||changed||mode!==lastMode;
  if((mustDraw||traffic&&t-lastDraw>=interval)&&(!lastDraw||t-lastDraw>=interval||shown<0)){
   if(traffic)elapsed+=Math.min(100,lastDraw?t-lastDraw:16.7)/1000;
   draw(target,mode);lastDraw=t;
  }
  if(dirty||Math.abs(target-shown)>.00025||mode!==lastMode||traffic)schedule();else{lastTick=0;lastDraw=0;}
 }
 function render(p,visible=true){
  if(contextLost)return;
  const was=active,delta=Math.abs(p-target);active=visible&&!reduced.matches;target=p;
  if(active){
   if(!was){dirty=true;lastTick=0;lastDraw=0;moving=delta>.00001;}
   if(delta>.00001){moving=true;armIdle();}else if(moving&&!idleTimer)armIdle();
   if(dirty||Math.abs(target-shown)>.00025||target>=.86&&gpu)schedule();
  }else{
   clearIdle();moving=false;if(frame){cancelAnimationFrame(frame);frame=0;}lastTick=0;lastDraw=0;if(mapPending)schedule();
  }
 }
 function requestMap(){if(!hasMap)return;mapPending=true;if(!active)schedule();}
 if(hasMap&&"IntersectionObserver" in window){const io=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){requestMap();io.disconnect();}},{rootMargin:"120px"});io.observe(map);}else requestMap();
 if("ResizeObserver" in window)new ResizeObserver(()=>{measure();if(active&&dirty)schedule();}).observe(host);
 window.addEventListener("resize",()=>{measure();if(mapReady)requestMap();if(active)schedule();},{passive:true});
 document.addEventListener("visibilitychange",()=>{if(document.hidden){if(frame)cancelAnimationFrame(frame);frame=0;clearIdle();moving=false;lastTick=0;lastDraw=0;}else if(active||mapPending){dirty=true;schedule();}});
 reduced.addEventListener?.("change",()=>{render(target,active);if(reduced.matches)requestMap();});
 canvas.addEventListener("webglcontextlost",e=>{e.preventDefault();contextLost=true;active=false;clearIdle();if(frame)cancelAnimationFrame(frame);frame=0;if(notice)notice.hidden=false;host.classList.remove("active");});
 if(reduced.matches)requestMap();
 return {render,kind:renderer.kind};
}
window.FuseScene={start};
