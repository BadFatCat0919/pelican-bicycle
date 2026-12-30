/* Local vehicle inspection. Only local 2-D vector geometry reaches the canvas. */
(() => {
  "use strict";
  const ids = ["rear-wheel","front-wheel","frame","saddle","bars","pedals","body","feet","wing","beak","eye"];
  const clamp = (v, min=0, max=100) => Math.max(min,Math.min(max,v));
  const check = (v, why) => { if(!v) throw new Error(why) };
  const rect = (x,y,w,h) => {const path=new Path2D();path.rect(x,y,w,h);return path};
  const n = (v,fallback=0) => {
    if (v===null||v===undefined) return fallback;
    const number=Number(v);
    check(Number.isFinite(number)&&Math.abs(number)<=5000,"几何数值超出试车台支持的范围。");
    return number;
  };
  function geometry(node) {
    const a=k=>n(node.getAttribute(k)), path=new Path2D();
    switch(node.localName) {
      case "path":{
        const d=node.getAttribute("d")||"";
        check(d.length<24000 && /^[MmZzLlHhVvCcSsQqTtAaEe0-9.,+\s-]*$/.test(d),"路径过长或包含不支持的指令。");
        const numbers=d.match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi)||[];
        check(numbers.length<5000&&numbers.every(v=>Math.abs(Number(v))<=5000),"路径坐标或复杂度超过限制。");
        return new Path2D(d);
      }
      case "circle":path.arc(a("cx"),a("cy"),Math.max(0,a("r")),0,Math.PI*2);break;
      case "ellipse":path.ellipse(a("cx"),a("cy"),Math.max(0,a("rx")),Math.max(0,a("ry")),0,0,Math.PI*2);break;
      case "line":path.moveTo(a("x1"),a("y1"));path.lineTo(a("x2"),a("y2"));break;
      case "rect":{
        const rx=Math.abs(a("rx")||a("ry"));
        if(!rx)return rect(a("x"),a("y"),a("width"),a("height"));
        path.roundRect(a("x"),a("y"),a("width"),a("height"),rx);break;
      }
      case "polygon":case "polyline":{
        const points=(node.getAttribute("points")||"").trim().split(/[,\s]+/).map(v=>n(v));
        check(points.length%2===0&&points.length<5000,"折线坐标需要成对填写。");
        for(let i=0;i<points.length;i+=2)path[i?"lineTo":"moveTo"](points[i],points[i+1]);
        if(node.localName==="polygon")path.closePath();
        break;
      }
      default:throw new Error("仅支持提示词中列出的静态图形。");
    }
    return path;
  }
  function parse(input) {
    check(new TextEncoder().encode(input).length<=131072,"SVG 超过 128 KB，请精简后重试。");
    const raw=input.trim().replace(/^```(?:svg|xml|html)?\s*/i,"").replace(/\s*```$/,"").trim();
    check(!/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet|\b(?:url|var)\s*\(/i.test(raw),"图中包含不支持的引用，请仅使用纯色和简单图形。");
    const root=new DOMParser().parseFromString(raw,"image/svg+xml").documentElement;
    check(root.localName==="svg"&&!root.querySelector("parsererror"),"未读到完整的 SVG。请复制从 <svg> 到 </svg> 的全部内容。");
    check((root.getAttribute("viewBox")||"").trim().split(/[,\s]+/).map(Number).join(",")==="0,0,480,360","试车台使用 0 0 480 360 画布，请按提示词重新导出。");
    const allowed=new Set(["id","xmlns","width","height","viewBox","version","x","y","x1","x2","y1","y2","points","cx","cy","r","rx","ry","d","fill","stroke","stroke-width","stroke-linecap","stroke-linejoin","opacity","fill-opacity","stroke-opacity","fill-rule","role","aria-label","transform"]);
    const ops=[];
    let count=0;
    const geometryKeys=[];
    function visit(node,prev,layer,depth,matrix) {
      check(++count<=750&&depth<19,"图层太多，请简化后重试。");
      check(!node.prefix&&(!node.namespaceURI||node.namespaceURI==="http://www.w3.org/2000/svg"),"仅支持普通 SVG 元素。");
      for(const attr of node.attributes)check(allowed.has(attr.name),"不支持属性 "+attr.name.slice(0,32)+"。请按提示词移除样式、事件或外部引用。");
      check(!node.hasAttribute("xmlns")||node.getAttribute("xmlns")==="http://www.w3.org/2000/svg","非法图形命名空间。");
      const id=node.getAttribute("id");
      // Preserve only visible geometry and the known rig names, never user metadata.
      if(!ids.includes(id))node.removeAttribute("id");
      for(const field of ["role","aria-label","version"])node.removeAttribute(field);
      for(const child of [...node.childNodes]){
        if(child.nodeType!==1||["title","desc"].includes(child.localName))child.remove();
      }
      if(ids.includes(id))layer=id;
      const paint={...prev};
      for(const attr of ["fill","stroke","stroke-width","stroke-linecap","stroke-linejoin","fill-opacity","stroke-opacity","fill-rule"])if(node.hasAttribute(attr))paint[attr]=node.getAttribute(attr);
      paint.opacity=prev.opacity*clamp(n(node.getAttribute("opacity"),1),0,1);
      for(const key of ["fill","stroke"])check(paint[key]==="none"||(/^#[a-fA-F0-9]{3,8}$|^[a-zA-Z]{1,25}$|^rgba?\([\d.,%\s/]+\)$/.test(paint[key])&&CSS.supports("color",paint[key])),"仅支持纯色填充和描边。");
      if(node.hasAttribute("transform")){
        const rawTransform=node.getAttribute("transform");
        const match=rawTransform.match(/^matrix\(([^()]*)\)$/);
        check(match,"请用绝对坐标绘图，不要使用 transform。");
        const nums=match[1].trim().split(/[,\s]+/).map(val=>n(val));
        check(nums.length===6&&nums.slice(0,4).every(a=>Math.abs(a)<=5),"变换超出支持的范围。");
        matrix=matrix.multiply(new DOMMatrix(nums));
        check([matrix.a,matrix.b,matrix.c,matrix.d].every(a=>Math.abs(a)<8),"变换过大。");
      }
      if(node.localName==="g"||node===root) {
        for(const child of node.children)visit(child,paint,layer,depth+1,matrix);
      } else if(!["title","desc"].includes(node.localName)){
        check(!node.children.length,"图形不应含有嵌套元素。");
        ops.push({layer,path:geometry(node),paint,matrix});
        if(paint.opacity>0 && (paint.fill!=="none"||paint.stroke!=="none")){
          const fields=["d","points","x","y","x1","y1","x2","y2","r","cx","cy","rx","ry","width","height"];
          const coords=fields.map(k=>node.getAttribute(k)||"").join(" ")
            .match(/[a-z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi)||[];
          const shape=coords.map(t=>isNaN(Number(t))?t:Math.round(Number(t)/3)).join(",");
          const m=[matrix.a,matrix.b,matrix.c,matrix.d,matrix.e/100,matrix.f/100].map(v=>Math.round(v*40));
          geometryKeys.push([node.localName,shape,...m].join("/"));
        }
      }
    }
    visit(root,{fill:"#000000",stroke:"none",opacity:1},"other",0,new DOMMatrix());
    check(ops.length>0,"作品里没有能显示的图形。");
    check(ops.filter((op,i)=>op.layer!==ops[i-1]?.layer).length<=36,"交错部件过多，请将每个部件画到同一个分组里。");
    ops.clean=new XMLSerializer().serializeToString(root);
    check(new TextEncoder().encode(ops.clean).length<=131072,"规范化的图形超过 128 KB，请精简后重试。");
    // Stable on different canvas backends. Ignore comments, paint colors and source formatting.
    let key=2166136261;
    for(const c of geometryKeys.sort().join("|"))key=Math.imul(key^c.charCodeAt(0),16777619)>>>0;
    ops.key=key;
    return ops;
  }
  function paint(ctx,ops,filter=null,move=null) {
    for(const op of ops){
      const {layer,paint:p,path,matrix:m}=op;
      if(filter&&layer!==filter)continue;
      ctx.save();
      if(move)move(ctx,layer);
      ctx.transform(m.a,m.b,m.c,m.d,m.e,m.f);
      ctx.lineWidth=clamp(n(p["stroke-width"],1),.01,80);
      ctx.lineJoin=p["stroke-linejoin"]||"miter";
      ctx.lineCap=p["stroke-linecap"]||"butt";
      if(p.fill!=="none"){
        ctx.globalAlpha=p.opacity*clamp(n(p["fill-opacity"],1),0,1);
        ctx.fillStyle=p.fill;
        ctx.fill(path,p["fill-rule"]==="evenodd"?"evenodd":"nonzero");
      }
      if(p.stroke!=="none"&&n(p["stroke-width"],1)>0) {
        ctx.globalAlpha=p.opacity*clamp(n(p["stroke-opacity"],1),0,1);
        ctx.strokeStyle=p.stroke;
        ctx.stroke(path);
      }
      ctx.restore();
    }
  }
  const W=240,H=180;
  function sample(ctx,ops,id) {
    ctx.clearRect(0,0,480,360);paint(ctx,ops,id);
    const data=ctx.getImageData(0,0,W,H).data;
    const points=[],mask=new Uint8Array(W*H);
    let l=W,t=H,r=-1,b=-1;
    for(let j=0;j<W*H;j++)if(data[j*4+3]>=90) {
      const x=j%W,y=(j/W)|0;
      points.push(j);mask[j]=1;
      l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
    }
    if(points.length<4)return null;
    return {points,mask,l,r,t,b,w:r-l+1,h:b-t+1,x:(l+r+1)/2,y:(t+b+1)/2};
  }
  function distance(a,b) {
    if(!a||!b)return null;
    const d=new Int16Array(W*H);d.fill(999);
    for(const i of a.points)d[i]=0;
    for(let i=0;i<d.length;i++){
      if(i%W)d[i]=Math.min(d[i],d[i-1]+1);
      if(i>=W)d[i]=Math.min(d[i],d[i-W]+1);
    }
    for(let i=d.length-1;i>=0;i--){
      if(i%W<W-1)d[i]=Math.min(d[i],d[i+1]+1);
      if(i<d.length-W)d[i]=Math.min(d[i],d[i+W]+1);
    }
    let best=999;
    for(const i of b.points)best=Math.min(best,d[i]);
    return best;
  }
  function wheelForm(w){
    if(!w)return null;
    const r=(w.w+w.h)*.25;
    let sum=0;
    for(let i=0;i<32;i++){
      const theta=i*Math.PI/16;
      let reach=0;
      for(let f=r*1.6;f>0;f-=.75){
        const x=Math.floor(w.x+f*Math.cos(theta)),y=Math.floor(w.y+f*Math.sin(theta));
        if(x>=0&&x<W&&y>=0&&y<H&&w.mask[y*W+x]){reach=f;break}
      }
      sum+=Math.abs(reach-r)/Math.max(1,r);
    }
    return clamp(105-310*sum/32-135*Math.abs(w.w-w.h)/Math.max(w.w,w.h));
  }
  function axle(frame,w){
    if(!frame||!w)return null;
    let off=999;
    for(const i of frame.points)off=Math.min(off,Math.hypot(i%W+.5-w.x,((i/W)|0)+.5-w.y));
    return clamp(110-off*325/Math.max(1,w.h/2));
  }
  const mean=values=>values.reduce((a,b)=>a+b,0)/values.length;
  const good=v=>v??60;
  const relate=(a,b,scale)=>{
    const d=distance(a,b);
    return d===null?null:clamp(107-7*d/scale);
  };
  const faultBook={
    saddle:["嘴先到站","座垫靠近车把，蓄力时身体前倾，落地时容易一头栽下去。","过矮箱尽量少蓄力，跳得越高越容易重落地。"],
    feet:["隔空蹬车","脚蹼够不到脚踏，骑行时会周期性空踩。","遇到空踩时车速偏低，靠近障碍一点再起跳。"],
    wing:["撒把高手","翅膀没握住车把，落地后一小段会摆头。","刚落地时车把还在晃，起跳前多留一点加速距离。"],
    wheel:["两枚煎蛋","轮子不够圆，骑在平路上也会上下颠。","在车身弹起的那一拍松开空格，借势跳高。"],
    reverse:["回头看谁","嘴尖朝后，下降时一兜风就会往后拽。","尽量贴边跳，减少兜风损速。遇到断桥稍晚起跳。"],
    axle:["前后异地恋","车架没接好轮心，车轮落地后要等一下车架。","矮箱短蓄力，尽量轻落地，给车架留点追赶的时间。"],
    floor:["金鸡独立","前后轮没站在同一条地面线上，落地容易二次弹起。","等第二次弹跳结束再蓄力。"],
    hover:["悬空乘客","鸟身离开座垫，蓄力时车和鸟不同步。","看鸟身落下的节奏，提前蓄力。"],
    mouth:["嘴在追我","大嘴脱离头部，自动兜风晚半拍。","滞空会短一点，过断桥时靠近边缘再松开空格。"]
  };
  function inspect(ops){
    const c=document.createElement("canvas");c.width=W;c.height=H;
    const ctx=c.getContext("2d",{willReadFrequently:true});ctx.scale(.5,.5);
    const layers=Object.fromEntries(ids.map(id=>[id,sample(ctx,ops,id)]));
    const all=sample(ctx,ops,null);check(all,"图形是空白的，或完全在画布外。");
    // A named group must contribute visible pixels to the actual drawing.
    const full=ctx.getImageData(0,0,W,H).data;
    for(const id of ids){
      const layer=layers[id];if(!layer)continue;
      ctx.clearRect(0,0,480,360);
      paint(ctx,ops.filter(op=>op.layer!==id));
      const without=ctx.getImageData(0,0,W,H).data;
      let visible=0;
      for(const index of layer.points){
        const j=index*4;
        if(Math.max(Math.abs(full[j]-without[j]),Math.abs(full[j+1]-without[j+1]),Math.abs(full[j+2]-without[j+2]),Math.abs(full[j+3]-without[j+3]))>15)visible++;
        if(visible>=3)break;
      }
      if(visible<3)layers[id]=null;
    }
    const {frame,body,saddle,bars,pedals,feet,wing,beak,eye}=layers;
    const back=layers["rear-wheel"],front=layers["front-wheel"];
    const pair=back&&front&&front.x>back.x+15;
    const L=pair?front.x-back.x:120,unit=clamp(L/120,.55,1.7);
    const ratio=pair?(back.w+front.w)/4/L:.30;
    const ht=pair&&saddle?((front.y+back.y)/2-saddle.y)/L:.43;
    const vol=beak?beak.points.length/(L*L):null;
    const grip=relate(wing,bars,unit),pedal=relate(feet,pedals,unit),seat=relate(body,saddle,unit),joint=relate(beak,body,unit);
    const circular=mean([good(wheelForm(back)),good(wheelForm(front))]);
    const contact=pair?clamp(104-7*Math.abs(back.b-front.b)/unit):null;
    const axis=mean([good(axle(frame,back)),good(axle(frame,front))]);
    const wrongWay=!!(eye&&beak&&beak.x<eye.x-.04*L);
    const misplaced=!!(saddle&&bars&&saddle.x>bars.x-.13*L);
    const faults=[];
    if(misplaced)faults.push("saddle");
    if(pedal!==null&&pedal<=65)faults.push("feet");
    if(grip!==null&&grip<=65)faults.push("wing");
    if(pair&&circular<74)faults.push("wheel");
    if(wrongWay)faults.push("reverse");
    if(frame&&pair&&axis<76)faults.push("axle");
    if(contact!==null&&contact<65)faults.push("floor");
    if(!misplaced&&seat!==null&&(seat<=65||saddle.t-body.b>=3*unit))faults.push("hover");
    if(joint!==null&&joint<70)faults.push("mouth");
    const checks=[pedal,grip,misplaced?0:seat,joint,axis,circular,contact,wrongWay?0:eye&&beak?100:null].map(good);
    const craft=mean(checks);
    const shape=[
      pair?100-630*(ratio-.255):60,
      pair?98+835*(ratio-.30):60,
      pair&&saddle?100-240*Math.abs(ht-.41):60,
      vol!==null?51+260*vol:60,
      pair&&saddle?95-170*(ht-.42)-90*Math.abs(ratio-.30):60
    ].map(v=>Math.round(clamp(v,20,100)));
    const detail=[
      .75*checks[0]+.25*axis,.6*circular+.4*axis,.7*checks[2]+.3*checks[1],
      .5*checks[3]+.5*checks[7],.4*checks[6]+.35*checks[1]+.25*checks[2]
    ];
    const potential=shape.map((v,i)=>Math.round(.35*v+.4*detail[i]+.25*craft));
    const base=potential.map(v=>Math.round(30+.52*v));
    const absent=ids.filter(id=>!layers[id]);
    if(!pair&&back&&front)absent.push("wheel-order");
    const key=ops.key;
    return {ops,layers,craft:Math.round(craft),shape,detail:detail.map(Math.round),potential,base,absent,faults,key,all,checks};
  }
  const weather=[[-2,12],[0,20],[2,24],[4,22],[6,14],[8,6],[11,2]];
  function odds(base){
    return weather.reduce((p,[h,weight])=>p+weight*base.reduce((f,b)=>f*clamp(b+h+8-85,0,14)/14,1),0);
  }
  function draw(result,period){
    let seed=(result.key^Math.imul(period,0x9e3779b1))>>>0;
    function random(k) {
      seed=(seed+0x6D2B79F5)>>>0;
      let t=Math.imul(seed^(seed>>>15),1|seed);
      t^=t+Math.imul(t^(t>>>7),61|t);
      return Math.floor((((t^(t>>>14))>>>0)/4294967296)*k);
    }
    let luck=random(100),boost=0;
    for(const [value,weight] of weather)if((luck-=weight)<0){boost=value;break}
    const mods=result.base.map(()=>random(14)-6);
    const scores=result.base.map((v,i)=>clamp(v+boost+mods[i]));
    return {scores,boost,mods,perfect:!result.absent.length&&Math.min(...scores)>=85};
  }
  window.PelicanInspection=Object.freeze({parse,inspect,paint,draw,odds,faultBook,ids});
})();
