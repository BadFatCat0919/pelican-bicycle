(() => {
  "use strict";
  const E=window.PelicanEngine, B=window.PelicanVehicles, R=window.PelicanRecords;
  const $=id=>document.getElementById(id), scene=window.PelicanScene.create($("scene"));
  const state={phase:"ready",visible:true,intro:0,holdIntro:false};
  let lobby,remaining=0,beforePause="",saved=null,accumulator=0,flashUntil=0,lastTime=0,lastDraw=0;
  let flags=[],nextFlag=0,lastPass=-150,beepTick=-1,lastEvent=null,nowBest=0;
  let introDuration=1.65,lightDuration=.77,practiceField=null;
  let spaceHeld=false,spacePressed=false;
  const reduce=matchMedia("(prefers-reduced-motion: reduce)");
  $("race-ui").style.setProperty("--bike-x",100*E.REAR/E.VIEW+"%");
  const gradeNames={excellent:"Excellent!",good:"Good!",high:"跳高了",far:"跳远了"};
  let shownGrade=null;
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
      land:[100,36,.1],hard:[128,31,.23],perfect:[430,980,.14],good:[560,1060,.13],excellent:[720,1780,.19],
      retry:[230,30,.2],out:[340,45,.44],glide:[710,320,.18],boost:[290,970,.25],record:[880,1650,.25]};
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
  function releaseAll(){spaceHeld=spacePressed=false}
  function updatePhase(phase){
    state.phase=phase;
    document.body.dataset.phase=phase;
    const home=phase==="ready", active=phase==="race"||phase==="count"||phase==="intro";
    $("lobby").hidden=$("paddock").hidden=!home;
    $("race-ui").hidden=home;
    $("closeup").hidden=phase!=="intro";
    $("live").hidden=phase!=="race";
    $("count").hidden=phase!=="count";$("paused").hidden=phase!=="pause";
    $("ended").hidden=phase!=="end";
    $("pause").disabled=!active;$("stop").disabled=phase!=="race";
    $("scene").setAttribute("aria-label",home?"南风栈桥，鹈鹕骑着自行车停在海边。":"南风栈桥，全员从 0 米出发的轨迹竞速。");
    if(!active)releaseAll();
    if(phase!=="race")$("celebrate").hidden=$("offscreen").hidden=true;
    lastDraw=0;
  }
  function reset(){
    state.session=E.race(state.car.bike,state.entries.map(e=>e.run));
    accumulator=0;remaining=0;beepTick=-1;state.intro=0;state.holdIntro=false;flashUntil=0;
    lastTime=performance.now();lastEvent=null;saved=null;nowBest=0;
    flags=state.entries.slice().sort((a,b)=>a.run.cm-b.run.cm);
    nextFlag=0;lastPass=-150;
    $("splits").replaceChildren();
    state.entries.slice(0,3).forEach((_,i)=>{
      const span=document.createElement("span");span.style.background=PelicanScene.palette[i];$("splits").append(span);
    });
    updatePhase("ready");
    scene.draw(state,lastTime);
  }
  function start(quick=false,practice=false){
    if(lobby.open()||state.loading)return;
    if(practice&&state.phase==="ready"){practiceField=state.entries;state.entries=[]}
    audioOn();
    reset();
    remaining=introDuration=quick?.68:1.65;
    lightDuration=quick?.36:.77;
    $("intro-name").textContent=state.car.label;
    $("intro-rider").textContent=state.name;
    $("count").dataset.signal="3";$("digit").textContent="3";
    updatePhase("intro");
    const top=lobby.best();nowBest=top?top.run.cm:0;
    if(document.activeElement instanceof HTMLElement)document.activeElement.blur();
    hud();lastTime=performance.now();scene.draw(state,lastTime);
  }
  function pause(){
    if(!["intro","count","race"].includes(state.phase))return;
    beforePause=state.phase;state.holdIntro=beforePause==="intro";updatePhase("pause");
  }
  function resume(){
    if(state.phase!=="pause")return;
    lastTime=performance.now();updatePhase(beforePause);$("resume").blur();
  }
  function end(){
    const p=state.session.player;
    if(!p.t){home();return}
    const run=E.finish(state.session,state.car.bike,state.name);
    run.uid=Array.from(crypto.getRandomValues(new Uint8Array(12)),b=>b.toString(16).padStart(2,"0")).join("");
    const results=state.entries.map((e,i)=>{
      const s=state.session.ghosts[i].s;
      return {run:s.reason==="out"?{...e.run,reason:"out",cm:E.distance(s),ticks:s.t}:e.run};
    });
    const rows=[{run,me:true},...results].sort((a,b)=>b.run.cm-a.run.cm||a.run.ticks-b.run.ticks);
    const order=rows.findIndex(e=>e.run.cm===run.cm&&e.run.ticks===run.ticks)+1;
    const tips={
      out:"连续 3 秒落后第一名超过 15 米。可以先到单人练习里试试贴边跳。",
      stop:!state.entries.length?"单人练习的轨迹也能拿去和朋友比赛。":"下次可以和这一局的自己同场竞速。"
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
      const name=document.createElement("span");name.textContent=r.position+"　"+r.run.name+(r.me?"（你）":"")+(r.run.reason==="out"?" · 淘汰":"");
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
    $("result-grades").hidden=!p.excellent&&!p.good;
    $("result-grades").textContent="Excellent × "+p.excellent+"　　Good × "+p.good;
    $("summary").textContent="越障 "+p.cleared+" 次 · 失误 "+p.misses+" 次 · "+status;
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
    // Preserve a tap shorter than a display frame. A press used to launch
    // a race never carries over from the starting lights into this stream.
    s.step(spaceHeld||spacePressed?E.JUMP:0);
    spacePressed=false;
    if(p.event!==lastEvent){
      lastEvent=p.event;
      const grade=p.grade?.t===p.t?p.grade.tier:null;
      if(lastEvent)fx((grade==="good"||grade==="excellent")&&!p.grade.hard?grade:lastEvent.id);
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
    if(p.reason)end();
  }
  function set(id,value){
    const el=$(id);if(el.textContent!==value)el.textContent=value;
  }
  function instruments(p){
    $("returning").hidden=!p.rewind;
    $("speed-line").hidden=!!p.rewind;
    set("charge-label",p.ignoreHold?"松开重蓄":"蓄力");
    set("speed",(Math.round(p.v*36/E.V)/10).toFixed(1));
    const charge=String(Math.round(p.charge*100/p.bike.full));
    if($("charge").getAttribute("aria-valuenow")!==charge){
      $("charge").setAttribute("aria-valuenow",charge);
      $("charge-fill").style.transform="scaleX("+p.charge/p.bike.full+")";
    }
    set("excellent",String(p.excellent));set("good",String(p.good));
    const grade=p.grade,el=$("grade");
    const age=grade?(p.t-grade.t)/E.HZ:Infinity;
    el.hidden=age>=1.08;
    if(el.hidden)return;
    if(grade!==shownGrade){
      shownGrade=grade;
      el.dataset.tier=grade.tier;
      set("grade-title",gradeNames[grade.tier]);
      const close=grade.tier==="excellent"||grade.tier==="good";
      const metric=grade.kind==="gap"?"落点 ":"擦边 ";
      const detail=close?metric+Math.round(grade.near/E.CM)+" cm":
        "损速 "+(grade.lost*3.6/E.V).toFixed(1)+" km/h";
      set("grade-detail",detail+(grade.hard?" · 重落地":""));
    }
    // Tie the effect to simulated time. A long pause won't consume it.
    const pop=reduce.matches?0:Math.sin(Math.min(age/.21,1)*Math.PI);
    el.style.transform="scale("+(1+.09*pop)+")";
    el.style.opacity=String(Math.min(1,(1.08-age)*4));
  }
  function hud(){
    const {player:p,ghosts}=state.session;
    const cm=E.location(p);
    set("distance",(Math.floor(cm/10)/10).toFixed(1));
    instruments(p);
    const seconds=p.t/E.HZ,centis=Math.floor(seconds*100);
    set("timer",Math.floor(centis/6000)+":"+String(Math.floor(centis/100)%60).padStart(2,"0")+"."+String(centis%100).padStart(2,"0"));
    let rank=1,top=0,bottom=0;
    for(const g of ghosts)if(!g.s.reason){
      if(g.s.x>p.x)rank++;
      if(g.lane<0)top++;else bottom++;
    }
    set("place",ghosts.length?rank+" / "+Math.max(1,state.session.active):"单人练习");
    if(ghosts.length>2){
      const parts=["上道 "+top+" 人","下道 "+bottom+" 人","发车 "+(ghosts.length+1)+" 人"];
      parts.forEach((str,i)=>{const el=$("splits").children[i];if(el.textContent!==str)el.textContent=str});
    }else for(let i=0;i<ghosts.length;i++){
      const g=ghosts[i],d=(cm-E.location(g.s))/100;
      const delta=(d>0?"+":"")+d.toFixed(1)+"m";
      const label=(i?"下 ":"上 ")+Array.from(g.record.name).slice(0,6).join("")+" "+(g.s.reason==="out"?"淘汰":g.s.reason?R.metres(g.record.cm):delta);
      const span=$("splits").children[i];if(span.textContent!==label)span.textContent=label;
    }
    const trailing=state.phase==="race"&&p.outTicks>0;
    $("offscreen").hidden=!trailing;
    if(trailing){
      set("behind",((state.session.front-p.x)/E.M).toFixed(1));
      set("grace",(Math.ceil((E.GRACE-p.outTicks)*10/E.HZ)/10).toFixed(1));
      $("offscreen").style.setProperty("--left",(100-100*p.outTicks/E.GRACE)+"%");
    }
    if(state.phase==="race"){
      $("count").hidden=p.t>=63;
      $("count").dataset.signal="go";
      set("digit","GO");
    }
  }
  function frame(ts){
    const dt=Math.min(.16,Math.max(0,(ts-lastTime)*.001));
    lastTime=ts;
    let elapsed=dt;
    if(state.phase==="intro"){
      remaining-=dt;
      state.intro=Math.min(1,1-remaining/introDuration);
      if(remaining<=0){
        elapsed=-remaining;remaining=lightDuration*3;
        updatePhase("count");
      }
    }
    if(state.phase==="count"){
      remaining-=elapsed;
      const digit=Math.ceil(remaining/lightDuration);
      if(digit!==beepTick&&digit>0){
        beepTick=digit;fx("count");set("digit",String(digit));
        $("count").dataset.signal=String(digit);
      }
      if(remaining<=0){
        elapsed=-remaining;updatePhase("race");fx("start");
      }
    }
    if(state.phase==="race"){
      accumulator+=elapsed*E.HZ;
      while(accumulator>=1 && state.phase==="race"){step();accumulator--}
      hud();
    }
    const limited=state.phase==="ready"||state.phase==="pause"||state.phase==="end";
    if(!limited||!lastDraw||ts-lastDraw>(reduce.matches||state.phase!=="ready"?500:1000/30)){
      scene.draw(state,ts);lastDraw=ts;
    }
    requestAnimationFrame(frame);
  }
  function keydown(event){
    if(event.defaultPrevented||lobby.open()||event.metaKey||event.altKey||event.ctrlKey||event.isComposing)return;
    const code=event.code;
    const buttonFocus=event.target.matches?.("a:focus-visible,button:focus-visible");
    if((code==="Space"||code==="Enter")&&buttonFocus&&state.phase!=="race")return;
    if(!["Space","KeyR","KeyG","KeyP","Escape","Enter"].includes(code))return;
    event.preventDefault();
    if(event.repeat)return;
    if(code==="KeyR"){start(true);return}
    if(code==="Enter"||code==="Space"){
      if(state.phase==="ready"||state.phase==="end")start();
      else if(state.phase==="pause")resume();
      else if(code==="Space"&&state.phase==="race")spaceHeld=spacePressed=true;
      return;
    }
    if(code==="KeyG"){if(state.phase==="race"||state.phase==="count")toggle();return}
    if(code==="KeyP"||code==="Escape"){if(state.phase==="pause")resume();else pause();return}
  }
  function home(){
    if(practiceField){state.entries=practiceField;practiceField=null}
    reset();lobby.refresh();
  }
  $("start").onclick=()=>start();
  $("practice").onclick=()=>start(false,true);
  $("pause").onclick=pause;$("resume").onclick=resume;
  $("again").onclick=$("retry").onclick=()=>start(true);
  $("finish").onclick=$("stop").onclick=()=>{if(["race","pause"].includes(state.phase))end()};
  $("back-home").onclick=$("quit").onclick=home;
  $("share").onclick=()=>{if(saved)lobby.share(saved,state.entries)};
  $("ghost-toggle").onclick=toggle;
  document.addEventListener("keydown",keydown);
  document.addEventListener("keyup",e=>{if(e.code==="Space")spaceHeld=false});
  window.addEventListener("blur",()=>{pause();releaseAll()});
  document.addEventListener("visibilitychange",()=>{if(document.hidden)pause();lastTime=performance.now()});
  window.addEventListener("resize",()=>lastDraw=0);
  window.addEventListener("pageshow",e=>{
    if(e.persisted&&state.phase==="ready"){state.car=B.load();reset();lobby.refresh()}
  });
  lobby=window.PelicanLobby.setup({state,reset,pause});
  audioButton();reset();lobby.loadHeat();requestAnimationFrame(frame);
})();
