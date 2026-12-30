(() => {
  "use strict";
  const E=window.PelicanEngine, B=window.PelicanVehicles, R=window.PelicanRecords;
  const $=id=>document.getElementById(id), scene=window.PelicanScene.create($("scene"));
  const state={phase:"ready",visible:true,guide:B.store.get("guide",true),impact:0};
  let lobby,remaining=0,beforePause="",saved=null,accumulator=0,flashUntil=0,lastTime=0,lastDraw=0;
  let flags=[],nextFlag=0,lastPass=-150,beepTick=-1,lastEvent=null,nowBest=0,hudTick=-1;
  const controls=new Map(), keymap={ArrowRight:1,KeyD:1,ArrowLeft:2,KeyA:2,Space:4};
  const mask=()=>{let bits=0;for(const v of controls.values())bits|=v;return bits};
  const reduce=matchMedia("(prefers-reduced-motion: reduce)");
  let audio=null, sound=B.store.get("sound",false);
  function audioOn() {
    if(!sound)return;
    try{
      if(!audio)audio=new AudioContext();
      if(audio.state==="suspended")audio.resume().catch(()=>{});
    }catch{sound=false}
  }
  // Short non-musical effects. Volume is local to this tab.
  function fx(effect){
    if(!sound||audio?.state!=="running")return;
    const cues={count:[660,520,.08],start:[1100,1280,.14],jump:[190,690,.18],
      land:[100,36,.1],hard:[128,31,.23],perfect:[430,980,.14],
      crash:[230,30,.42],glide:[710,320,.18],boost:[290,970,.25],record:[880,1650,.25]};
    const params=cues[effect];if(!params)return;
    const [a,b,d]=params,osc=audio.createOscillator(),gain=audio.createGain(),t=audio.currentTime;
    osc.type=effect==="crash"?"triangle":"sine";
    osc.frequency.setValueAtTime(a,t);osc.frequency.exponentialRampToValueAtTime(b,t+d);
    gain.gain.setValueAtTime(.001,t);gain.gain.linearRampToValueAtTime(.092,t+.009);
    gain.gain.exponentialRampToValueAtTime(.001,t+d);
    osc.connect(gain);gain.connect(audio.destination);osc.start(t);osc.stop(t+d+.015);
  }
  function audioButton(){
    $("sound").querySelector("use").setAttribute("href",sound?"#i-volume":"#i-mute");
    $("sound").setAttribute("aria-label",sound?"关闭音效":"开启音效");
    $("sound").setAttribute("aria-pressed",String(sound));$("sound").title=sound?"关闭音效":"开启音效";
  }
  $("sound").onclick=()=>{sound=!sound;audioOn();B.store.set("sound",sound);audioButton();fx("count");$("sound").blur()};
  function releaseAll(){
    controls.clear();document.querySelectorAll(".touch .pressed").forEach(b=>b.classList.remove("pressed"));
  }
  function updatePhase(phase){
    state.phase=phase;
    document.body.dataset.phase=phase;
    const home=phase==="ready", active=phase==="race"||phase==="count";
    $("lobby").hidden=$("paddock").hidden=!home;
    $("race-ui").hidden=home;
    $("live").hidden=!active;
    $("count").hidden=phase!=="count";$("paused").hidden=phase!=="pause";
    $("ended").hidden=phase!=="end";
    $("pause").disabled=!active;$("stop").disabled=phase!=="race";
    $("scene").setAttribute("aria-label",home?"南风栈桥，鹈鹕骑着自行车停在海边。":"南风栈桥，全员从 0 米出发的轨迹竞速。");
    if(!active)releaseAll();
    if(phase!=="race")$("celebrate").hidden=true;
    lastDraw=0;
  }
  function reset(){
    state.session=E.race(state.car.bike,state.entries.map(e=>e.run));
    accumulator=0;remaining=0;beepTick=-1;state.impact=0;flashUntil=0;
    lastTime=performance.now();lastEvent=null;saved=null;nowBest=0;hudTick=-1;
    flags=state.entries.slice().sort((a,b)=>a.run.cm-b.run.cm);
    nextFlag=0;lastPass=-150;
    $("splits").replaceChildren();
    state.entries.slice(0,3).forEach((_,i)=>{
      const span=document.createElement("span");span.style.background=PelicanScene.palette[i];$("splits").append(span);
    });
    updatePhase("ready");
    scene.draw(state,lastTime);
  }
  function start(quick=false){
    if(lobby.open()||state.loading)return;
    audioOn();
    const held=new Map(controls);
    reset();
    for(const [k,v] of held)controls.set(k,v);
    remaining=quick?.76:2.25;
    updatePhase("count");
    $("count").textContent=quick?"1":"3";
    $("race-tip").textContent="按住 → 或 D 蹬车，倒数结束后同时计时";
    $("race-detail").textContent="你和 "+state.entries.length+" 名对手从 0 米同时出发。中道只有你，历史车手分在上下两道。";
    const top=lobby.best();nowBest=top?top.run.cm:0;
    if(document.activeElement instanceof HTMLElement)document.activeElement.blur();
    const box=$("cabinet").getBoundingClientRect();
    if(box.top<0 || box.bottom>innerHeight)$("cabinet").scrollIntoView({block:"nearest"});
    hud();scene.draw(state,performance.now());
  }
  function pause(){
    if(!["count","race"].includes(state.phase))return;
    beforePause=state.phase;updatePhase("pause");
  }
  function resume(){
    if(state.phase!=="pause")return;
    lastTime=performance.now();updatePhase(beforePause);$("resume").blur();
  }
  function end(){
    const p=state.session.player;
    if(!p.t){reset();return}
    const run=E.finish(state.session,state.car.bike,state.name);
    run.uid=Array.from(crypto.getRandomValues(new Uint8Array(12)),b=>b.toString(16).padStart(2,"0")).join("");
    const rows=[{run,me:true},...state.entries].sort((a,b)=>b.run.cm-a.run.cm||a.run.ticks-b.run.ticks);
    const order=rows.findIndex(e=>e.run.cm===run.cm&&e.run.ticks===run.ticks)+1;
    const tips={
      box:"木箱前约 10 米开始按住空格，在绿色标线中间松开。",
      buoy:"浮标不高。提前蓄好力，别等前轮碰到它才跳。",
      gap:"带着速度冲到断桥边再松开蓄力。快落水时再按住空格兜风。",
      stack:"高货箱需要满蓄力，尽量在最高点越过箱子。",
      net:"晾渔网下方才是路。上一跳少兜风，早点落地。",
      stop:"下次选中自己的轨迹，看看在哪一段能骑得更快。"
    };
    $("reason").textContent=E.fail[run.reason];
    $("rank").textContent=rows.length>1?"同场第 "+order+" / "+rows.length+" 名":"单人练习";
    $("result-distance").textContent=(run.cm/100).toFixed(2);
    $("lesson").textContent=tips[run.reason];
    $("ranking").replaceChildren();
    let pos=1;
    rows.forEach((r,i)=>{
      if(i&&(rows[i-1].run.cm!==r.run.cm||rows[i-1].run.ticks!==r.run.ticks))pos=i+1;
      r.position=pos;
    });
    const bestRows=rows.length>4?[...rows.slice(0,3),rows.find(r=>r.me)]:rows;
    for(const r of new Set(bestRows)){
      const line=document.createElement("div");line.className="row"+(r.me?" you":"");
      const name=document.createElement("span");name.textContent=r.position+"　"+r.run.name+(r.me?"（你）":"");
      const score=document.createElement("span");score.textContent=R.metres(r.run.cm)+" · "+(r.run.ticks/E.HZ).toFixed(2)+" s";
      line.append(name,score);$("ranking").append(line);
    }
    $("all-ranks").hidden=rows.length<=4;$("all-ranks").onclick=()=>lobby.ranking(rows);
    let status="";
    saved=null;
    try{
      const result=lobby.save(run);saved=result.row;
      status=(result.improved?"个人最佳 · ":"")+(lobby.stored()?"本机已保存":"请下载保存");
    }catch(error){status=error.message}
    $("summary").textContent="越障 "+p.cleared+" 次 · 完美落地 "+p.perfect+" 次 · "+status;
    $("share").disabled=!saved;
    updatePhase("end");hud();scene.draw(state,performance.now());
  }
  function toggle(){
    state.visible=!state.visible;
    $("ghost-toggle").setAttribute("aria-pressed",String(state.visible));
    $("ghost-toggle").setAttribute("aria-label",state.visible?"隐藏对手":"显示对手");
    $("ghost-toggle").blur();
    $("splits").hidden=!state.visible;
  }
  function cheer(text,t){
    $("celebrate").textContent=text;$("celebrate").hidden=false;flashUntil=t+158;fx("record");
  }
  function step(){
    const s=state.session,p=s.player;
    s.step(mask());
    if(p.event!==lastEvent){
      lastEvent=p.event;
      if(lastEvent)fx(lastEvent.id);
    }
    const cm=E.distance(p);
    if(nextFlag<flags.length&&cm>flags[nextFlag].run.cm){
      const e=flags[nextFlag];
      while(nextFlag<flags.length&&cm>flags[nextFlag].run.cm)nextFlag++;
      if(p.t-lastPass>=140||nextFlag===flags.length){
        cheer(flags.length>3?"已超越 "+nextFlag+" / "+flags.length+" 人的纪录！":"超越 "+e.run.name+" 的纪录！",p.t);
        lastPass=p.t;
      }
    }
    if(nowBest && E.distance(p)>nowBest){
      nowBest=0;cheer("刷新个人最佳！",p.t);
    }
    if(p.t>=flashUntil)$("celebrate").hidden=true;
    if(p.reason)updatePhase("crash");
  }
  function set(id,value){
    const el=$(id);if(el.textContent!==value)el.textContent=value;
  }
  function hud(){
    const {player:p,ghosts}=state.session;
    const cm=E.distance(p);
    set("distance",(Math.floor(cm/10)/10).toFixed(1));set("speed",String(Math.round(p.v/E.V*3.6)));
    const seconds=p.t/E.HZ,centis=Math.floor(seconds*100);
    set("timer",Math.floor(centis/6000)+":"+String(Math.floor(centis/100)%60).padStart(2,"0")+"."+String(centis%100).padStart(2,"0"));
    if(ghosts.length>2){
      let rank=1;
      for(const g of ghosts)if(g.s.x>p.x)rank++;
      const parts=["上道 "+Math.ceil(ghosts.length/2)+" 人","下道 "+Math.floor(ghosts.length/2)+" 人","当前 "+rank+" / "+(ghosts.length+1)];
      parts.forEach((str,i)=>{const el=$("splits").children[i];if(el.textContent!==str)el.textContent=str});
    }else for(let i=0;i<ghosts.length;i++){
      const g=ghosts[i],d=(cm-E.distance(g.s))/100;
      const delta=(d>0?"+":"")+d.toFixed(1)+"m";
      const label=(i?"下 ":"上 ")+Array.from(g.record.name).slice(0,6).join("")+" "+(g.s.reason?R.metres(g.record.cm):delta);
      const span=$("splits").children[i];if(span.textContent!==label)span.textContent=label;
    }
    const o=p.obstacle,d=(o.x-p.x)/E.M,speed=p.v/E.V;
    let cue="",hot=false;
    if(state.phase==="count"){
      cue=(mask()&1)?"准备就绪":"按住 → 蹬车";
    }else if(state.phase==="race"){
      if(speed<.8&&!(p.input&1))cue="按住 → / D 蹬车";
      else if(p.z){
        if(p.flap&&p.glide<p.bike.hang)cue="兜风中";
        else if(Math.abs(p.pitch)>p.bike.tolerance)cue=p.pitch>0?"← 抬一点车头":"→ 压一点车头";
      }else if(state.guide && d>0 && d<Math.max(16,speed*1.58)){
        if(o.kind==="net")cue="渔网 · 保持贴地";
        else if(o.kind==="boost")cue="顺风带 · 贴地加速";
        else{
          const gap=o.kind==="gap";
          const release=(gap?3.35:4.55)+(p.bike.fault.has("hover")?speed*.14:0);
          if(d<=release){cue=p.charge?"松开起跳！":"快跳！";hot=true}
          else if(d<release+speed*.87+.5)cue=p.charge?E.names[o.kind]+" · 蓄力 "+Math.round(100*p.charge/p.bike.full)+"%":"按住空格蓄力";
          else cue=E.names[o.kind]+" · "+Math.ceil(d)+" m";
        }
      }else if(p.charge)cue="蓄力 "+Math.round(100*p.charge/p.bike.full)+"%";
      if(Math.floor(p.t/12)!==hudTick){
        hudTick=Math.floor(p.t/12);
        const lead=o.kind==="gap"?"起跳时机稍晚，带足速度。":o.kind==="net"?"车轮贴地，别跳进网里。":o.kind==="boost"?"骑过绿色箭头，抓住顺风。":"按住空格蓄力，进入绿色标线后松开。";
        set("race-tip","前方 "+Math.max(0,d).toFixed(1)+" 米 · "+E.names[o.kind]);
        set("race-detail",lead+"　已越障 "+p.cleared+" 次 · 平稳落地 "+p.perfect+" 次");
      }
    }
    set("cue",cue);$("cue").classList.toggle("hot",hot);
    if(state.phase==="end")$("cue").textContent="";
    setTouch(p);
  }
  function setTouch(p){
    const b=document.querySelector('[data-drive="4"]');
    const label=p.z?(p.used?"已兜风":"再按兜风"):p.charge?"松开起跳":"按住蓄力 · 松开跳";
    if(b.textContent!==label)b.textContent=label;
  }
  function frame(ts){
    const dt=Math.min(.16,Math.max(0,(ts-lastTime)*.001));
    lastTime=ts;
    let elapsed=dt;
    if(state.phase==="count"){
      remaining-=dt;
      const digit=Math.ceil(remaining/.75);
      if(digit!==beepTick && digit>0){beepTick=digit;fx("count");set("count",String(digit))}
      if(remaining<=0){
        elapsed=-remaining;updatePhase("race");fx("start");
      }
    }
    if(state.phase==="race"){
      accumulator+=elapsed*E.HZ;
      while(accumulator>=1 && state.phase==="race"){step();accumulator--}
      hud();
    }
    if(state.phase==="crash"){
      state.impact+=dt;
      if(state.impact>(reduce.matches?.04:.62))end();
    }
    const limited=state.phase==="ready"||state.phase==="pause"||state.phase==="end";
    if(!limited||!lastDraw||ts-lastDraw>(reduce.matches||state.phase!=="ready"?500:1000/30)){
      scene.draw(state,ts);lastDraw=ts;
    }
    requestAnimationFrame(frame);
  }
  function drive(key,code){
    if(state.phase==="ready" && code===1)start();
    if(state.phase==="count"||state.phase==="race")controls.set(key,code);
  }
  function keydown(event){
    if(lobby.open()||event.metaKey||event.altKey||event.ctrlKey||event.isComposing)return;
    const code=event.code;
    const buttonFocus=event.target.matches?.("a:focus-visible,button:focus-visible");
    if((code==="Space"||code==="Enter")&&buttonFocus&&state.phase!=="race")return;
    if(![...Object.keys(keymap),"KeyR","KeyG","KeyP","Escape","Enter"].includes(code))return;
    event.preventDefault();
    if(event.repeat)return;
    if(code==="KeyR"){start(true);return}
    if(code==="Enter"){
      if(state.phase==="ready"||state.phase==="end")start();
      else if(state.phase==="pause")resume();
      return;
    }
    if(code==="KeyG"){if(state.phase==="race"||state.phase==="count")toggle();return}
    if(code==="KeyP"||code==="Escape"){if(state.phase==="pause")resume();else pause();return}
    if(keymap[code])drive(code,keymap[code]);
  }
  $("start").onclick=()=>start();
  $("pause").onclick=pause;$("resume").onclick=resume;
  $("again").onclick=$("retry").onclick=()=>start(true);
  $("finish").onclick=$("stop").onclick=()=>{if(["race","pause"].includes(state.phase))end()};
  $("back-home").onclick=$("quit").onclick=()=>{reset();lobby.refresh()};
  $("share").onclick=()=>{if(saved)lobby.share(saved,state.entries)};
  $("ghost-toggle").onclick=toggle;
  for(const button of document.querySelectorAll("[data-drive]")){
    button.addEventListener("pointerdown",ev=>{
      if(ev.button!==0||lobby.open())return;
      ev.preventDefault();button.setPointerCapture(ev.pointerId);
      drive(ev.pointerId,Number(button.dataset.drive));button.classList.add("pressed");
    });
    for(const type of ["pointerup","pointercancel","lostpointercapture"])button.addEventListener(type,e=>{
      controls.delete(e.pointerId);button.classList.remove("pressed");
    });
    button.oncontextmenu=e=>e.preventDefault();
  }
  document.addEventListener("keydown",keydown);
  document.addEventListener("keyup",e=>controls.delete(e.code));
  window.addEventListener("blur",()=>{pause();releaseAll()});
  document.addEventListener("visibilitychange",()=>{if(document.hidden)pause();lastTime=performance.now()});
  window.addEventListener("resize",()=>lastDraw=0);
  window.addEventListener("pageshow",e=>{
    if(e.persisted&&state.phase==="ready"){state.car=B.load();reset();lobby.refresh()}
  });
  lobby=window.PelicanLobby.setup({state,reset,pause});
  audioButton();reset();lobby.loadHeat();requestAnimationFrame(frame);
})();
