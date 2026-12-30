(() => {
  "use strict";
  const kit=window.PelicanInspection, catalog=window.PelicanCatalog;
  const samples=[
    ["浪花号","红围巾公路车",0],
    ["青柠邮差","小轮货车",1],
    ["飞鱼队长","大轮竞赛车",2],
    ["嘴先到站","座垫在车把上",0,{saddle:"1 0 0 1 174 -27"},"#e67723"],
    ["隔空蹬车","脚蹼离开踏板",0,{feet:"1 0 0 .53 20 76"},"#019993"],
    ["两枚煎蛋","轮胎不圆",0,{"rear-wheel":"1 0 0 .64 0 124","front-wheel":"1 0 0 .64 0 124",frame:"1 0 0 1.2 0 -29"},"#7774ce"],
    ["撒把高手","翅膀碰不到车把",0,{wing:"-.65 0 0 1 322 -16"},"#1290b6"],
    ["回头看谁","鸟头方向相反",0,{beak:"-1 0 0 1 530 -5",eye:"1 0 0 1 -8 0"},"#d8416f"]
  ];
  function source(i) {
    if (!Number.isInteger(i)||!samples[i]) throw Error("找不到这辆样车。");
    const [,,base,mods,color]=samples[i];
    let raw=catalog.bikes[base];
    if (!mods) return raw;
    for(const [id,m] of Object.entries(mods))raw=raw.replace('id="'+id+'"','id="'+id+'" transform="matrix('+m+')"');
    raw=raw.replace(/#fa553a|#ef513c|#f34c34|#ff5b39/gi,color);
    if(mods.saddle)raw=raw.replace(/(<g id="saddle"[^>]*><path[^>]+)fill="#17324a"/,'$1fill="#ffb739"');
    return raw;
  }
  const cache=new Map();
  function build(art) {
    if(cache.has(art))return cache.get(art);
    const builtin=typeof art!=="string";
    const ops=kit.parse(builtin?source(art):art);
    const result=kit.inspect(ops), sheet=kit.draw(result,1);
    // Once inspected, the rig only needs bounding boxes. Avoid retaining pixel
    // masks for every rider in a large public heat.
    for(const box of [result.all,...Object.values(result.layers)]){
      if(box){delete box.points;delete box.mask}
    }
    const value={result,sheet,label:builtin?samples[art][0]:"我的鹈鹕",
      bike:{art:builtin?art:ops.clean,scores:sheet.scores,faults:result.faults}};
    if(cache.size>=8)cache.delete(cache.keys().next().value);
    cache.set(art,value);
    return value;
  }
  function verify(bike) {
    const car=build(bike.art);
    // Canvas subpixel antialiasing can change a rounded score by one between engines.
    if(!car.sheet.scores.every((v,i)=>Math.abs(v-bike.scores[i])<=1) ||
        car.bike.faults.join(",")!==bike.faults.join(","))throw Error("车辆数据与车检不符，请检查作品和版本。");
    return {art:car.bike.art,scores:bike.scores.slice(),faults:car.bike.faults.slice()};
  }
  const store={
    get(key,fallback=null) {
      try { return JSON.parse(localStorage.getItem("pelican/1/"+key))??fallback; }
      catch { return fallback; }
    },
    set(key,value) {
      try { localStorage.setItem("pelican/1/"+key,JSON.stringify(value));return true; }
      catch { return false; }
    },
    clear(key) { try { localStorage.removeItem("pelican/1/"+key); } catch {} }
  };
  function load() {
    try {
      if(location.hash.startsWith("#bike=")){
        const art=JSON.parse(decodeURIComponent(location.hash.slice(6)));
        const car=build(art);
        store.set("art",car.bike.art);
        try { history.replaceState(null,"",location.href.split("#")[0]); } catch {}
        return car;
      }
      return build(store.get("art",0));
    }catch{return build(0)}
  }
  function go(page,art) {
    const saved=store.set("art",art);
    const fragment=(!saved||location.protocol==="file:")?"#bike="+encodeURIComponent(JSON.stringify(art)):"";
    location.href=page+fragment;
  }
  // Cache independently moving parts on tight transparent bitmaps.
  function layers(car,resolution=1) {
    const groups=[];
    for(const op of car.result.ops){
      let prev=groups.at(-1);
      if(!prev||prev.id!==op.layer){
        const box=car.result.layers[op.layer];
        const x=box?Math.max(0,box.l*2-4):0, y=box?Math.max(0,box.t*2-4):0;
        const w=box?box.w*2+10:480, h=box?box.h*2+10:360;
        const cv=document.createElement("canvas");cv.width=Math.ceil(w*resolution);cv.height=Math.ceil(h*resolution);
        const cx=cv.getContext("2d");cx.scale(resolution,resolution);cx.translate(-x,-y);
        prev={id:op.layer,cv,cx,x,y,w,h,box};groups.push(prev);
      }
      kit.paint(prev.cx,[op]);
    }
    return groups;
  }
  function thumbnail(car,size=80) {
    const c=document.createElement("canvas");
    c.width=size*2;c.height=Math.round(size*1.5);
    const ctx=c.getContext("2d");ctx.scale(c.width/480,c.height/360);
    kit.paint(ctx,car.result.ops);
    c.setAttribute("aria-hidden","true");return c;
  }
  window.PelicanVehicles=Object.freeze({samples,source,store,load,go,build,verify,layers,thumbnail});
})();
