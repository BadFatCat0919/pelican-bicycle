/* Southwind Pier · ruleset 4. Recorded rides keep their own physics version. */
(function (root) {
  "use strict";
  const HZ = 120;
  // x and z are fixed point. v is distance per tick, 100 acceleration units = 1 m/s².
  const V = HZ * 100, M = HZ * V, CM = M / 100;
  const DRIVE = 1, BRAKE = 2, JUMP = 4;
  const COURSE = "southwind-01", SEED = 733109, RULES = 4;
  const supports = version => Number.isInteger(version) && version>=1 && version<=RULES;
  // Ten metres of run-up behind the local bike, twenty to read the road.
  // The leader sets the elimination threshold, never the view position.
  const VIEW=30, REAR=10, OUT=15*M, GRACE=3*HZ;
  const maxTicks = HZ * 60 * 30, maxChanges = 30000;
  const ROLL_IN=30;
  const faults = ["feet","saddle","wing","wheel","reverse","axle","floor","hover","mouth"];
  const names = {box:"木箱",gap:"断桥",buoy:"浮标",stack:"双层货箱",boost:"顺风带",net:"晾渔网"};
  const fail = {box:"撞上木箱",gap:"掉进海里",buoy:"撞上浮标",stack:"撞上货箱",net:"被渔网捞走",stop:"主动收车",out:"掉队淘汰"};
  const clamp = (x,a,b) => Math.min(b,Math.max(a,x));
  const valid = (ok,msg="轨迹数据格式不正确。") => { if (!ok) throw Error(msg); };
  const first = [
    [2400,"box",95,45], [4800,"gap",260,0], [7200,"buoy",65,61],
    [9050,"boost",230,0], [11000,"stack",120,84], [11800,"net",155,40], [13400,"gap",340,0],
    [15400,"box",115,56], [16140,"net",180,40], [17400,"box",110,60], [19200,"buoy",72,71]
  ];
  function random(index) {
    let a = Math.imul(index + SEED,0x45d9f3b);
    a = Math.imul(a ^ (a >>> 16),0x45d9f3b);
    return (a ^ (a >>> 16)) >>> 0;
  }
  // Each runner owns a cursor. A camera look-ahead can never advance another rider's course.
  function next(prev) {
    const index = prev ? prev.index + 1 : 0;
    let spec = first[index];
    if (!spec) {
      const n = random(index);
      const level = Math.min(4,Math.floor(index/10));
      const kind = ["gap","box","buoy","stack","boost","box","net","gap","stack","buoy"][n%10];
      const combo = kind==="net" && (prev.kind==="box"||prev.kind==="buoy"||prev.kind==="stack");
      const x = prev.cm + prev.width + (combo ? 565+(n>>>6)%170 : 1810-100*level+((n>>>5)%600));
      const size = (n>>>17)%21;
      const dimensions = {
        gap:[285+22*level+size*4,0], box:[84+size*2,48+size],
        stack:[100+size*2,75+size], buoy:[62+size,60+size],
        net:[166+size*2,40], boost:[240,0]
      };
      spec = [x,kind,...dimensions[kind]];
    }
    const [cm,kind,width,height] = spec;
    return {index,cm,kind,width,height,x:cm*CM,end:(cm+width)*CM,h:height*CM};
  }
  function mapTo(distance) {
    const out = [];
    for (let o=next();o.cm<=distance+3600;o=next(o)) out.push([o.cm,o.kind,o.width,o.height]);
    return out;
  }
  // One index for the heat. Reversing a kilometre takes no more history
  // per participant than reversing a metre. Rendering can seek independently.
  const road=[];
  function at(index){
    if(index<0)return null;
    while(road.length<=index)road.push(next(road.at(-1)));
    return road[index];
  }
  function inView(from,to){
    while(!road.length||road.at(-1).x<to)at(road.length);
    let i=0,j=road.length;
    while(i<j){const k=(i+j)>>>1;if(road[k].end<from)i=k+1;else j=k}
    const list=[];
    while(i<road.length&&road[i].x<=to)list.push(road[i++]);
    return list;
  }
  function stats(scores) {
    return [1.25+scores[0]*.031,18.5+scores[1]*.215,.85-scores[2]*.0045,
      .16+scores[3]*.0038,12+scores[4]*.147];
  }
  function start(profile,rules=RULES) {
    const [a,top,charge,hang,tolerance] = stats(profile.scores);
    return {
      rules,t:0,x:0,bestX:0,v:0,z:0,vz:0,pitch:0,input:0,charge:0,brake:0,
      glide:0,flap:false,used:false,delay:0,loose:0,bounced:false,
      boost:0,bumps:0,perfect:0,cleared:0,obstacle:next(),pad:-1,
      reason:"",last:null,event:null,
      outTicks:0,stun:0,misses:0,furthest:-1,
      rewind:null,runup:0,ignoreHold:false,
      takeoff:0,peak:0,drag:0,near:Infinity,pass:null,grade:null,excellent:0,good:0,
      bike:{acc:Math.round(a*100),top:Math.round(top*V/3.6),
        full:Math.round(charge*HZ),hang:Math.round(hang*HZ),
        tolerance:Math.round(tolerance*1000),fault:new Set(profile.faults)}
    };
  }
  const flash = (s,id) => { s.event = {t:s.t,id}; };
  function launch(s,wave) {
    const fraction=s.charge/s.bike.full;
    let power = Math.round(2.64*V + 2.63*V*s.charge/s.bike.full);
    // Even a slow bike needs enough time above the widest, tallest stack
    // for both wheels to pass. Keep the lower three quarters unchanged.
    if(s.rules>=4)power+=Math.round(.46*V*Math.max(0,4*fraction-3));
    if (s.bike.fault.has("wheel") && wave>60) { power += V*.6; flash(s,"wheel"); }
    else flash(s,"jump");
    s.vz = power;
    if(s.rules>=3){
      s.takeoff=Math.abs(s.v);s.peak=s.drag=0;
      s.near=Infinity;s.pass=s.grade=null;
    }
    s.pitch = -11000 - Math.round(5500*s.charge/s.bike.full) + s.brake*140;
    s.charge = s.delay = s.glide = s.runup = 0;
    s.bounced = s.flap = s.used = false;
  }
  // Convert some forward speed into lift. Charge, a misshapen wheel and
  // gliding can all affect actual height. Only a new peak costs speed.
  function climb(s){
    s.peak=s.z;
    const rise=Math.max(0,s.peak/M-.25);
    const drag=Math.round(s.takeoff*Math.min(.23,rise*(.02+.135*rise)));
    s.v=Math.sign(s.v)*Math.max(0,Math.abs(s.v)-(drag-s.drag));
    s.drag=drag;
  }
  // Wait for the first landing so both wheels must clear the entire obstacle.
  // A high jump that happens to graze one corner is still a high jump.
  function rateJump(s){
    const o=s.pass;
    s.pass=null;
    const gap=o.kind==="gap",near=gap?Math.max(0,s.x-o.end):s.near;
    const excess=s.peak-o.h;
    const excellent=gap?near<=60*CM:near<=10*CM&&excess<=17*CM;
    const good=gap?near<=150*CM:near<=24*CM&&excess<=33*CM;
    const tier=excellent?"excellent":good?"good":gap?"far":"high";
    // Refund only part of this jump's loss. No acceleration from repeatedly
    // jumping in place, reversing over a crate, or crashing on landing.
    const hard=Math.abs(s.pitch)>s.bike.tolerance;
    const saved=hard ? 0 : Math.floor(s.drag*(excellent ? .5 : good ? .25 : 0));
    if(excellent)s.excellent++;
    else if(good)s.good++;
    s.v+=saved;
    s.grade={tier,near,kind:o.kind,t:s.t,saved,hard,lost:Math.max(0,s.takeoff-s.v)};
  }
  function land(s) {
    const f = s.bike.fault, degrees = Math.abs(s.pitch);
    s.z = s.vz = 0;
    s.flap = false;
    if (degrees > s.bike.tolerance) {
      s.v = Math.round(s.v*.69); s.bumps++; flash(s,"hard");
    } else if (degrees < 5200 && !s.bounced && s.v>3*V) {
      s.v += s.rules<3 ? Math.round(.65*V) : Math.floor(s.drag*.2);
      if(s.rules<4)s.boost = Math.max(s.boost,39);
      s.perfect++; flash(s,"perfect");
    } else flash(s,"land");
    if (f.has("axle")) {
      s.v = Math.round(s.v*(degrees>6000 ? .73 : .97)); flash(s,"axle");
    }
    if (f.has("wing")) { s.loose = 56; flash(s,"wing"); }
    if (f.has("floor") && !s.bounced) {
      s.vz = Math.round(1.48*V); s.bounced = true; flash(s,"floor");
    }
  }
  // No steering or air-brake input in v4. The pouch catches air on descent.
  // The bike levels out at the apex and pitches forward on a steep landing.
  function autoFlight(s){
    const b=s.bike,f=b.fault;
    if(s.vz<=0&&!s.bounced){
      if(!s.glide&&(f.has("reverse")||f.has("mouth")))flash(s,f.has("reverse")?"reverse":"mouth");
      s.glide++;
      s.flap=s.glide<=b.hang&&(!f.has("mouth")||s.glide>13);
    }
    s.vz-=1220-(s.flap?4*b.hang:0);
    if(s.flap&&f.has("reverse"))s.v=Math.max(0,s.v-240);
    const down=-s.vz/V;
    s.pitch=Math.round(down<0 ? 3150*down : Math.max(0,down-2.5)*4200+Math.max(0,down-4)*7000);
    if(f.has("saddle"))s.pitch+=Math.round(clamp(down/4,0,1)*10500);
  }
  function ride(s,input) {
    const b = s.bike, f = b.fault;
    const auto=s.rules>=4;
    const right = auto||!!(input & DRIVE), left = !auto&&!!(input & BRAKE);
    const down = !s.ignoreHold&&!!(input & JUMP), wasDown = !!(s.input & JUMP);
    if(s.stun){
      s.stun--;s.x=Math.max(0,s.x+s.v);s.input=input;
      if(!s.stun)s.v=0;
      return;
    }
    // An integer triangle wave tied to wheel rotation, never to the rendering clock.
    const wave = 100 - Math.abs(Math.floor(s.x/(CM*.55))%400-200);
    if (s.loose) s.loose--;
    if (s.boost) s.boost--;
    if (!s.z && !s.vz) {
      if (s.delay) {
        if (!--s.delay) launch(s,wave);
      } else if (down) {
        s.charge = Math.min(b.full,s.charge+1);
      } else if (wasDown && s.charge) {
        if (f.has("hover")) { s.delay = 17; flash(s,"hover"); }
        else launch(s,wave);
      }
    } else if (!auto && down && !wasDown && !s.used) {
      s.flap = s.used = true;
      flash(s, f.has("reverse") ? "reverse" : f.has("mouth") ? "mouth" : "glide");
    }
    if (!auto&&!down) s.flap = false;
    if (s.z || s.vz) {
      if(auto)autoFlight(s);
      else{
        const active = s.flap && ++s.glide<=b.hang && (!f.has("mouth") || s.glide>13);
        s.vz -= active ? 520 : 1220;
        if (active) s.v = Math.sign(s.v)*Math.max(0,Math.abs(s.v)-(f.has("reverse")?1080:320));
        if (right !== left) s.pitch = clamp(s.pitch+(right?390:-390),-55000,55000);
        else s.pitch -= Math.trunc(s.pitch/98);
      }
      s.z += s.vz;
      if(s.rules>=3 && s.z>s.peak)climb(s);
      if (s.z<=0) land(s);
    } else {
      const leaning=auto?f.has("saddle")&&down:left&&s.v>V*2;
      s.brake = clamp(s.brake + (leaning ? 1 : -1),0,24);
      const slip = right && f.has("feet") && wave>15 && s.v>V*.6;
      const power = slip ? -55 : Math.round(b.acc*(s.loose ? .58 : 1));
      if (slip && (s.input !== input || wave<23)) flash(s,"feet");
      if (leaning && s.brake===16 && f.has("saddle")) flash(s,"saddle");
      const drive = right ? (s.charge && s.v>b.top*.95 ? Math.min(0,power) : power) : -72;
      if(s.runup){
        s.runup--;
        s.v=Math.min(b.top,s.v+Math.ceil(b.top/ROLL_IN));
      }else if(s.rules>=2&&s.v<=0&&(left||s.v<0)){
        // Brake to zero first. A held key then propels in that direction.
        const reverse=left&&!right;
        s.v=reverse?Math.max(-6*V,s.v-Math.max(440,b.acc)+(s.charge?94:0)):
          Math.min(0,s.v+(right?980:110));
      }else s.v = Math.max(0,s.v+(left ? -880 : drive)-(s.charge ? 94 : 0));
      const maxV = Math.round(b.top * (f.has("wheel") ? .93+wave/2000 : 1)) + (s.boost ? V*2 : 0);
      if (s.v>maxV) s.v = Math.max(maxV,s.v-640);
      s.pitch = Math.round(s.pitch*.85) + (f.has("saddle") ? s.brake*115 : 0);
    }
    s.x += s.v;
    if(s.rules>=2&&s.x<0){s.x=0;s.v=0}
    s.input = input;
  }
  function radius(o){return o.kind==="gap"?-24*CM:o.kind==="boost"?0:50*CM}
  // Rewind only this bike. The race, other riders and the dropout clock
  // keep moving. Include the time needed to charge, but cap the distance:
  // a single miss shouldn't put two evenly matched bikes 15 metres apart.
  function retry(s,o){
    const b=s.bike;
    const runway=clamp(b.top*(b.full+29+(b.fault.has("hover")?17:0)),7*M,825*CM);
    // A gap has no raised lip. Even a fall close to the far edge must
    // leave a usable approach on the near bank. Never cross the last box.
    const gap=o.kind==="gap";
    const approach=o.x-runway+(gap?125*CM:0);
    const latest=o.x-(gap?520:630)*CM;
    const safe=s.last?s.last.end+125*CM:0;
    const to=Math.max(safe,Math.min(latest,Math.max(approach,s.x-790*CM)));
    s.rewind={from:s.x,to,elapsed:0,ticks:clamp(Math.round((s.x-to)/(18*V)),48,96)};
    s.v=s.z=s.vz=s.pitch=s.charge=s.delay=s.brake=s.boost=s.glide=0;
    s.runup=s.loose=s.drag=s.peak=s.takeoff=0;
    s.used=s.flap=s.bounced=false;
    s.ignoreHold=!!(s.input&JUMP);
    s.near=Infinity;s.pass=s.grade=null;
    s.misses++;flash(s,"retry");s.event.kind=o.kind;s.event.direction=1;
  }
  function rewind(s,input){
    const r=s.rewind,u=++r.elapsed/r.ticks;
    const pos=r.from-Math.round((r.from-r.to)*u*u*(3-2*u));
    s.v=pos-s.x;s.x=pos;
    s.input=input;
    // A new hold can start now. Releasing during the rewind cancels it,
    // so there is never a backwards jump or a stored automatic jump.
    s.charge=input&&!s.ignoreHold?Math.min(s.bike.full,s.charge+1):0;
    if(r.elapsed===r.ticks){
      s.rewind=null;s.v=0;s.runup=ROLL_IN;
    }
  }
  function rebound(s,o){
    const back=s.v<0;
    // Land on the side we entered from, including after a fall into water.
    s.x=back?o.end+125*CM:o.x-125*CM;
    s.v=(back?1:-1)*2*V;
    s.z=s.vz=s.pitch=s.charge=s.delay=s.brake=s.boost=s.glide=0;
    s.used=s.flap=s.bounced=false;
    s.pass=s.grade=null;
    s.stun=18;s.misses++;flash(s,"retry");
    s.event.kind=o.kind;s.event.direction=back?-1:1;
    if(back){s.last=o;s.obstacle=at(o.index+1)}
  }
  function collide(s) {
    if(s.rules>=2&&s.last&&s.x<=s.last.end+radius(s.last)){
      s.obstacle=s.last;s.last=at(s.obstacle.index-1);
    }
    const o = s.obstacle;
    const gap = o.kind==="gap", pad = o.kind==="boost";
    const r=radius(o);
    if (s.x < o.x-r) return;
    if (s.x > o.end+r) {
      s.last = o;
      s.obstacle = s.rules===1?next(o):at(o.index+1);
      if(o.index>s.furthest){
        if(!pad)s.cleared++;
        if(s.rules>=3 && s.v>0 && s.peak && !pad && o.kind!=="net")s.pass=o;
        s.furthest=o.index;
      }
    } else if (pad) {
      if (!s.z && s.pad < o.index && (s.rules===1||s.v>0)) {
        s.pad = o.index; s.boost = 110;
        s.v = Math.min(s.bike.top+2*V,s.v+2*V); flash(s,"boost");
      }
    } else {
      const front = s.x <= (o.x+o.end)/2;
      const lowPoint = s.z - Math.round(s.pitch*(front?1:-1)*CM/1650);
      const hit = gap ? s.z<=0 : o.kind==="net" ? s.z>o.h : lowPoint<o.h;
      if(hit){
        if(s.rules===1){s.reason=o.kind;flash(s,"crash")}
        else if(s.rules>=4)retry(s,o);
        else rebound(s,o);
      }else if(s.rules>=3 && !gap && o.kind!=="net" && o.index>s.furthest){
        s.near=Math.min(s.near,lowPoint-o.h);
      }
    }
  }
  function tick(s,mask=0,training=false) {
    if (s.reason) return;
    s.t++;
    if(s.rules>=4){
      mask&=JUMP;
      if(!mask)s.ignoreHold=false;
      if(s.rewind){rewind(s,mask);return}
    }
    ride(s,mask);
    if (!training) collide(s);
    if(s.pass && s.z===0)rateJump(s);
    s.bestX=Math.max(s.bestX,s.x);
  }
  // A race has one clock. No offset, head start, rescaling, drafting or rider collision.
  function race(profile,rivals=[],rules=RULES) {
    const player = start(profile,rules);
    const ghosts = rivals.map((record,i)=>({record,s:start(record.bike,record.version),lane:i%2?1:-1,cursor:0,mask:0}));
    const changes = [];
    const field={player,ghosts,step,changes,front:0,camera:0,active:ghosts.length+1};
    function checkTail(s){
      if(s.reason)return;
      s.outTicks=field.front-s.x>OUT?s.outTicks+1:0;
      if(s.outTicks>=GRACE){s.reason="out";flash(s,"out");field.active--}
    }
    function step(mask=0) {
      if (player.reason) return;
      if(rules>=4)mask&=JUMP;
      if (player.input!==mask && changes.length<=maxChanges) changes.push(player.t*8+mask);
      tick(player,mask);
      let front=player.x,count=1;
      for (const g of ghosts) {
        if (g.s.reason) continue;
        const v = g.record.keys[g.cursor];
        if (Math.floor(v/8)===g.s.t) { g.mask=v%8; g.cursor++; }
        tick(g.s,g.mask);
        if (g.s.t===g.record.ticks && !g.s.reason) g.s.reason="stop";
        if(!g.s.reason){front=Math.max(front,g.s.x);count++}
      }
      field.front=front;field.active=count;
      field.camera=player.x;
      if(rules>=2){
        checkTail(player);
        for(const g of ghosts)checkTail(g.s);
      }
    }
    return field;
  }
  const location = s => Math.floor(s.x/CM);
  const distance = s => Math.floor(s.bestX/CM);
  function finish(session,bike,name) {
    const {player:p,changes} = session;
    if (!p.reason) p.reason="stop";
    const cm = distance(p);
    return {version:p.rules,course:COURSE,seed:SEED,name,bike,ticks:p.t,cm,reason:p.reason,
      keys:changes.slice(),map:mapTo(cm)};
  }
  function verify(r) {
    valid(r && supports(r.version) && r.course===COURSE && r.seed===SEED,"赛道或回放版本不匹配，请使用南风栈桥第 01 期。");
    valid(typeof r.name==="string" && r.name.length>0 && r.name.length<=32 && !/[\p{C}<>]/u.test(r.name));
    valid(Number.isSafeInteger(r.ticks) && r.ticks>0 && r.ticks<=maxTicks,"分享限 30 分钟以内的有效骑行。");
    valid(Number.isSafeInteger(r.cm) && r.cm>=0 && r.cm<=r.ticks*12);
    valid(Array.isArray(r.keys) && r.keys.length<=maxChanges && r.keys.length<=r.ticks);
    valid(Array.isArray(r.map) && r.map.length<2500);
    const b = r.bike;
    valid(b && Array.isArray(b.scores) && b.scores.length===5 && b.scores.every(v=>Number.isInteger(v)&&v>=0&&v<=100));
    valid(Array.isArray(b.faults) && b.faults.length<=faults.length && b.faults.every(f=>faults.includes(f)));
    let previous=-1,mask=0;
    for (const change of r.keys) {
      const t = Math.floor(change/8);
      valid(Number.isSafeInteger(change) && t>previous && t<r.ticks && change%8!==mask,"按键时间不连续。");
      if(r.version>=4)valid(change%8===0||change%8===JUMP,"本版轨迹只记录空格键。");
      previous=t; mask=change%8;
    }
    const expected = mapTo(r.cm);
    valid(expected.length===r.map.length && expected.every((o,i)=>Array.isArray(r.map[i]) && r.map[i].length===4 &&
      o.every((value,k)=>r.map[i][k]===value)),"赛道上的障碍与本期不一致。");
    const s = start(b,r.version);
    mask=0;
    for (let i=0;s.t<r.ticks && !s.reason;) {
      if (Math.floor(r.keys[i]/8)===s.t) mask=r.keys[i++]%8;
      tick(s,mask);
    }
    // A file on its own has no live leader. A previous gap elimination
    // ends its input stream. A new race judges dropout again against its own field.
    const out=r.version>=2&&r.reason==="out"&&r.ticks>=GRACE;
    valid(s.t===r.ticks && (s.reason||(out?"out":"stop"))===r.reason && distance(s)===r.cm,"重演的距离或结束原因不同，已跳过这条记录。");
    if(out)s.reason="out";
    return s;
  }
  const api = Object.freeze({HZ,V,M,CM,DRIVE,BRAKE,JUMP,COURSE,SEED,RULES,maxTicks,maxChanges,VIEW,REAR,OUT,GRACE,
    faults,names,fail,stats,supports,next,inView,mapTo,start,tick,race,location,distance,finish,verify});
  if (typeof module!=="undefined" && module.exports) module.exports=api;
  else root.PelicanEngine=api;
})(globalThis);
