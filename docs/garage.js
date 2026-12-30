(() => {
  "use strict";
  const kit=window.PelicanInspection;
  const $=id=>document.getElementById(id);
  const bikes=window.PelicanVehicles, game=window.PelicanEngine;
  const {samples}=bikes, prompt=window.PelicanCatalog.prompt;
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  const axes=["起步","极速","弹跳","滞空","稳定"];
  const factors=["轮径、脚蹼与踏板","车轮圆度与前后车轴","骑姿、座垫与握把","喉囊面积与嘴的朝向","接地、重心与车把"];
  const partNames={"rear-wheel":"后轮","front-wheel":"前轮",frame:"车架",saddle:"座垫",bars:"车把",pedals:"脚踏",body:"鸟身",feet:"脚蹼",wing:"翅膀",beak:"嘴",eye:"眼睛","wheel-order":"前后轮方向"};

  const clamp=(x,min,max)=>Math.min(max,Math.max(min,x));
  const sig=n=>n>0?"+"+n:String(n);
  const canvas=$("bike"), ctx=canvas.getContext("2d");
  let current=null, period=1, sheet=null, rolled=false, chosen=0, activeFault=0, step=0;
  let drawings=[], riding=false, withPins=false, playFrame=0, revealFrame=0, time=0,speed=0,angle=0,travel=0,previous=0;
  const seen=new Set();
  const keys=new Set();
  let manual=false,accumulator=0,trial,car;
  let motion={};
  const key=()=>period+"-"+current.key;
  const btns=[];
  const statsFor=game.stats;
  function resetTrial(){
    trial=game.start({scores:rolled?sheet.scores:current.base,faults:current.faults});
    manual=false;accumulator=0;motion={z:0,charge:0,tilt:0,brake:0,loose:0};
    time=0;speed=0;angle=0;travel=0;
  }
  function choose(art){
    const nextCar=bikes.build(art),next=nextCar.result;
    const index=typeof art==="number"?art:-1,name=nextCar.label;
    pause();cancelAnimationFrame(revealFrame);car=nextCar;
    current=next;chosen=index;activeFault=0;

    $("action").textContent="待发车";
    $("speed").textContent="0";
    btns.forEach((b,i)=>b.setAttribute("aria-pressed",String(i===index)));
    $("name").textContent=name;
    $("source").textContent=index===-1?"整车导入 · 本地车检":"试骑样车 0"+(index+1)+"  /  "+samples[index][1];
    $("bike").setAttribute("aria-label",name+"，"+(index===-1?"本地导入的整车":samples[index][1]));
    $("download").hidden=index===-1;
    $("uncertain").hidden=!next.absent.length;
    $("uncertain").textContent=next.absent.length?"待确认 · "+next.absent.map(k=>partNames[k]).join("、")+"。未识别的部件暂按中性值估算，不判故障，不授予称号。":"";
    if(index===0||bikes.store.get("shown",[]).includes(key()))seen.add(key());
    buildLayers();checkFaults();changePeriod();
  }
  function checkFaults(){
    const issues=current.faults;
    const issue=issues[activeFault];
    const [title,desc,tip]=kit.faultBook[issue]||(current.absent.length?
      ["缺少可测部件","部分图层没有识别出来，当前结果仅作试骑参考。","请按绘图提示词分组后重新导入。"]:
      ["两轮着地，脚踏实地","轮轴、踏板、车座和车把都通过了基础接触检查。","试骑时留意车头。平稳落地能保留速度，衔接下一跳。"]);
    $("fault").textContent=title;$("diagnosis").textContent=desc;$("tip").textContent=tip;
    $("more-faults").hidden=issues.length<=1;
    $("fault-count").textContent=issues.length?"故障 "+(activeFault+1)+" / "+issues.length:"基础车检";
  }
  function shiftFault(d){
    activeFault=(activeFault+current.faults.length+d)%current.faults.length;
    checkFaults();renderBike();
  }
  function changePeriod(){
    cancelAnimationFrame(revealFrame);
    rolled=seen.has(key());sheet=kit.draw(current,period);step=rolled?5:0;
    $("period").textContent=String(period).padStart(2,"0");
    $("craft").textContent=current.craft+" / 100";
    const probability=kit.odds(current.base);
    $("odds").textContent=current.absent.length?"待确认":probability===0?"0%":probability<.01?"<0.01%":probability.toFixed(2)+"%";
    resetTrial();showScore();renderBike();
  }
  function svg(tag,attrs,label) {
    const e=document.createElementNS("http://www.w3.org/2000/svg",tag);
    for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);
    if(label!==undefined)e.textContent=String(label);
    $("radar").append(e);return e;
  }
  const point=(i,r)=>[180+Math.sin(i*Math.PI*2/5)*r,144-Math.cos(i*Math.PI*2/5)*r];
  const points=a=>a.map((v,i)=>point(i,v).join(",")).join(" ");
  const polygon=(a,stroke,fill,width,other={})=>svg("polygon",{points:points(a),stroke,fill,"stroke-width":width,"stroke-linejoin":"round",...other});
  function radar(){
    $("radar").replaceChildren();
    const scores=current.base.map((v,i)=>i<step?sheet.scores[i]:v);
    for(const r of [100,80,60,40,20])polygon(Array(5).fill(r),"#c9d9d7",r===100?"#f4f8f1":"none",1);
    axes.forEach((_,i)=>{const [x,y]=point(i,100);svg("line",{x1:180,y1:144,x2:x,y2:y,stroke:"#ccdcda"})});
    polygon(Array(5).fill(85),"#c3472e","none",1.7,{"stroke-dasharray":"1.8 4"});
    polygon(current.base,"#607b90","#67859010",2,{"stroke-dasharray":"5 4"});
    if(step)polygon(scores,"#007c71","#0db89d40",2.8);
    const labels=[[180,15],[320,97],[271,250],[89,250],[40,97]];
    axes.forEach((name,i)=>{
      const [x,y]=point(i,scores[i]),[lx,ly]=labels[i];
      svg("circle",{cx:x,cy:y,r:4,fill:i<step?"#007c71":"#587286",stroke:"#fff","stroke-width":1.6});
      svg("text",{x:lx,y:ly,fill:"#294556","font-size":14,"font-weight":650,"text-anchor":"middle"},name);
      svg("text",{x:lx,y:ly+21,fill:i<step?"#006a60":"#486477","font-size":21,"font-weight":800,"text-anchor":"middle"},scores[i]);
    });
    $("radar").setAttribute("aria-label",(step===5?"本期性能，":"绘图底分，")+axes.map((v,i)=>v+scores[i]).join("，"));
  }
  function metrics(){
    const list=$("metrics");list.replaceChildren();
    const values=rolled?sheet.scores:current.base;
    const p=statsFor(values);
    const effect=[p[0].toFixed(2)+" m/s² 加速",p[1].toFixed(1)+" km/h 上限",p[2].toFixed(2)+" 秒蓄满",p[3].toFixed(2)+" 秒兜风",p[4].toFixed(1)+"° 着陆容差"];
    for(let i=0;i<5;i++){
      const block=document.createElement("section");block.className="stat";
      const add=(tag,text,css="")=>{const node=document.createElement(tag);node.textContent=text;node.className=css;block.append(node);return node};
      add("h3",axes[i]+"  ").append(Object.assign(document.createElement("strong"),{textContent:values[i]}));
      add("p",effect[i],"info");add("p",factors[i]);
      add("p","比例 "+current.shape[i]+" · 部件 "+current.detail[i]+" · 潜力 "+current.potential[i]);
      add("p",rolled?"底分 "+current.base[i]+"　手气 "+sig(sheet.boost)+"　单项 "+sig(sheet.mods[i]):"绘图底分 "+current.base[i]);
      list.append(block);
    }
  }
  function showScore(){
    const issued=rolled&&sheet.perfect;
    $("rank").classList.toggle("golden",issued);
    $("rank").textContent=current.absent.length?"试算":!rolled?"等待揭晓":issued?"★ 五边形战士":axes[sheet.scores.indexOf(Math.max(...sheet.scores))]+"见长";
    $("series").textContent=rolled?"本期性能":"待揭晓";
    const green=sheet.scores.filter(v=>v>=85).length;
    const weakest=axes[sheet.scores.indexOf(Math.min(...sheet.scores))];
    $("draw-line").textContent=!rolled?"虚线是整车的绘图底分。揭晓后，五项性能会同时受全车手气和各自的浮动影响。":
      (current.absent.length?"试算 · ":"")+"本期全车手气 "+sig(sheet.boost)+"，"+green+" 项达到 85 分。"+(issued?"五边形战士，带它上路吧！":green===5?"待确认的图层还需补全。":"最低项是"+weakest+"，还差 "+(85-Math.min(...sheet.scores))+" 分。");
    if(!current.absent.length&&Math.min(...current.base)<67){
      const i=current.base.indexOf(Math.min(...current.base));
      $("draw-line").textContent=(rolled?"本期手气 "+sig(sheet.boost)+"。":"")+axes[i]+"底分 "+current.base[i]+"，满签也到不了 85。试着重画"+factors[i]+"。";
    }
    $("reveal").disabled=false;$("advance").disabled=!rolled;
    $("reveal").classList.toggle("flame",!rolled);
    $("reveal").textContent=rolled?"重看本期结果":"揭晓本期手感";
    metrics();radar();
  }
  function reveal(){
    pause();cancelAnimationFrame(revealFrame);
    $("reveal").disabled=true;$("advance").disabled=true;
    $("draw-line").textContent="正在揭晓本期手感…";$("rank").textContent="开箱中";$("rank").classList.remove("golden");
    $("series").textContent="本期性能";step=0;
    const begin=performance.now();
    function frame(t){
      const update=reduced.matches?5:clamp(Math.floor((t-begin)/210)+1,0,5);
      if(update!==step){step=update;radar()}
      if(step===5){
        rolled=true;seen.add(key());
        bikes.store.set("shown",[...new Set([...bikes.store.get("shown",[]),key()])].slice(-40));
        pause();resetTrial();showScore();renderBike();$("speed").textContent="0";$("action").textContent="就绪";return
      }
      revealFrame=requestAnimationFrame(frame);
    }
    revealFrame=requestAnimationFrame(frame);
  }
  function buildLayers(){drawings=bikes.layers(car,1.5)}
  function renderBike(){
    if(!current)return;
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    const dpr=Math.min(2,devicePixelRatio||1);
    if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
      canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    }
    ctx.setTransform(dpr,0,0,dpr,0,0);
    const sea=h*.598,road=h*.862,small=w<445;
    const path=(d,fill,stroke,width=1)=>{
      const p=new Path2D(d);
      if(fill){ctx.fillStyle=fill;ctx.fill(p)}
      if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke(p)}
    };
    const rect=(x,y,ww,hh,color)=>{ctx.fillStyle=color;ctx.fillRect(x,y,ww,hh)};
    const oval=(x,y,a,b,c)=>{ctx.fillStyle=c;ctx.beginPath();ctx.ellipse(x,y,a,b,0,0,Math.PI*2);ctx.fill()};
    const bg=ctx.createLinearGradient(0,0,0,sea);
    bg.addColorStop(0,"#acdce7");bg.addColorStop(1,"#fff3ce");rect(0,0,w,sea+1,bg);
    oval(.78*w,.34*h,h*.104,h*.104,"#ffda81");
    const posmod=(v,m)=>((v%m)+m)%m;
    for(const [x,y,size] of [[.08,.385,.76],[.85,.41,.65],[.50,.19,.52]]){
      ctx.save();ctx.translate(posmod(w*x-travel*.6+100,w+175)-100,h*y);ctx.scale(size,size);
      path("M0 18Q3 9 19 10Q25 -4 45 3Q60 -14 83 5Q103 3 106 12Q126 12 136 18Z","#fffcf0");
      rect(18,23,49,3,"#fffcf0");rect(72,23,11,3,"#fffcf0");ctx.restore();
    }
    for(let i=0;i<3;i++){
      ctx.save();ctx.translate(w*(.17+.045*i),h*.30-8*(i%2));ctx.scale(.8-i*.12,.8-i*.12);
      path("M0 1Q7 0 12 7Q19 -2 26 0",null,"#4a7782",2);ctx.restore();
    }
    ctx.save();ctx.translate(0,sea);ctx.scale(w/620,h/420);
    path("M0 -26Q42 -64 86 -23Q131 -56 192 -9L234 -15L296 0H0ZM620 -42Q573 -54 536 -22L508 -32L453 -11L432 0H620Z","#83b8b3");
    path("M0 -12L18 -26L37 -18L60 -22L72 -6L91 1H0ZM620 -18L596 -23L591 -12L552 -18L517 -4L485 0H620Z","#548989");
    ctx.restore();
    rect(0,sea,w,road-sea+1,"#55b7c7");rect(0,sea,w,2,"#eefff3");
    for(let j=0;j<52;j++)rect(posmod(j*119.3-travel*4,w+28)-28,sea+4+(j*23.14)%(road-sea),5+j%9*2,1.8,j%3?"#9fdedb":"#f7f5db");
    ctx.save();ctx.translate(w*.91,sea+13);ctx.scale(small?.48:.68,small?.48:.68);
    path("M-27 0H24L15 7H-19Z","#34546c");path("M-4 -4V-40L-24 -4Z","#fff7d9");path("M0 -4V-32L18 -4Z","#eb6b49");ctx.restore();
    rect(0,road,w,h,"#294256");rect(0,road,w,5,"#1d3548");rect(0,road+5,w,3,"#83a7a7");
    for(let i=-1;i<=w/53+1;i++)rect(i*53-posmod(travel*86,53),road+13,29,3,"#e3dda9");
    rect(0,road+21,w,3,"#172e42");rect(0,road+24,w,6,"#d79b62");rect(0,road+30,w,4,"#a36a43");rect(0,road+34,w,h,"#704739");
    for(let j=-1;j<=w/80+1;j++){const x=j*80-posmod(travel*86,80);rect(x,road+24,3,44,"#4c3d36");rect(x+6,road+30,4,4,"#432f32")}
    const has=k=>current.faults.includes(k);
    const scale=Math.min(w/538,(h*.70)/360)*((time||riding) ? .77 : 1),baseY=current.all.b*2+2;
    const phase=riding?time%5:0, pulse=riding?Math.sin(angle*2):0;
    const braking=motion.brake;
    const lift=motion.z*65+(has("wheel")?Math.abs(pulse)*10:has("floor")?Math.max(pulse,0)*10:0);
    const pitch=motion.tilt+(has("saddle")?braking*.17:has("wing")?pulse*(motion.loose>0?.10:.025):has("floor")?.04:pulse*.005);
    const falling=has("saddle")?braking*23:0;
    oval(w/2,road+1,Math.max(80,177-motion.z*46)*scale,4,"#102c3e");
    ctx.save();ctx.translate(w/2,road-lift*scale);ctx.scale(scale,scale);
    ctx.translate(0,-70);ctx.rotate(pitch);ctx.translate(-240,70-baseY-falling);
    for(const {id,cv,x:bx,y:by,w:bw,h:bh} of drawings){
      const box=current.layers[id];
      ctx.save();
      if(box&&(id==="rear-wheel"||id==="front-wheel")){
        const x=box.x*2,y=box.y*2;
        ctx.translate(x,y);
        if(has("axle")&&riding)ctx.translate(-10*Math.sin(phase*4),0);
        if(has("wheel")&&riding)ctx.translate(0,box.h-Math.hypot(box.w*Math.sin(angle),box.h*Math.cos(angle)));
        ctx.rotate(angle);ctx.translate(-x,-y);
      }
      if(id==="feet"&&has("feet"))ctx.translate(13*pulse,-12*Math.abs(pulse));
      if(id==="wing"&&has("wing"))ctx.translate(0,10*pulse);
      if(["body","beak","eye","wing","other"].includes(id)&&riding){
        const seat=current.layers.saddle,ax=seat?seat.x*2:193,ay=seat?seat.y*2:188;
        ctx.translate(ax,ay);ctx.rotate(motion.charge*(id==="wing"?.067:.184));ctx.translate(-ax,-ay);
        ctx.translate(braking*(has("saddle")?30:2),(has("hover")?-12-12*pulse:2*pulse)+motion.charge*25);
      }
      if(id==="beak"&&has("mouth"))ctx.translate(pulse*14,pulse*4);
      if(id==="beak"&&has("reverse"))ctx.translate(-Math.abs(pulse)*10,0);
      ctx.drawImage(cv,bx,by,bw,bh);ctx.restore();
    }
    if(withPins){
      const bad={saddle:["saddle"],feet:["feet","pedals"],wing:["wing","bars"],wheel:["rear-wheel","front-wheel"],reverse:["beak"],axle:["frame"],floor:["front-wheel","rear-wheel"],hover:["saddle","body"],mouth:["beak"]}[current.faults[activeFault]];
      const focus=bad||["front-wheel","rear-wheel","bars","pedals","saddle"];
      for(const part of focus){
        const q=current.layers[part];if(!q)continue;
        ctx.beginPath();ctx.ellipse(q.x*2,q.y*2,q.w+8,q.h+8,0,0,Math.PI*2);
        ctx.setLineDash([8,5]);ctx.strokeStyle=bad?"#c4240c":"#03675b";ctx.lineWidth=2.5/scale;ctx.stroke();ctx.setLineDash([]);
        oval(q.x*2,q.y*2,6/scale,6/scale,"#fffdf5");oval(q.x*2,q.y*2,4/scale,4/scale,ctx.strokeStyle);
      }
    }
    ctx.restore();
    if(riding&&current.faults.length&&!motion.z){
      const call={saddle:"喙！刹车！",feet:"蹬了个寂寞",wing:"看！我没扶！",wheel:"哐当！",reverse:"你们跟上没？",axle:"轮子等等我！",floor:"咚、咚！",hover:"座呢？",mouth:"谁看见我嘴了？"}[current.faults[activeFault]];
      if(phase>3.25&&phase<4.65){
        ctx.font='bold 14px "Microsoft YaHei", sans-serif';
        const tw=ctx.measureText(call).width+22,x=clamp(w*.72,9,w-tw-9),y=h*.25;
        ctx.fillStyle="#fffef3";ctx.beginPath();ctx.roundRect(x,y,tw,30,10);ctx.fill();
        ctx.fillStyle="#94331c";ctx.fillText(call,x+11,y+20);
      }
    }
  }
  function animate(ts){
    if(!riding)return;
    accumulator+=clamp((ts-previous)/1000,0,.12);previous=ts;
    while(accumulator>=1/game.HZ){
      const drive=manual?(keys.has("ArrowRight")||keys.has("KeyD")):true;
      const brake=manual?(keys.has("ArrowLeft")||keys.has("KeyA")):(trial.t/game.HZ%5>3.35&&trial.t/game.HZ%5<4.25);
      game.tick(trial,(drive?1:0)|(brake?2:0)|(keys.has("Space")?4:0),true);
      accumulator-=1/game.HZ;
    }
    time=trial.t/game.HZ;travel=trial.x/game.M;angle=travel*1.428;
    speed=trial.v/game.V*3.6;
    motion={z:trial.z/game.M,charge:trial.charge/trial.bike.full,tilt:trial.pitch*Math.PI/180000,
      brake:trial.brake/24,loose:trial.loose,used:trial.used};
    const m=motion;
    $("speed").textContent=Math.round(speed);
    $("action").textContent=m.z?((trial.flap&&trial.glide<trial.bike.hang?"兜风 ":"腾空 ")+m.z.toFixed(2)+" m"):m.charge?"蓄力 "+Math.round(m.charge*100)+"%":trial.event?.id==="hard"&&trial.t-trial.event.t<60?"着陆损速":trial.v<0?"倒车":m.brake?"刹车":manual?"手动试骑":"自动试骑";
    $("jump").textContent=m.z?m.used?"已兜风":"再按兜风":m.charge?"松开起跳":"按住蓄力";
    renderBike();playFrame=requestAnimationFrame(animate);
  }
  function press(){start();keys.add("Space");$("jump").classList.add("pressed")}
  function release(){keys.delete("Space");$("jump").classList.remove("pressed")}
  function pause(){
    riding=false;cancelAnimationFrame(playFrame);
    keys.clear();if(trial){trial.charge=0;trial.input=0;trial.flap=false}motion.charge=0;
    $("jump").classList.remove("pressed");$("jump").textContent="按住蓄力";
    $("action").textContent="已暂停";
    $("ride").setAttribute("aria-pressed","false");$("ride").textContent="开始试骑";
  }
  function start(){
    if(riding)return;
    riding=true;previous=performance.now();
    $("ride").setAttribute("aria-pressed","true");$("ride").textContent="暂停试骑";
    playFrame=requestAnimationFrame(animate);
  }
  $("ride").onclick=()=>{if(riding)pause();else{manual=false;start()}};
  $("jump").onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();$("jump").setPointerCapture(e.pointerId);press()};
  $("jump").onpointerup=release;
  $("jump").onpointercancel=release;
  $("jump").addEventListener("click",event=>{if(event.detail===0&&event.pointerType===undefined){press();release()}});
  document.addEventListener("keydown",event=>{
    if(event.ctrlKey||event.metaKey||event.altKey||document.querySelector("dialog[open]"))return;
    if(!["KeyA","KeyD","ArrowRight","ArrowLeft","Space"].includes(event.code))return;
    if(event.code==="Space"&&event.target.matches("button:focus-visible")&&event.target!==$("jump")&&event.target!==$("ride")&&!riding)return;
    event.preventDefault();if(event.repeat||keys.has(event.code))return;
    keys.add(event.code);
    if(event.code==="Space")press();else{manual=true;start()}
  });
  document.addEventListener("keyup",event=>{
    if(!keys.delete(event.code))return;
    event.preventDefault();if(event.code==="Space")release();
  });
  window.addEventListener("blur",()=>{if(riding)pause()});
  $("pins").onclick=()=>{withPins=!withPins;$("pins").setAttribute("aria-pressed",String(withPins));renderBike()};
  $("prev-fault").onclick=()=>shiftFault(-1);
  $("next-fault").onclick=()=>shiftFault(1);
  $("reveal").onclick=reveal;
  $("advance").onclick=()=>{if(rolled)bikes.go("index.html",car.bike.art)};
  $("prompt-btn").onclick=()=>{if(riding)pause();$("copy-status").textContent="";$("prompt-text").value=prompt;$("prompt-dialog").showModal()};
  $("copy").onclick=async()=>{
    const field=$("prompt-text");field.focus();field.select();
    try{await navigator.clipboard.writeText(prompt);$("copy-status").textContent="已复制"}
    catch{let copied=false;try{copied=document.execCommand("copy")}catch{}$("copy-status").textContent=copied?"已复制":"已选中，请按 Ctrl+C 复制"}
  };
  $("download").onclick=()=>{
    if(chosen<0)return;
    const blob=new Blob([bikes.source(chosen)],{type:"image/svg+xml"});
    const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="pelican-"+(chosen+1)+".svg";a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),2000);
  };
  const modal=$("upload-dialog");
  const openFile=()=>{
    if(riding)pause();
    $("error").textContent="";$("source-input").value="";$("file").value="";
    if(!modal.open)modal.showModal();
  };
  async function read(file){
    if(!file)return;
    $("error").textContent="";$("source-input").value="";
    if(file.size>131072){$("error").textContent="文件超过 128 KB。";return}
    try{$("source-input").value=await file.text()}
    catch{$("error").textContent="文件读取失败，请直接粘贴源码。"}
  }
  $("file").onchange=()=>read($("file").files[0]);
  $("load-btn").onclick=openFile;
  $("confirm").onclick=()=>{
    try{choose($("source-input").value);modal.close();$("reveal").scrollIntoView({block:"nearest"})}
    catch(error){$("error").textContent=String(error.message).slice(0,125)}
  };
  for(const b of document.querySelectorAll("[data-close]"))b.onclick=()=>b.closest("dialog").close();
  document.addEventListener("dragover",event=>{event.preventDefault();document.body.classList.add("drag")});
  document.addEventListener("dragleave",()=>document.body.classList.remove("drag"));
  document.addEventListener("drop",event=>{
    event.preventDefault();document.body.classList.remove("drag");
    if($("prompt-dialog").open)$("prompt-dialog").close();
    openFile();read(event.dataTransfer.files[0]);
  });
  document.addEventListener("visibilitychange",()=>{if(document.hidden)pause()});
  samples.forEach((sample,index)=>{
    const b=document.createElement("button");b.type="button";b.textContent=sample[0];
    b.onclick=()=>choose(index);
    $("samples").appendChild(b);btns.push(b);
  });
  new ResizeObserver(renderBike).observe(canvas);
  const selected=bikes.load();
  choose(selected.bike.art);
  if(typeof selected.bike.art==="string"){
    const b=document.createElement("button");b.type="button";b.textContent="我的鹈鹕";
    b.onclick=()=>choose(selected.bike.art);b.setAttribute("aria-pressed","true");
    $("samples").prepend(b);btns[-1]=b;
    $("samples").addEventListener("click",()=>b.setAttribute("aria-pressed",String(chosen===-1)));
  }
  if(location.hash==="#import")openFile();
  if(location.hash==="#prompt")$("prompt-btn").click();
})();
