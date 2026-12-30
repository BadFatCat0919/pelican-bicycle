(() => {
  "use strict";
  const E=window.PelicanEngine, B=window.PelicanVehicles, R=window.PelicanRecords;
  const $=id=>document.getElementById(id);
  const Heat=window.PelicanHeat;
  const axes=["起步","极速","弹跳","滞空","稳定"];
  const names={demo:"内置轨迹",public:"公开轨迹",local:"本机轨迹",file:"导入轨迹",cached:"已保存"};
  const time=t=>(t/E.HZ).toFixed(2)+" 秒";
  function node(parent,tag,css="",value){
    const el=document.createElement(tag);el.className=css;
    if(value!==undefined)el.textContent=value;
    parent.append(el);return el;
  }
  const block=(el,css)=>node(el,"div",css);
  const note=(el,text,css)=>node(el,"p",css,text);
  function button(el,label,fn,css=""){
    const b=node(el,"button",css,label);b.type="button";b.onclick=fn;return b;
  }
  function link(el,label,href){
    const a=node(el,"a","",label);a.href=href;a.target="_blank";a.rel="noopener noreferrer";return a;
  }
  async function copy(text,field){
    if(field){field.focus();field.select()}
    try{await navigator.clipboard.writeText(text);return true}
    catch{if(field)try{return document.execCommand("copy")}catch{}return false}
  }
  function saveFile(runs,participants=[]){
    const a=document.createElement("a");
    a.href=URL.createObjectURL(new Blob([R.file(runs,participants)],{type:"application/json"}));
    a.download="southwind-"+(runs[0].cm/100).toFixed(2)+"m-"+runs.length+".pelican";
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2500);
  }
  function miniRadar(car){
    const el=$("mini-radar");el.replaceChildren();
    const svg=(parent,tag,attrs={})=>{
      const n=document.createElementNS("http://www.w3.org/2000/svg",tag);
      for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);
      parent.append(n);return n;
    };
    const graph=svg(el,"svg",{viewBox:"0 0 88 82","aria-hidden":true});
    const at=(k,r)=>[44+r*Math.sin(k*Math.PI*.4),43-r*Math.cos(k*Math.PI*.4)];
    const pts=values=>values.map((v,k)=>at(k,v*.39).join(",")).join(" ");
    for(const v of [100,65,32])svg(graph,"polygon",{points:pts(Array(5).fill(v)),fill:"none",stroke:"#6c8189","stroke-width":1.3});
    for(let i=0;i<5;i++){
      const [x,y]=at(i,39);svg(graph,"line",{x1:44,y1:43,x2:x,y2:y,stroke:"#6c8189","stroke-width":1});
    }
    svg(graph,"polygon",{points:pts(car.sheet.scores),fill:"#ffdc4845",stroke:"#ffdf44","stroke-width":2.2});
    car.sheet.scores.forEach((v,k)=>{const [x,y]=at(k,.39*v);svg(graph,"circle",{cx:x,cy:y,r:2.7,fill:"#ffdf44",stroke:"#fffef7","stroke-width":1})});
    el.title=axes.map((a,i)=>a+" "+car.sheet.scores[i]).join("  ·  ");
  }
  const compare=(a,b)=>b.run.cm-a.run.cm || a.run.ticks-b.run.ticks;
  function entry(run,source,extra={}){
    const key=run.uid||R.id(run);
    let vehicle;
    return {run,source,get car(){return vehicle??=B.build(run.bike.art)},display:run.name,key,...extra};
  }
  function setup({state,reset,pause}){
    const modal=$("modal"),panel=$("panel");
    let noticeTimer,renderId=0,locallyStored=true;
    const demos=window.PelicanDemos.map(r=>entry(R.validate(r,B.verify),"demo"));
    const history=[], imported=[],publicList=[];
    const publicCache={page:0,more:true,skipped:0};
    const byKey=(list,key)=>list.find(e=>e.key===key);
    function distinct(entries){
      // Merging the official public field with its offline copy must not
      // double the racers or replace known public links with private data.
      const map=new Map();
      for(const e of entries){
        const prior=map.get(e.key);
        if(!prior||(!prior.cid&&e.cid))map.set(e.key,e);
      }
      return [...map.values()];
    }
    const materialize=e=>entry(e.run,"public",{cid:e.cid,author:e.author,refs:e.refs,offline:e.offline});
    const nickname=()=>R.safeName(B.store.get("name","路过的鹈鹕"));
    state.name=nickname();
    state.car=B.load();
    state.entries=demos.slice();
    const current=()=>state.phase==="ready";
    function toast(str) {
      clearTimeout(noticeTimer);
      $("toast").textContent=str;$("toast").hidden=false;
      noticeTimer=setTimeout(()=>$("toast").hidden=true,3450);
    }
    function open(title) {
      if(!current())pause();
      renderId++;panel.replaceChildren();
      $("modal-title").textContent=title;
      if(!modal.open)modal.showModal();
      modal.scrollTop=0;
      return renderId;
    }
    function validView(id){return id===renderId && modal.open}
    function close(){
      renderId++;modal.close();
      // Restore focus synchronously. A Space press can start before a
      // queued dialog close event and end on a different button.
      if(current())$("start").focus({preventScroll:true});
      else if(state.phase==="end")$("again").focus({preventScroll:true});
    }
    modal.addEventListener("cancel",e=>{e.preventDefault();close()});
    $("close").onclick=close;
    modal.addEventListener("click",e=>{
      if(e.target!==modal)return;
      const r=modal.getBoundingClientRect();
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();
    });
    function restore(e){
      const r=e.run;
      if(Number.isSafeInteger(e.cid)&&e.cid>0)return entry(r,"cached",{cid:e.cid,
        author:typeof e.author==="string"?e.author:"",refs:Array.isArray(e.refs)?e.refs:[]});
      return byKey(demos,R.id(r))||entry(r,"cached");
    }
    async function loadHeat(){
      state.loading=true;
      const controls=[...document.querySelectorAll("#paddock button,#start,#practice,.bar button")];
      controls.forEach(b=>b.disabled=true);
      try{
        const saved=await Heat.load((i,n)=>toast("核对上次阵容 "+i+" / "+n));
        if(saved)state.entries=saved.map(restore);
        if($("toast").textContent.startsWith("核对上次阵容"))$("toast").hidden=true;
      }catch{toast("未能恢复上次阵容，请重新载入比赛包。")}
      finally{controls.forEach(b=>b.disabled=false);state.loading=false}
      reset();refresh();hash();
    }
    const old=B.store.get("history",[]);
    if(Array.isArray(old))for(const e of old.slice(0,7)){
      try{history.push(entry(R.validate(e.run,B.verify),"local",{refs:e.refs||[]}))}catch{}
    }
    const best=()=>history.slice().sort(compare)[0];
    function commitLineup(list){
      state.entries=distinct(list);
      state.saving=Heat.save(state.entries).then(ok=>{
        if(!ok)toast("浏览器空间不足，请下载比赛包保留阵容。");
      });
      reset();refresh();
    }
    function refresh(){
      const {car}=state;
      $("bike-name").textContent=car.label;
      const warning=car.bike.faults[0];
      $("bike-info").classList.toggle("warn",!!warning);
      const scores=car.sheet.scores;
      $("bike-info").textContent=warning?PelicanInspection.faultBook[warning][0]:car.sheet.perfect?"★ 五边形战士":
        car.result.absent.length?"试算":axes[scores.indexOf(Math.max(...scores))]+"见长";
      $("rider-name").textContent=state.name;
      const n=state.entries.length;
      $("total").textContent=n+" 名";
      const list=$("rivals");list.replaceChildren();
      list.classList.toggle("three",n>=3);
      state.entries.slice(0,2).forEach((e,i)=>{
        const item=button(list,"",()=>showDetails(e));
        item.title="查看 "+e.display+" 的轨迹";
        const portrait=block(item,"portrait");portrait.append(B.thumbnail(e.car));
        portrait.dataset.lane=String(i);
        const a=block(item,"flex");
        node(a,"span","name",e.display);
        node(a,"strong","",R.metres(e.run.cm));
        node(a,"small","",(i?"下道":"上道")+" · "+names[e.source]);
      });
      if(n>2)button(list,"+"+(n-2)+" 名",()=>listPanel("demo"),"others");
      if(!state.entries.length)button(list,"独自骑行 · 添加同场对手",()=>listPanel("demo"),"no-ghost");
      const top=best();
      $("best").textContent=top?"最佳 "+R.metres(top.run.cm):"我的成绩";
      miniRadar(state.car);
    }
    function save(run){
      const row=entry(R.validate(run,B.verify),"local",{refs:R.roots(state.entries)});
      const previous=best();
      const improved=!previous||compare(row,previous)<0;
      const all=distinct([row,...history]);
      history.splice(0,history.length,...all.slice(0,6));
      if(previous&&!improved&&!byKey(history,previous.key))history.push(previous);
      locallyStored=B.store.set("history",history.map(e=>({run:e.run,refs:e.refs})));
      if(!locallyStored)toast("本机未能保存记录，请下载比赛包。");
      refresh();
      return {row,improved};
    }
    function ranking(rows,page=0){
      open("完整排名 · "+rows.length+" 名骑手");
      const player=rows.find(r=>r.me);
      note(panel,"你的名次　"+player.position+" / "+rows.length+"　·　"+R.metres(player.run.cm),"ok");
      const pages=Math.ceil(rows.length/20);
      const options=block(panel,"row");
      button(options,"上一页",()=>ranking(rows,page-1)).disabled=page===0;
      node(options,"small","",(page+1)+" / "+pages);
      button(options,"下一页",()=>ranking(rows,page+1)).disabled=page+1>=pages;
      const mine=Math.floor(rows.indexOf(player)/20);
      if(mine!==page)button(panel,"跳到我的位置",()=>ranking(rows,mine),"link aqua");
      for(const r of rows.slice(page*20,page*20+20)){
        const line=block(panel,"row rank-line"+(r.me?" ok":""));
        node(line,"strong","",r.position+"　"+r.run.name+(r.me?"（你）":"")+(r.run.reason==="out"?" · 淘汰":""));
        node(line,"small","",R.metres(r.run.cm)+" · "+time(r.run.ticks));
      }
    }
    function rules(){
      open("怎么骑");
      const sections=[
        ["只用空格","按一下空格发车。绿灯亮起，所有车从 0 米一起自动出发。你独占中道，历史对手骑在上下两道。"],
        ["按住蓄力，松开起跳","矮箱蓄到近半，浮标再多一点，双层货箱接近蓄满。断桥看宽度，晾渔网直接从下面穿过。车尾旁显示车速和蓄力。空中会自动调整车头，下降时喉囊自动兜风。"],
        ["没跳过就再来","撞到障碍或落水会自动退回，再向同一处助跑。退回时就能按住空格，等往前骑时再松手起跳。撞前一直按着的话，先松开再蓄力。单人练习可以反复试。"],
        ["贴边跳更快","跳得越高，水平速度损失越大。让两轮刚好越过箱顶或浮标，落地时可拿到 Good 或 Excellent。断桥看落点离对岸边缘有多近。平稳落地能追回一部分速度。"],
        ["别掉队","镜头始终跟着你的车。落后第一名超过 15 米并持续 3 秒就会淘汰。追到 15 米内，倒计时清零。历史骑手也一样，超过对手的纪录后仍能继续骑。"],
        ["快捷键","R 重新发车，P 或 Esc 暂停，G 隐藏对手。点「收车结算」保存这局。"]
      ];
      for(const [h,p] of sections){node(panel,"h3","",h);note(panel,p)}
      const actions=block(panel,"actions");
      button(actions,"知道了",close,"primary");
      button(actions,"规则与数据",policy);
    }
    function policy(){
      open("规则与数据");
      node(panel,"h3","","南风栈桥 · 第 01 期");
      note(panel,"所有人共用同一张无限地图、同一个起点。你独占中道，上下两道可容纳多位历史对手。人多时画面合并密集的名字，完整排名保留每位骑手。镜头跟着你，前方 20 米，身后 10 米。落后领骑者超过 15 米且持续 3 秒即淘汰。实时距离按车轴中点计算，最终比较最远距离，再比用时。离开窗口会暂停所有车辆。");
      node(panel,"h3","","自动助跑");
      note(panel,"绿灯后自动骑行，只用空格蓄力跳跃。撞上障碍或掉进海里会自动退回安全处，再向前助跑。对手和计时照常继续，最远成绩保留。新轨迹只记录空格的按下和松开。");
      node(panel,"h3","","贴边跳");
      note(panel,"越过箱子和浮标时，车轮越贴近障碍、整次跳跃越低，评价越好。断桥看落点。首次正向越过才评，Good 和 Excellent 可分别追回这次腾空损速的四分之一和一半，重落地除外。评价不会直接加里程。旧回放保留录制时的跳跃规则。");
      node(panel,"h3","","我的车和成绩存在哪里");
      note(panel,"车、昵称、发车阵容、最佳成绩和最近 6 局保存在当前浏览器。清除站点数据会清空这些内容。单局超过 30 分钟或 3 万次操作变化仍能继续骑，但无法保存和导出，请提前收车。");
      node(panel,"h3","","主动分享才会公开");
      note(panel,"比赛包可包含多辆车的图形、昵称、按键、赛道和成绩。公开参赛需要你在 GitHub 赛帖粘贴并发送评论。游戏只在打开公开赛场或读取指定评论时向 GitHub 请求公开数据，不需要令牌。");
      node(panel,"h3","","回放一致是什么意思");
      note(panel,"导入会检查车辆、重演按键并核对障碍、距离和结束原因。它无法证明是人手操作，也不鉴定作者身份。玩家作品的权利由原作者保留。");
      const bar=block(panel,"actions");
      button(bar,"玩法",rules);link(bar,"查看开源项目",R.web);link(bar,"查看本期赛帖",R.post);
    }
    function rename(){
      open("骑手昵称");
      note(panel,"昵称会写入此后录制的轨迹。建议使用不含个人信息的名字。");
      const input=node(panel,"input");input.value=state.name;input.maxLength=24;input.setAttribute("aria-label","昵称，最多 12 个字");
      const submit=()=>{state.name=R.safeName(input.value);B.store.set("name",state.name);refresh();close()};
      button(panel,"保存昵称",submit,"primary");
      input.onkeydown=e=>{if(e.key==="Enter"&&!e.isComposing){e.preventDefault();submit()}};
      input.select();
    }
    function paint(){
      open("让模型画一辆鹈鹕自行车");
      note(panel,"复制这段提示词发给你的模型。可以先加一行创意，比如「住在灯塔里的深海邮差，骑一辆折叠车」。拿到完整 SVG 后，去试车棚导入、车检、揭晓本期手感。");
      const field=node(panel,"textarea");field.readOnly=true;field.value=PelicanCatalog.prompt;field.rows=10;field.setAttribute("aria-label","绘图提示词");
      const bar=block(panel,"actions");
      const b=button(bar,"复制提示词",async()=>{b.textContent=await copy(field.value,field)?"已复制":"已选中，请手动复制"},"primary");
      button(bar,"导入我的整车",()=>{location.href="garage.html#import"});
      link(bar,"原始样车","examples/tide.svg");
    }
    function showDetails(e) {
      open(e.display+" · "+R.metres(e.run.cm));
      const info=block(panel,"rider-line");info.append(B.thumbnail(e.car,78));
      const data=block(info,"flex");
      node(data,"h3","",e.car.label+(e.author?" · @"+e.author:""));
      node(data,"small","",names[e.source]+" · "+time(e.run.ticks)+" · "+E.fail[e.run.reason]+" · "+(e.run.version===E.RULES?"本版规则":"旧规则 "+e.run.version));
      note(panel,axes.map((a,i)=>a+" "+e.run.bike.scores[i]).join("　"));
      for(const f of e.run.bike.faults)note(panel,window.PelicanInspection.faultBook[f].slice(0,2).join(" · "),"warn");
      note(panel,"回放一致 · 从 0 米发车，与你同时计时。借骑会采用对手的整车图案和本期手感。","ok");
      const bar=block(panel,"actions");
      button(bar,"借骑这辆车",()=>{
        state.car=e.car;B.store.set("art",e.run.bike.art);reset();refresh();close();toast("已换车，下一局从 0 米发车。")
      },"primary");
      button(bar,"下载轨迹",()=>saveFile([e.run],[e]));
      button(bar,"移出阵容",()=>{commitLineup(state.entries.filter(item=>item.key!==e.key));close()});
    }
    function share(player,roster=[]){
      const version=open("分享这次骑行");
      const r=player.run;
      note(panel,r.name+" · "+R.metres(r.cm)+" · "+time(r.ticks)+" · "+E.fail[r.reason],"ok");
      node(panel,"h3","","下载到本地");
      note(panel,"把 .pelican 文件拖到游戏首页，朋友就能和里面的车从 0 米同时出发。比赛包会包含同场骑手的图案与记录，请先确认他们允许转发。");
      const tools=block(panel,"actions");
      button(tools,"仅下载我的轨迹",()=>saveFile([r]));
      const group=R.unique([r,...roster.map(e=>e.run)]);
      if(group.length>1)button(tools,"下载 "+group.length+" 人比赛包",()=>{try{saveFile(group,roster)}catch(e){note(panel,e.message,"warn")}},"primary");
      node(panel,"h3","","在 GitHub 公开参赛");
      const refs=player.refs||R.roots(roster);
      note(panel,"只发布你这一次的昵称、整车图案、按键、赛道与成绩。"+
        (refs.length?"同时附上 "+refs.length+" 条公开比赛引用，之后的骑手可载入整场历史阵容。":"不会附带其他人的私下记录。")+
        " 第一步生成赛帖内容，第二步在本期赛帖粘贴并发表评论。");
      const label=node(panel,"label"),check=node(label,"input");check.type="checkbox";
      node(label,"span","","我有权分享这辆车，同意在本游戏、回放及比赛包中展示和转发我的图案与记录。");
      const publish=button(panel,"生成并复制赛帖内容",async()=>{
        if(!check.checked)return;
        publish.disabled=true;check.disabled=true;
        try{
          const md=await R.markdown(r,refs);
          if(!validView(version))return;
          const field=node(panel,"textarea");field.value=md;field.readOnly=true;field.rows=4;field.setAttribute("aria-label","赛帖内容");
          const done=note(panel,"","ok");
          const act=block(panel,"actions");
          async function again(){
            done.textContent=await copy(md,field)?"已复制。打开赛帖，粘贴到评论框并发送即可。":"内容已选中。请手动复制后粘贴到本期赛帖。";
          }
          link(act,"打开第 01 期赛帖 ↗",R.post);
          button(act,"再复制一次",again);
          publish.hidden=true;await again();act.scrollIntoView({block:"nearest"});
        }catch(err){note(panel,err.message,"warn")}
      },"accent");
      publish.disabled=true;check.onchange=()=>publish.disabled=!check.checked;
      note(panel,"游戏不会代发评论。公开后，任何人都能保存和转发记录。","footnote");
    }
    async function loadPublic(stateId,progress,firstPage=false){
      progress.textContent="正在读取公开评论并逐条重演…";progress.className="ok";
      try{
        const page=firstPage?1:publicCache.page+1;
        const result=await R.board(page,B.verify);
        if(!validView(stateId))return;
        if(firstPage){publicList.length=0;publicCache.skipped=0}
        publicCache.warning=result.warning;publicCache.page=page;publicCache.more=result.more;publicCache.skipped+=result.skipped;
        for(const item of result.entries)if(!publicList.some(e=>e.cid===item.cid))publicList.push(materialize(item));
        listPanel("public");
      }catch(error){if(validView(stateId)){progress.className="warn";progress.textContent=error.message}}
    }
    async function selectPublic(item,stateId,msg,download=false,merge=false){
      msg.className="ok";msg.textContent="正在核对公开对手…";
      try{
        const {entries,skipped}=await R.lineup(item,B.verify,{
          progress:n=>msg.textContent="已核对 "+n+" 名车手，继续读取同场历史…",
          cancelled:()=>!validView(stateId)
        });
        if(!validView(stateId))return;
        const list=entries.map(materialize);
        if(download){saveFile(list.map(e=>e.run),list);msg.textContent="已下载 "+list.length+" 条轨迹。";return}
        commitLineup(merge?[...list,...state.entries]:list);close();
        toast((entries.some(e=>e.offline)?"使用内置演示。":"")+"已选择 "+state.entries.length+" 名对手，点击开始竞速。"+(skipped?"已跳过变更或失效的对手。":""));
      }catch(error){if(validView(stateId)){msg.className="warn";msg.textContent=error.message}}
    }
    async function importText(str,stateId,msg){
      if(!validView(stateId))return;
      msg.className="ok";msg.textContent="正在重演轨迹…";
      try{
        const raw=str.trim(),id=R.fromURL(raw);
        if(id){
          const item=await R.lookup(id,B.verify);
          if(!validView(stateId))return;
          if(!publicList.some(e=>e.cid===item.cid))publicList.push(materialize(item));
          await selectPublic(item,stateId,msg);return
        }
        const records=raw.startsWith("{")?await R.parsePack(raw,B.verify,(i,n)=>msg.textContent="核对回放 "+i+" / "+n):[{run:(await R.decode(raw,B.verify)).run}];
        if(!validView(stateId))return;
        const entries=records.map(({run,cid,refs})=>entry(run,"file",cid?{cid,refs}:{}));
        const merged=distinct([...entries,...imported]);
        imported.splice(0,imported.length);
        for(const e of merged)imported.push(e);
        commitLineup(entries);close();
        toast("已验算 "+entries.length+" 条轨迹，全员从 0 米出发。");
      }catch(error){if(validView(stateId)){msg.className="warn";msg.textContent=error.message}}
    }
    async function readFile(file,stateId,msg){
      if(!file)return;
      if(file.size>R.maxBytes){msg.className="warn";msg.textContent="比赛包超过 64 MiB。";return}
      try{await importText(await file.text(),stateId,msg)}
      catch{msg.className="warn";msg.textContent="读取失败，请重新选择文件。"}
    }
    function listPanel(view,initial=null,page=0){
      const viewId=open("选择同场轨迹");
      const tabs=block(panel,"tabs");
      for(const [tab,caption] of [["demo","发车阵容"],["local","我的成绩"],["public","GitHub"],["file","导入"]]){
        const tb=button(tabs,caption,()=>listPanel(tab),tab===view?"selected":"");
        tb.setAttribute("aria-pressed",String(tab===view));
      }
      const msg=note(panel,"","notice");
      let items;
      if(view==="demo"){
        note(panel,"你独占中道。其余骑手自动排入上下两道，同道可重叠。大家从 0 米同时发车，障碍完全一致。");
        items=distinct([...state.entries,...demos]);
      }else if(view==="public"){
        note(panel,"按距离列出已读取、通过本机重演的公开评论。「整组参赛」载入作者和历次同场选手。「并入」还会保留当前阵容。","hint");
        const bar=block(panel,"actions");
        button(bar,"刷新",()=>loadPublic(viewId,msg,true));
        if(publicCache.more&&publicCache.page)button(bar,"读取下一页",()=>loadPublic(viewId,msg));
        link(bar,"本期赛帖 ↗",R.post);
        if(publicCache.warning)note(panel,publicCache.warning+" 目前显示随游戏附带的两条官方演示。","warn");
        else node(panel,"p","hint",publicCache.page?"已读 "+publicCache.page+" 页 · "+publicList.length+" 条轨迹"+(publicCache.skipped?" · 跳过 "+publicCache.skipped+" 条无效记录":""):"");
        items=publicList.slice().sort(compare);
        if(!publicCache.page&&!initial)loadPublic(viewId,msg,true);
        else if(!items.length&&!initial)note(panel,"目前还没有读到有效的公开记录。跑一局，点「分享成绩」就能参赛。","ok");
      }else if(view==="file"){
        note(panel,"拖入 .pelican 比赛包，或粘贴同场竞速链接、赛帖评论链接，就能载入整组对手。回放码只载入本人。导入后可以逐一增减对手。");
        const field=node(panel,"textarea");field.rows=3;field.maxLength=70000;
        field.placeholder="同场竞速链接、GitHub 评论链接或 PB1.…";field.setAttribute("aria-label","竞速链接、评论链接或回放码");
        const actions=block(panel,"actions");
        button(actions,"选择比赛包",()=>{$("race-file").value="";$("race-file").click()},"primary");
        $("race-file").onchange=event=>{
          const file=event.target.files[0];event.target.value="";
          readFile(file,viewId,msg);
        };
        button(actions,"载入粘贴内容",()=>importText(field.value,viewId,msg));
        if(initial instanceof File)readFile(initial,viewId,msg);
        if(imported.length)node(panel,"h3","","本次打开的比赛包");
        items=imported;
      }else{
        items=history;
        note(panel,items.length?"本机保留最近 6 局和个人最佳。选中以前的自己，就能和自己的轨迹同场比赛。":"你还没有记录。跑完第一局，或在比赛中点「收车结算」。","hint");
      }
      if(typeof initial==="string")importText(initial,viewId,msg);
      const activeSet=new Map(state.entries.map((e,i)=>[e.key,i]));
      const pageSize=16,totalPages=Math.max(1,Math.ceil(items.length/pageSize));
      page=Math.min(totalPages-1,Math.max(0,page));
      if(totalPages>1){
        const turn=block(panel,"row");
        button(turn,"上一页",()=>listPanel(view,null,page-1)).disabled=page===0;
        node(turn,"small","",(page+1)+" / "+totalPages+" · 共 "+items.length+" 条");
        button(turn,"下一页",()=>listPanel(view,null,page+1)).disabled=page+1===totalPages;
      }
      for(const e of items.slice(page*pageSize,(page+1)*pageSize)){
        const row=block(panel,"choose-row");
        row.append(B.thumbnail(e.car,72));
        const main=block(row,"flex");
        node(main,"strong","",e.display+" · "+R.metres(e.run.cm));
        node(main,"small","",(e.author?"@"+e.author:names[e.source])+" · "+time(e.run.ticks)+" · "+E.fail[e.run.reason]);
        const actions=block(row,"actions");
        const active=activeSet.has(e.key)&&(e.source!=="public"||state.entries[activeSet.get(e.key)].cid===e.cid);
        const toggle=button(actions,active?"✓ "+(activeSet.get(e.key)%2?"下道":"上道"):e.source==="public"?"并入":"选中",()=>{
          if(!active&&e.source==="public"){selectPublic(e,viewId,msg,false,true);return}
          commitLineup(active?state.entries.filter(a=>a.key!==e.key):[...state.entries,e]);
          const y=modal.scrollTop;listPanel(view,null,page);modal.scrollTop=y;
        },active?"active":"");
        toggle.setAttribute("aria-pressed",String(!!active));
        if(e.source==="public"){
          button(actions,"整组参赛",()=>selectPublic(e,viewId,msg),"primary");
          button(actions,"下载",()=>selectPublic(e,viewId,msg,true));
          button(actions,"复制链接",async()=>{
            const url=R.site+"#race="+e.cid;
            msg.className="ok";msg.textContent=await copy(url)?"已复制同场竞速链接。":url;modal.scrollTop=0;
          });
        }else if(e.source==="local"){
          button(actions,"分享",()=>share(e));
        }else button(actions,"下载",()=>saveFile([e.run],[e]));
      }
      const end=block(panel,"bar-end");
      button(end,"清空阵容",()=>{commitLineup([]);listPanel(view)},"link");
      if(view==="demo")button(end,"恢复内置对手",()=>{commitLineup(demos);listPanel(view)});
      button(end,"完成 · "+state.entries.length+" 名对手",close,"primary");
    }
    $("help").onclick=rules;$("rules").onclick=policy;
    $("rename").onclick=rename;
    $("garage").onclick=$("mini-radar").onclick=async()=>{await state.saving;B.go("garage.html",state.car.bike.art)};
    $("paint").onclick=paint;
    $("choose").onclick=()=>listPanel("demo");
    $("board").onclick=()=>listPanel("public");
    $("history").onclick=()=>listPanel("local");
    $("import").onclick=()=>listPanel("file");
    document.addEventListener("dragover",e=>{
      if(!e.dataTransfer.types.includes("Files"))return;
      e.preventDefault();if(current())document.body.classList.add("drag");
    });
    document.addEventListener("dragleave",()=>document.body.classList.remove("drag"));
    document.addEventListener("drop",e=>{
      const file=e.dataTransfer.files[0];if(!file)return;
      e.preventDefault();document.body.classList.remove("drag");
      if(current())listPanel("file",file);
      else toast("请先回到起点，再导入同场轨迹。");
    });
    function hash(){
      if(!current())return;
      const s=location.hash;
      if(s==="#board")listPanel("public");
      else if(/^#race=\d+$/.test(s))listPanel("public",R.site+s);
      else return;
      try{window.history.replaceState(null,"",location.href.split("#")[0])}catch{}
    }
    window.addEventListener("hashchange",hash);
    refresh();
    return {save,refresh,share,toast,best,hash,loadHeat,ranking,open:()=>modal.open,stored:()=>locallyStored};
  }
  window.PelicanLobby={setup};
})();
