/* Everything on the pier is drawn locally. Rendering never feeds back into the race clock. */
(() => {
  "use strict";
  const E=window.PelicanEngine, B=window.PelicanVehicles;
  const ink="#17384b", cream="#fffae9", red="#f34e35", green="#00887b", gold="#ffd364";
  const mod=(v,n)=>((v%n)+n)%n,clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
  const palette=["#086c76","#624aac","#af4c18"];
  const scenery=[
    ["#77d3e6","#d8f4eb","#fff2c6","#5cb8c3","#2c99ac","#89d1cf","#468f97","#216577","#fffef0","#ffe17a"],
    ["#869fda","#ffceac","#ffe6b0","#9691b0","#536991","#948ab4","#636f94","#34496c","#ffe9c7","#fff0ae"],
    ["#213660","#405383","#bd8ea1","#45638e","#26466c","#7577a1","#444f7d","#263b5a","#9da7cc","#fff5c4"]
  ];
  const messages={
    perfect:"漂亮落地！",hard:"哐！落地损速",boost:"顺风加速！",saddle:"嘴先到站！",
    feet:"蹬了个寂寞",wing:"看！我没扶！",wheel:"借个弹力！",reverse:"嘴刹！",
    axle:"轮子等等我！",floor:"咚、咚！",hover:"等等我的车！",mouth:"嘴还在路上…"
  };
  const pathCache=new Map(),rigCache=new WeakMap(),mounts=new WeakMap();
  // The wheel midpoint belongs on the starting line. The visual centre of
  // a custom drawing can be elsewhere, especially with an oversized bill.
  function mount(car){
    if(mounts.has(car))return mounts.get(car);
    const {layers,all}=car.result,a=layers["rear-wheel"],b=layers["front-wheel"];
    const center=(a?.x??58)+(b?.x??178),floor=(a&&b?Math.max(a.b,b.b):all.b)*2+2;
    const span=Math.max(325,all.w*2),lift=car.bike.faults.includes("hover")?10:0;
    const geometry={center,floor,span,dx:(all.x*2-center)/span,dy:(all.y*2-floor-lift/2)/span,
      w:all.w*2/span,h:(all.h*2+lift)/span};
    mounts.set(car,geometry);return geometry;
  }
  function create(canvas) {
    const c=canvas.getContext("2d",{alpha:false});
    let W=1200,H=520,sea=290,deck=420,cx=280,px=54,back=300,cam=0,now=0,night=false,theme=scenery[0],small=false;
    let dpr=1,scale=1;
    const reduce=matchMedia("(prefers-reduced-motion: reduce)");
    function size(lobby){
      const w=canvas.clientWidth,h=canvas.clientHeight;
      if(!w||!h)return;
      H=lobby?640:720;
      dpr=Math.min(2,window.devicePixelRatio||1);
      W=w*H/h;scale=dpr*h/H;small=W<805;
      if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
        canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
      }
    }
    function finish(fill,stroke,lw=2){
      if(fill){c.fillStyle=fill;c.fill()}
      if(stroke){c.strokeStyle=stroke;c.lineWidth=lw;c.stroke()}
    }
    function rect(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
    function box(x,y,w,h,r,color,line,lw){c.beginPath();c.roundRect(x,y,w,h,r);finish(color,line,lw)}
    function ellipse(x,y,w,h,color,line,lw){c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);finish(color,line,lw)}
    function dot(x,y,r,color,line,lw){ellipse(x,y,r,r,color,line,lw)}
    function line(x,y,u,v,col,lw=2){c.beginPath();c.moveTo(x,y);c.lineTo(u,v);finish(null,col,lw)}
    function path(data,fill,stroke,lw=2){
      let p=pathCache.get(data);
      if(!p){p=new Path2D(data);pathCache.set(data,p)}
      if(fill){c.fillStyle=fill;c.fill(p)}
      if(stroke){c.strokeStyle=stroke;c.lineWidth=lw;c.stroke(p)}
    }
    function group(x,y,s,fn){c.save();c.translate(x,y);c.scale(s,s);fn();c.restore()}
    function text(str,x,y,size,color,align="center",weight=800){
      c.fillStyle=color;c.font=weight+' '+size+'px "Segoe UI","Microsoft YaHei",sans-serif';
      c.textAlign=align;c.textBaseline="middle";c.fillText(str,x,y)
    }
    function cloud(x,y,s){
      group(x,y,s,()=>{
        path("M0 41Q0 36 17 34C22 20 37 20 47 24C53 14 66 12 75 18C94 -13 144 -2 147 23C160 15 178 24 180 32Q209 33 211 41Z",theme[8]);
        box(26,47,103,4,2,theme[8]);box(143,47,22,4,2,theme[8]);
      });
    }
    function town(x,y,s){
      group(x,y,s,()=>{
        path("M-260 0Q-237 -24 -184 -32Q-120 -70 -81 -36Q-41 -62 0 -53Q58 -68 120 -31Q180 -25 241 0Z",theme[6]);
        for(let i=0;i<12;i++){
          const dx=-176+i*29,dy=-25-(i*17%21)+Math.abs(i-6)*2;
          const wall=night?"#657296":["#ffe7b9","#ffefda","#e6f1e2"][i%3];
          rect(dx,dy,26,29,wall);rect(dx+20,dy,6,29,night?"#47536e":"#cfccae");
          group(dx,dy,1,()=>path("M-3 0L4 -9H18L28 0Z",i%3?"#de7753":"#3e7d87"));
          for(let j=0;j<3;j++)rect(dx+3+j*7,dy+5,3,6,night?"#f9cb7a":"#428495");
        }
        path("M-249 0L-220 -12L-199 -10L-178 -20L-144 -13L-123 -17L-81 -14L-70 -21L-31 -17L-18 -22L16 -12L34 -18L95 -17L114 -24L140 -14L168 -19L192 -13L244 0Z",theme[7]);
      });
    }
    function island(x,y,s){
      group(x,y,s,()=>{
        path("M-155 0L-134 -17L-108 -19L-91 -32L-71 -35L-45 -48L14 -49L63 -37L80 -27L103 -25L128 -14L165 0Z",theme[7]);
        path("M-99 -24L-73 -38L-57 -38L-38 -54L27 -56L42 -44L67 -42L92 -23L53 -29L34 -24L25 -31L-11 -30L-18 -21L-26 -25L-29 -16L-49 -29L-57 -23L-66 -27Z",night?"#346373":"#428f7a");
        for(const [x,y] of [[-57,-46],[-40,-55],[35,-48],[69,-36]]){
          group(x,y,1,()=>{path("M-6 0Q-8 -20 0 -30Q7 -19 6 0Z",night?"#233956":"#277b75");line(0,-9,0,4,theme[7],3)});
        }
        path("M-18 -49L-11 -131H12L21 -49Z",cream,"#27516a",3);
        path("M-14 -100H16L18 -80H-16Z",red);
        path("M5 -130L12 -129L20 -50L9 -50Z","#1e4d682b");
        path("M-21 -48H24L21 -58H-19Z","#27516a");
        for(let i=0;i<2;i++)box(-3,-119+i*46,6,10,3,ink);
        rect(-11,-153,23,23,"#153d54");rect(-8,-150,6,15,"#ffd17a");rect(2,-150,6,15,"#ffe8a7");
        path("M-16 -152L0 -168L17 -152Z",red,ink,3);
        line(0,-180,0,-167,ink,3);path("M1 -180L21 -176L1 -171Z",red);
        line(-18,-129,19,-129,"#22455c",5);line(-18,-140,19,-140,"#22455c",2);
        for(let k=-18;k<=18;k+=6)line(k,-139,k,-130,ink,1.6);
        if(night)path("M-10 -149L-288 -184V-110L-10 -136Z","#fff3ac46");
        rect(23,-59,38,22,"#fff1c8");
        path("M20 -59L29 -73H52L65 -59Z","#e45737",theme[7],2);
        rect(31,-51,7,14,theme[7]);rect(44,-52,9,8,night?"#ffd374":theme[6]);
        path("M-129 0L-103 -10L-73 -9L-50 -20L-25 0ZM19 0L53 -18L78 -9L96 -11L112 0Z","#326c7d");
        box(-165,0,312,3,2,"#fbfff0");
      });
    }
    function boat(x,y,s,k){
      group(x,y+Math.sin(now*1.6+k)*2,s,()=>{
        c.rotate(.025*Math.sin(now*1.34+k));
        ellipse(2,8,53,3,"#235d762e");
        path("M-45 -2H48L32 10H-31Z",ink);
        path("M-44 -2H47L39 3H-38Z",cream);
        line(-5,-73,-5,-3,ink,2.8);
        path("M-11 -65L-11 -9H-41Z",cream);
        path("M0 -56Q27 -37 35 -10H0Z",k%2?"#ed6846":"#f7bc4c");
        path("M-3 -72L16 -67L-3 -62Z",red);
        line(-57,12,47,12,"#e4f8e8",3);
      });
    }
    function sky(lobby){
      const gradient=c.createLinearGradient(0,0,0,sea*1.02);
      gradient.addColorStop(0,theme[0]);gradient.addColorStop(.79,theme[1]);gradient.addColorStop(1,theme[2]);
      rect(0,0,W,sea+2,gradient);
      const sunX=W*(lobby?.809:.757),sunY=sea*(lobby?.403:.513),r=night?34:lobby?62:49;
      if(night)for(let k=0;k<47;k++)dot((k*233.16)%W,6+(k*53.483)%(sea*.73),k%5?.95:1.8,"#fffaed");
      dot(sunX,sunY,r*1.58,"#fffccd22");dot(sunX,sunY,r*1.26,"#ffffcf52");
      dot(sunX,sunY,r,theme[9]);dot(sunX,sunY,r*.91,night?"#fff3c0":"#ffeb96");
      for(const [a,b,s] of [[.015,.32,.72],[.35,.11,.64],[.53,.4,.46],[.718,.6,.63],[.89,.27,.83],[-.08,.70,1.05],[.37,.70,.77]]){
        const x=mod(a*W-cam*.008-now*1.7+248,W+480)-248;
        cloud(x,sea*b,s);
      }
      for(let i=0;i<6;i++){
        const x=mod(W*(.421+i*.04)-cam*.023+now*4,W+102)-40;
        const y=sea*(.32+(i%3)*.06)+Math.sin(now+i)*2;
        group(x,y,.63+(i%3)*.18,()=>{
          const h=8+Math.sin(i+now*3)*3;
          c.beginPath();c.moveTo(-13,0);c.quadraticCurveTo(-5,0,0,h);c.quadraticCurveTo(6,-1,14,1);finish(null,"#35718a",2.6)
        });
      }
      for(let i=-1;i<=W/640+1;i++){
        group(i*640-mod(cam*.043,640),sea,1,()=>{
          path("M-3 0L-3 -39Q40 -83 102 -44L140 -30Q199 -69 243 -47Q269 -73 312 -42Q363 -69 414 -32L477 -49Q523 -97 617 -49L643 -40V0Z",theme[5]);
          path("M-1 0V-13Q39 -45 80 -19L95 -25Q128 -46 213 -6Q265 -32 329 -12L375 -19L403 -14Q491 -35 526 -20Q570 -47 641 -14V0Z",theme[6]);
        });
      }
      const cycle=Math.max(1430,W+420);
      for(let i=-1;i<=1;i++){
        const move=i*cycle-mod(cam*.069,cycle);
        town((lobby?.045:.135)*W+move,sea,.81);
        island(.907*W+move,sea,lobby?.91:.64);
      }
      const water=c.createLinearGradient(0,sea,0,deck+50);
      water.addColorStop(0,theme[3]);water.addColorStop(.88,theme[4]);
      rect(0,sea,W,H-sea,water);rect(0,sea,W,3,"#eafbef");
      for(let i=0;i<120;i++){
        const y=sea+7+(i*37.169)%(deck-sea+10);
        const x=mod(i*273.13-cam*.112+now*(i%4-2)*4,W+77)-50;
        box(x,y,6+(i*17)%38,1.7+i%3*.45,1.5,i%4?"#e9fff561":"#f4fbdec4");
      }
      for(let k=0;k<9;k++){
        const x=Math.cos(k*6.9+now*.8)*24+sunX-26;
        box(x,sea+8+k*7,18+(k*43)%61,3,2,"#fff4bcaf");
      }
      for(const [a,b,s,k] of [[.37,26,.76,1],[.033,41,.43,2],[.81,18,.39,1]]){
        const x=mod(W*a-cam*.155+now*2+84,W+168)-84;
        boat(x,sea+b,s,k);
      }
    }
    function garland(x1,y1,x2,y2,drop){
      const at=t=>[x1+t*(x2-x1),y1+t*(y2-y1)+4*drop*t*(1-t)];
      const n=Math.max(4,Math.round(Math.abs(x2-x1)/36));
      for(let i=0;i<n;i++){
        const [x,y]=at(i/n),[u,v]=at((i+1)/n);
        line(x,y,u,v,ink,2.5);
        group(x+(u-x)*.12,y+(v-y)*.12,1,()=>{
          c.rotate(Math.atan2(v-y,u-x));
          const l=Math.hypot(u-x,v-y)*.72;
          c.beginPath();c.moveTo(0,0);c.lineTo(l,0);c.lineTo(l*.48+Math.sin(i+now*2)*3,24);c.closePath();
          finish([red,cream,gold,"#109a8b"][i%4],ink,1.6)
        });
      }
    }
    function pierPost(x,y,s=1,ring=false){
      group(x,y,s,()=>{
        box(-9,-59,18,62,3,"#97533c",ink,2.5);rect(-6,-55,4,53,"#d18950");rect(4,-58,4,58,"#753f3b");
        box(-12,-63,24,10,3,"#f4b568",ink,2.5);
        for(let k=0;k<3;k++)box(-12,-40+k*6,24,6,3,"#f9e3a3","#815142",1.5);
        if(ring){
          dot(0,-24,24,ink);dot(0,-24,21,cream);
          c.lineWidth=10;c.strokeStyle=red;c.lineCap="butt";
          for(let k=0;k<4;k++){c.beginPath();c.arc(0,-24,16.6,k*Math.PI/2-.39,k*Math.PI/2+.39);c.stroke()}
          dot(0,-24,11,theme[4],ink,2);
        }
      })
    }
    function dock(x1,x2,lobby){
      if(x2<=x1)return;
      c.save();c.beginPath();c.rect(x1,back-5,x2-x1,H-back+5);c.clip();
      const face=lobby?deck+21:back+3*laneGap,depth=face-back;
      rect(x1,back,x2-x1,depth,"#f3be73");
      const step=lobby?82:60;
      for(let i=-2;i<=W/step+3;i++){
        const k=i+Math.floor(cam/step),x=i*step-mod(cam,step);
        const dx=lobby?27:13;
        c.beginPath();c.moveTo(x+dx,back);c.lineTo(x+step+dx,back);c.lineTo(x+step,face);c.lineTo(x,face);c.closePath();
        finish(["#f9cf87","#f3b76c","#f7c278","#fdcf88"][mod(k,4)],"#c07d4c",1.6);
        line(x+dx+4,back+2,x+4,face-2,"#ffe4a4",2);
        for(let j=0;j<3;j++){
          const a=mod(k*47+j*29,step-20),b=mod(j*113+k*11,depth-9);
          const u=x+a+11+dx*(1-b/depth);
          line(u,back+b,u-3,back+b+9,"#d5925480",2);
        }
        for(const u of [x+11,x+step-10])dot(u,face-9,2.3,"#895239");
      }
      rect(x1,back-3,x2-x1,4,ink);rect(x1,back+1,x2-x1,5,"#ffeab3");
      if(!lobby){
        const y1=back+laneGap,y2=back+2*laneGap;
        rect(x1,back+6,x2-x1,y1-back-6,"#165d7440");
        rect(x1,y1,x2-x1,laneGap,"#ffecc43b");
        rect(x1,y2,x2-x1,face-y2,"#4b487640");
        for(const y of [y1,y2]){
          line(x1,y,x2,y,"#75453140",6);
          c.setLineDash([25,12]);c.lineDashOffset=cam%37;line(x1,y,x2,y,"#fffbe6",3);c.setLineDash([]);
        }
      }
      rect(x1,face,x2-x1,H-face,"#98583f");rect(x1,face,x2-x1,5,ink);
      rect(x1,face+5,x2-x1,5,"#ef9955");rect(x1,face+10,x2-x1,18,"#b97146");rect(x1,face+26,x2-x1,4,"#623e39");
      rect(x1,face+30,x2-x1,5,"#75483b");rect(x1,face+35,x2-x1,H,"#4e4850");
      for(let k=-1;k<W/121+2;k++){
        const x=k*121-mod(cam,121);
        line(x,face+5,x,face+26,"#623e39",3);
        dot(x+11,face+17,3,"#714338");dot(x-10,face+17,3,"#714338");
        line(x+31,face+20,x+62,face+20,"#dd9156",2);
        line(x+18,face+37,x+69,face+85,"#905638",13);
        box(x-14,face+31,28,78,2,"#7c4d3c",ink,3);
        rect(x-10,face+34,5,62,"#af6844");rect(x-14,face+46,28,6,ink);
        rect(x+14,face+40,99,4,"#283748");
      }
      c.restore();
    }
    function flag(x,y,color,label,units){
      group(x,y,units,()=>{
        line(0,-112,0,0,ink,5);line(0,-112,0,0,cream,2);
        dot(0,-112,5,gold,ink,2);
        path("M2 -107H75L64 -93L75 -78H2Z",color,ink,2);
        text(label,33,-92,14,cream);
      })
    }
    function shoreline(lobby,gaps){
      const y=back-2;
      function inGap(x){return gaps.some(([l,r])=>l-4<=x&&x<=r+4)}
      const spacing=lobby?178:171;
      for(let i=-2;i<W/spacing+2;i++){
        const x=i*spacing-mod(cam+36,spacing);
        if(!inGap(x)&&!inGap(x+spacing)){
          c.beginPath();c.moveTo(x,y-34);c.quadraticCurveTo(x+spacing/2,y+6,x+spacing,y-34);finish(null,"#634a3f",5);
          c.beginPath();c.moveTo(x,y-35);c.quadraticCurveTo(x+spacing/2,y+5,x+spacing,y-35);finish(null,"#f3c477",2.5);
        }
        if(!inGap(x))pierPost(x,y,.92,mod(i+Math.floor((cam+36)/spacing),5)===1);
      }
      let x=0;
      for(const [left,right] of gaps){
        dock(x,left,lobby);x=right;
        for(const u of [left,right]){
          rect(u-3,back,6,H-back,ink);
          rect(u-4,back,8,3*laneGap,"#fb753c");
          for(let i=0;i<3*laneGap-9;i+=19)rect(u-4,back+i,8,10,cream);
        }
        for(const [u,v] of [[left-31,left-11],[right+11,right+31]]){
          for(let i=0;i<5;i++)line(u+i*21,deck+21,v+i*21,deck+35,"#fff2cd55",2);
        }
      }
      dock(x,W,lobby);
    }
    function checkered(x,y,w,h,s){
      c.save();c.beginPath();c.rect(x,y,w,h);c.clip();
      for(let j=0;j<h/s;j++)for(let i=0;i<w/s;i++)rect(x+i*s,y+j*s,s+.4,s+.4,(i+j)%2?cream:ink);
      c.restore()
    }
    function startLine(x,lobby){
      const h=lobby?173:92;
      checkered(x-12,back+2,24,lobby?deck+18-back:3*laneGap-4,12);
      group(x,back,1,()=>{
        box(-7,-h-17,14,h+15,4,cream,ink,3);
        for(let j=0;j<h-14;j+=32)rect(-5,-h+j,10,16,red);
        dot(0,-h-19,9,gold,ink,3);
        group(6,-h-11,1,()=>{
          const width=lobby?58:91, height=lobby?39:46;
          box(0,0,width,height,4,cream,ink,4);checkered(1,1,width-2,height-2,lobby?9.35:13.5);
        });
        if(!lobby){
          box(10,-51,60,26,5,ink);text("0 m",40,-39,16,cream);
        }
      });
    }
    function crate(x,y,w,h){
      const d=Math.min(7,w*.12);
      box(x,y-h,w,h,2,"#bf5f35",ink,3);
      rect(x+d,y-h+d,w-2*d,h-2*d,"#df8950");
      line(x+4,y-4,x+w-4,y-h+4,"#9c4929",7);
      line(x+5,y-6,x+w-5,y-h+5,"#ffd284",5);
      line(x+5,y-h+5,x+w-5,y-4,"#9c4929",7);
      line(x+5,y-h+4,x+w-5,y-5,"#ffcb71",5);
      line(x+3,y-h+2,x+w-3,y-h+2,"#ffda8b",3);
      for(const u of [x+4,x+w-4])for(const v of [y-5,y-h+5])dot(u,v,1.6,ink);
    }
    function obstacle(o,x){
      const w=o.width*px/100,h=o.height*px/100;
      if(o.kind==="gap")return;
      if(o.kind==="boost"){
        for(let i=0;i<3;i++){
          const at=x+w*(.1+i*.28);
          group(at,deck,px/51,()=>{
            path("M0 -15H12L28 0L12 15H0L16 0Z","#05ae8d",ink,2);
          });
        }
        return
      }
      if(o.kind==="net"){
        const y=deck-px*1.83;
        line(x,deck,x,y-53,ink,5);line(x+w,deck,x+w,y-53,ink,5);
        box(x,y-46,w,48,4,"#328a93bc",ink,3);
        for(let i=0;i<w-12;i+=13){
          line(x+i,y-43,x+i+10,y-1,"#fff8dbaf",2);line(x+i+10,y-43,x+i,y-1,"#fff8dbaf",2);
        }
        for(let i=0;i<w;i+=15)dot(x+5+i,y,4,i%2?cream:red,ink,1);
        box(x+w/2-22,y-36,44,25,5,ink);text("↓",x+w/2,y-25,21,gold);
        return
      }
      ellipse(x+w/2,deck+2,w*.69,5,"#49281f50");
      if(o.kind==="buoy"){
        group(x+w*.5,deck,1,()=>{
          box(-w*.25,-h,w*.5,h,Math.min(w*.24,9),red,ink,3);
          rect(-w*.22,-h*.69,w*.44,h*.24,cream);
          box(-w*.5,-6,w,7,3,ink);
          line(-2,-h+5,-2,-h+8,cream,2);
        });
      }else if(o.kind==="stack"){
        crate(x,deck,w,h*.5);
        crate(x+2,deck-h*.5,w-4,h*.5);
      }else crate(x,deck,w,h);
    }
    function rider(car,s,x,y,width,alpha,lobby=false){
      if(!rigCache.has(car)||lobby&&rigCache.get(car).resolution<2){
        const res=lobby?2:1.3;
        rigCache.set(car,{layers:B.layers(car,res),resolution:res});
      }
      const {layers}=rigCache.get(car),result=car.result,f=s.bike.fault;
      const {center,floor,span}=mount(car),factor=width/span;
      const angle=s.x/E.M*1.428,step=Math.sin(angle*2),braking=s.brake/24;
      const tilt=s.pitch*Math.PI/180000+(f.has("wing")&&s.loose?step*.09:0);
      const lift=s.z/E.M*px+(f.has("wheel")?Math.abs(step)*7*factor:0);
      const bounce=lobby?Math.sin(now*2.3)*3:0;
      const charge=s.charge/s.bike.full;
      c.save();c.globalAlpha=alpha;
      const flying=s.flap&&s.glide<s.bike.hang;
      if(!lobby && (s.v>8*E.V||s.boost||flying)){
        const trail=s.boost?gold:flying?"#fffae1":"#fffdf7a8";
        for(let k=0;k<5;k++){
          const xx=x-width*.39-mod(s.t*2+k*43,53),yy=y-lift-width*(.15+k*.082);
          line(xx,yy,xx-8-(k*31%27),yy,trail,s.boost?3.6:2.2)
        }
      }
      ellipse(x,y+3,width*(.4-.08*Math.min(2,s.z/E.M)),width*.031,lobby?"#653a365d":"#43292057");
      c.translate(x,y-lift);c.scale(factor,factor);
      c.translate(0,-70);c.rotate(tilt);c.translate(-center,70-floor);
      for(const part of layers){
        const {id,cv,box:q}=part;
        c.save();
        if(q&&(id==="rear-wheel"||id==="front-wheel")){
          const u=q.x*2,v=q.y*2;
          c.translate(u,v);
          if(f.has("axle"))c.translate(-step*10,0);
          if(f.has("wheel"))c.translate(0,q.h-Math.hypot(q.w*Math.sin(angle),q.h*Math.cos(angle)));
          c.rotate(angle);c.translate(-u,-v);
        }
        if(id==="feet"||id==="pedals"){
          c.translate(10*Math.sin(angle),-8*Math.cos(angle)+8);
          if(id==="feet"&&f.has("feet"))c.translate(12*step,-12*Math.abs(step));
        }
        if(["body","wing","eye","beak","other"].includes(id)){
          // Charge reads in the pose. Lean from the saddle without squashing art.
          const seat=result.layers.saddle;
          const ax=seat?seat.x*2:193,ay=seat?seat.y*2:188;
          c.translate(ax,ay);
          c.rotate(charge*(id==="wing"?.067:.184));
          c.translate(-ax,-ay);
          c.translate(braking*(f.has("saddle")?32:3),charge*25+step*2+(f.has("hover")?-10-step*8:0)+bounce);
        }
        if(id==="wing"&&f.has("wing"))c.translate(0,-12*step);
        if(id==="beak"){
          if(f.has("mouth"))c.translate(step*14,step*4);
          if(flying&&q){c.translate(q.l*2,q.y*2);c.rotate(-.105);c.translate(-q.l*2,-q.y*2)}
        }
        c.drawImage(cv,part.x,part.y,part.w,part.h);c.restore();
      }
      c.restore();
      if(!lobby && flying){
        group(x+width*.48,y-lift-width*.56,width/130,()=>{
          path("M0 -8Q38 -5 43 -29Q49 -51 34 -46Q22 -42 31 -34M1 -13Q25 -19 17 -31",null,cream,3);
        });
      }
    }
    function label(x,y,str,bg,fs=15){
      c.font='800 '+fs+'px "Segoe UI","Microsoft YaHei",sans-serif';
      const w=c.measureText(str).width+20;
      x=clamp(x,w/2+4,W-w/2-4);
      box(x-w/2,y-fs*.94,w,fs*1.85,fs*.67,bg,"#fffdf0",2);
      text(str,x,y,fs,cream);
    }
    function showLobby(car,s){
      sea=348;deck=551;back=488;cam=0;theme=scenery[0];night=false;
      sky(true);shoreline(true,[]);
      const shape=mount(car);
      const width=Math.min(W*.445,515,(deck-102)/Math.max(.01,shape.h/2-shape.dy));
      const x=clamp(W*.667,W*.45-width*(shape.dx-shape.w/2),W*.93-width*(shape.dx+shape.w/2));
      garland(W*.57,45,W*1.03,38,67);
      garland(-12,42,W*.278,35,47);
      c.save();c.globalAlpha=.55;
      checkered(x-width*.55,back+7,32,deck-back+10,10);
      c.restore();
      rider(car,s,x,deck,width,1,true);
      if(W>925){
        group(W*.12,back,1,()=>{
          path("M-26 -4L-22 -22H25L28 -4Z",ink);box(-31,-30,62,11,4,"#294654",ink,2);
          line(-20,-26,13,-26,"#739598",2);
        });
        group(W*.96,deck,.79,()=>{crate(-21,0,72,58);crate(-70,4,52,41)});
      }
    }
    // Three fixed lanes. An occupied lane can hold any number of recordings.
    // All physics positions stay on the same world X axis, including the start line.
    // A lane is a translation only. All three use the same scale in both axes.
    const laneGap=170;
    const stamps=new WeakMap();
    function packRider(e,s,x,y,size,alpha){
      const car=e.car;
      if(!stamps.has(car))stamps.set(car,B.thumbnail(car,132));
      const image=stamps.get(car),{center,floor,span}=mount(car),k=size/span;
      c.save();c.globalAlpha=alpha;c.translate(x,y-s.z/E.M*px-70*k);c.rotate(s.pitch*Math.PI/180000);
      c.translate(0,70*k);
      c.drawImage(image,-center*k,-floor*k,480*k,360*k);c.restore();
    }
    function showField(state,screen,size){
      const {session,entries,phase}=state, p=session.player;
      const dense=entries.length>12;
      const packed=entries.length>100;
      const groups=new Map(), off=[0,0,0,0], marks=new Set();
      for(let i=0;i<session.ghosts.length;i++){
        const g=session.ghosts[i],x=screen(g.s.x),at=screen(g.record.cm*E.CM);
        const lane=g.lane,col=palette[i%2];
        if(g.s.reason!=="out"&&at>=0&&at<W-6&&phase==="race"){
          const cell=Math.floor(at/92);
          if(!marks.has(cell)){
            marks.add(cell);flag(at,back,col,(g.record.cm/100).toFixed(1),.76);
          }
        }
        if(g.s.reason&&p.t-g.s.t>34)continue;
        if(x< -size*.38||x>W+size*.38){off[(lane===1?2:0)+(x>W?1:0)]++;continue}
        const key=lane+"/"+Math.floor(x/(dense?70:96));
        if(!groups.has(key))groups.set(key,{members:[],count:0,lane});
        const group=groups.get(key);
        // When a crowd overlaps, composite a few full drawings and a count.
        // Other riders are still simulated and ranked individually.
        if(!packed||group.members.length<5)group.members.push({i,g,x});
        group.count++;
      }
      const labels=[];
      for(const {members,lane,count} of groups.values()){
        const y=deck+lane*laneGap;
        const width=size;
        // Only the centre lane is fully opaque. Keep the lower lane behind the player.
        for(let k=members.length-1;k>=0;k--){
          const {i,g,x}=members[k];
          const alpha=g.s.reason?Math.max(0,.64-(p.t-g.s.t)/54):k===0?.85:.58;
          if(dense)packRider(entries[i],g.s,x,y,width,alpha);
          else rider(entries[i].car,g.s,x,y,width,alpha);
        }
        const {i,g,x}=members[0],short=Array.from(entries[i].display).slice(0,5).join("");
        const str=count>1?short+" +"+(count-1):short;
        const atX=x-width*1.08,atY=y-width*.38;
        if(!labels.some(pos=>pos.lane===lane&&Math.abs(pos.x-atX)<99)){
          labels.push({x:atX,y:atY,lane,str,col:palette[i%2]});
        }
      }
      for(const a of labels)label(a.x,a.y,a.str,a.col,small?19:15);
      for(let i=0;i<4;i++){
        if(!off[i])continue;
        const y=deck+(i>=2?1:-1)*laneGap-24;
        label(i%2?W-38:38,y,(i%2?"":"‹ ")+off[i]+" 人"+(i%2?" ›":""),palette[i>=2?1:0],14);
      }
    }
    function drawObstacles(list,screen,offset){
      c.save();
      c.translate(0,offset);
      if(offset)c.globalAlpha=.86;
      for(const o of list)obstacle(o,screen(o.x));
      c.restore();
    }
    function showRace(state){
      const {session,car,visible,phase}=state;
      const p=session.player,t=p.t/E.HZ;
      sea=123;back=158;deck=back+2*laneGap-21;
      px=W/E.VIEW;
      cam=session.camera/E.M*px;
      const screen=pos=>(pos-session.camera)/E.M*px+E.REAR*px;
      cx=screen(p.x);
      const index=Math.floor(session.camera/E.M/450)%3;
      theme=scenery[index];night=index===2;
      const size=px*2.76;
      const intro=phase==="intro"||phase==="pause"&&state.holdIntro;
      c.save();
      if(intro){
        // Fit the painted bounds, with space for the title and letterbox.
        // Reduced motion holds this shot, then cuts straight to the grid.
        const shape=mount(car),sx=cx+shape.dx*size,sy=deck+shape.dy*size;
        const fit=Math.min(5.7,W*.52/(shape.w*size),H*.68/(shape.h*size));
        const time=reduce.matches ? .45 : state.intro;
        const u=clamp((time-.45)/.55,0,1);
        const blend=1-u*u*(3-2*u);
        const zoom=1+blend*(fit*(.97+.03*Math.min(1,time/.45))-1);
        c.translate(sx+(W*.55-sx)*blend,sy+(H*.49-sy)*blend);
        c.scale(zoom,zoom);
        c.translate(-sx,-sy);
      }
      sky(false);
      const obstacles=E.inView(session.camera-(E.REAR+1)*E.M,session.camera+(E.VIEW-E.REAR+1)*E.M);
      const gaps=obstacles.filter(o=>o.kind==="gap").map(o=>[screen(o.x),screen(o.end)]);
      shoreline(false,gaps);
      if(screen(0)>-280){
        startLine(screen(0),false);
        garland(screen(0)-276,7,screen(0)+251,-10,45);
      }
      let marker=Math.max(50,Math.ceil((session.camera/E.M-E.REAR)/50)*50);
      for(;screen(marker*E.M)<W+40;marker+=50){
        const x=screen(marker*E.M);
        if(!gaps.some(([l,r])=>x>=l-14&&x<=r+14))flag(x,back,green,marker+"m",.86);
      }
      drawObstacles(obstacles,screen,-laneGap);
      drawObstacles(obstacles,screen,laneGap);
      if(visible)showField(state,screen,size);
      drawObstacles(obstacles,screen,0);
      const hit=p.event?.id==="retry"&&p.t-p.event.t<42;
      if(hit&&!reduce.matches){
        const gap=p.event.kind==="gap",progress=(p.t-p.event.t)/42;
        const recoil=Math.sin(progress*Math.PI)*(1-progress);
        c.save();c.translate(cx,deck);c.translate(0,(gap?1:-.46)*recoil*px);
        c.rotate(recoil*p.event.direction*.52);c.translate(-cx,-deck);
        rider(car,p,cx,deck,size,1);c.restore();
        c.save();c.globalAlpha=1-progress;
        for(let i=0;i<13;i++){
          const a=i*17.17;
          const u=cx+Math.sin(a)*progress*(53+i*5);
          const v=deck-15-Math.abs(Math.cos(a))*progress*(140+i*5)+progress*progress*82;
          group(u,v,1-progress*.38,()=>{
            c.rotate(progress*5+i);
            box(-6,-3,12,6,2,gap?cream:i%3?gold:red,ink,1);
          })
        }
        c.restore();
      } else {
        rider(car,p,cx,deck,size,1);
        if(!p.z&&p.v>6*E.V&&!reduce.matches){
          for(let i=0;i<6;i++){
            const life=mod(t*2.8+i/6,1);
            dot(cx-size*.37-life*44,deck-3-22*life+18*life*life,(1-life)*5,"#fff3ccce");
          }
        }
        const event=p.event;
        const gradedLanding=p.grade?.t===event?.t&&(event?.id==="perfect"||event?.id==="hard");
        if(event&&!gradedLanding&&p.t-event.t<74&&messages[event.id]){
          const y=deck-size*.81-p.z/E.M*px-23-(p.t-event.t)*.26;
          label(cx+size*.62,y,messages[event.id],["hard","feet","axle"].includes(event.id)?"#b93b24":green,small?19:16);
        }
        if(phase==="count")label(cx+size*.78,deck-size*.38,"你","#c43a20",17);
      }
      c.restore();
    }
    function draw(state,time){
      size(state.phase==="ready");c.setTransform(scale,0,0,scale,0,0);
      c.lineJoin="round";c.lineCap="round";c.imageSmoothingQuality="high";
      now=reduce.matches?0:state.phase==="ready"?time*.001:state.session.player.t/E.HZ;
      if(state.phase==="ready")showLobby(state.car,state.session.player);
      else showRace(state);
    }
    return {draw};
  }
  window.PelicanScene={create,palette};
})();
