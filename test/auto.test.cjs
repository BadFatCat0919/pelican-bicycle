const {test}=require("node:test");
const assert=require("node:assert/strict");
const E=require("../docs/engine.js"),R=require("../docs/records.js");
const {demos}=require("../tools/riders.cjs");
const bike={art:0,scores:[80,86,73,75,74],faults:[]};
const {JUMP,M,V,HZ}=E;
function until(race,condition,mask=0,limit=1200){
  const s=race.player;
  while(!s.reason&&!condition(s)&&limit-->0)race.step(mask);
  assert.ok(condition(s),"missed state at tick "+s.t+", "+E.location(s)+" cm, "+s.reason);
}

test("green starts the bike, steering keys do nothing, and a midair press cannot brake",()=>{
  const a=E.race(bike),b=E.race(bike);
  for(let t=0;t<510;t++){
    const key=t>=384&&t<411?JUMP:0;
    a.step(key);b.step((t%4)|key|(t>=420&&t<450?JUMP:0));
    const p=a.player,q=b.player;
    assert.equal(p.x,q.x);assert.equal(p.z,q.z);assert.equal(p.pitch,q.pitch);
    assert.equal(p.v,q.v);
    assert.equal(b.camera,q.x);
  }
  assert.ok(a.player.x>28*M);
  assert.equal(a.player.excellent,1);
  assert.deepEqual(a.changes,[384*8+4,411*8]);
  assert.ok(b.changes.every(n=>n%8===0||n%8===4));
  const record=E.finish(a,bike,"自动骑行");
  assert.equal(E.verify(record).excellent,1);
  for(const key of [1,2,3,5,6,7])assert.throws(()=>E.verify({...record,keys:[key,...record.keys]}));
});

test("a miss rolls back smoothly and re-approaches the same crate with time to charge",()=>{
  const r=E.race(bike,demos()),s=r.player;
  until(r,p=>p.misses===1);
  const hit=s.x,t=s.t,crate=s.obstacle;
  assert.ok(s.rewind&&hit>23*M);
  while(s.rewind){
    const prev=s.x;r.step(0);
    assert.ok(prev>=s.x&&prev-s.x<.3*M);
    assert.equal(r.camera,s.x);assert.equal(s.obstacle,crate);
    assert.equal(s.misses,1);assert.equal(s.bestX,hit);
  }
  assert.ok(s.x<crate.x-7*M&&s.x>crate.x-8.5*M&&s.t-t<HZ);
  const turn=s.t;
  until(r,p=>p.x>=crate.x-5.25*M);
  assert.ok(s.v>9*V&&s.t-turn>.33*HZ);
  until(r,p=>p.x>=crate.x-3*M,JUMP);
  until(r,p=>p.grade);
  assert.ok(["good","excellent"].includes(s.grade.tier));
  assert.equal(s.misses,1);assert.equal(s.cleared,1);
  assert.equal(s.reason,"");assert.ok(s.x>hit);
  assert.ok(s.t-t<2*HZ);
  assert.ok(r.ghosts.every(g=>g.s.t===s.t));
  const saved=E.finish(r,bike,"第二跳");
  const [roundTrip]=R.parse(R.file([saved]),b=>b);
  const replay=E.verify(roundTrip);
  assert.equal(replay.misses,1);
  assert.deepEqual(replay.grade,s.grade);assert.equal(replay.v,s.v);
  const alongside=E.race(bike,[roundTrip]);
  let rollbacks=0;
  for(let t=0;t<saved.ticks;t++){
    alongside.step(0);
    if(alongside.ghosts[0].s.rewind)rollbacks++;
  }
  assert.equal(rollbacks,turn-t);
  assert.equal(alongside.ghosts[0].s.x,s.x);
});

test("parked spacebar, early releases and a fresh hold during rewind are independent",()=>{
  const r=E.race(bike),s=r.player;
  until(r,p=>p.misses===1,JUMP);
  assert.ok(s.rewind);assert.equal(s.charge,0);
  for(let i=0;i<6;i++)r.step(JUMP);
  r.step(0);
  assert.equal(s.charge,0);assert.equal(s.z,0);
  for(let i=0;i<8;i++)r.step(JUMP);
  assert.equal(s.charge,8);r.step(0);
  assert.equal(s.charge,0);assert.equal(s.z,0);
  until(r,p=>!p.rewind,JUMP);
  assert.ok(s.charge>0);
  until(r,p=>p.x>=21*M,JUMP);
  assert.equal(s.charge,s.bike.full);
  r.step(0);assert.ok(s.z>0);
  until(r,p=>p.cleared===1);
  assert.equal(s.misses,1);
});

test("a safe return never crosses the preceding obstacle, even before a low net",()=>{
  const road=E.inView(0,180*M);
  for(const index of [0,1,2,4,5,6,7,8]){
    const s=E.start(bike),o=road[index];
    s.obstacle=o;s.last=road[index-1]??null;s.furthest=index-1;
    s.x=o.x;s.v=s.bike.top;
    if(o.kind==="gap")s.x=o.end-.45*M;
    if(o.kind==="net")s.z=M;
    E.tick(s,0);
    assert.equal(s.misses,1,o.kind);assert.ok(s.rewind);
    const best=s.bestX;
    for(let i=0;s.rewind&&i<120;i++){
      E.tick(s,0);assert.ok(s.x>=(s.last?.end||0));
      assert.equal(s.bestX,best);assert.equal(s.obstacle,o);
    }
    assert.ok(!s.rewind&&s.x<o.x-3*M);
    assert.equal(s.misses,1);assert.equal(s.grade,null);
    for(let i=0;i<340&&s.misses===1&&s.obstacle===o;i++)E.tick(s,0);
    if(o.kind==="net")assert.equal(s.furthest,index);
    else assert.equal(s.misses,2);
  }
});

test("a water landing returns to the near bank, then a single Space jump clears the gap",()=>{
  const r=E.race(bike,demos()),s=r.player;
  until(r,p=>p.t===381);until(r,p=>p.t===411,JUMP);
  until(r,p=>p.rewind);
  assert.equal(s.obstacle.kind,"gap");assert.equal(s.cleared,1);
  const near=s.obstacle.x;
  until(r,p=>!p.rewind);
  assert.ok(s.x<near-5*M&&s.x>s.last.end);
  until(r,p=>p.x>=near-3.8*M);
  until(r,p=>p.x>=near-2.1*M,JUMP);
  until(r,p=>p.grade);
  assert.equal(s.grade.kind,"gap");assert.equal(s.misses,1);
  assert.equal(s.cleared,2);assert.equal(s.outTicks,0);
  const saved=E.finish(r,bike,"落水再来");
  assert.deepEqual(E.verify(saved).grade,s.grade);
});

test("slow, faulty bikes can retry the tallest stack and widest gap without a speed key",()=>{
  const road=E.inView(0,20000*M);
  const slow={scores:[27,26,26,26,26],faults:["feet","axle","reverse","mouth","hover"]};
  for(const o of [road.find(v=>v.kind==="stack"&&v.height===95),road.find(v=>v.kind==="gap"&&v.width===453)]){
    let window=0,best=0;
    for(let release=40;release<155;release++){
      const s=E.start(slow);
      s.obstacle=o;s.last=road[o.index-1];s.furthest=o.index-1;
      s.x=o.x+30*E.CM;s.v=s.bike.top;E.tick(s);
      assert.ok(s.rewind);
      const target=s.rewind.ticks+release;
      for(let t=0;t<370&&s.misses===1&&s.furthest<o.index;t++)
        E.tick(s,t>=12&&t<target?JUMP:0);
      window=s.misses===1&&s.furthest===o.index?window+1:0;
      best=Math.max(best,window);
    }
    assert.ok(best>=8,o.kind+" only has "+best+" usable release ticks");
  }
});

test("no-key solo retries never award free progress, while a racing rider can still fall behind",()=>{
  const solo=E.race(bike),race=E.race(bike,demos());
  for(let i=0;i<3000;i++){solo.step(0);race.step(0)}
  const s=solo.player;
  assert.ok(s.misses>=8);assert.equal(s.reason,"");assert.equal(s.cleared,0);
  assert.ok(s.bestX<24*M);assert.deepEqual(solo.changes,[]);
  assert.equal(race.player.reason,"out");assert.ok(race.player.misses>=2);
  assert.equal(race.player.outTicks,E.GRACE);assert.equal(race.camera,race.player.x);
  assert.equal(E.verify(E.finish(solo,bike,"放空")).misses,s.misses);
});

test("a missed crate, a clean retry and a second jump keep pace with an identical skilled bike",()=>{
  const leader=E.race(bike);
  const keys=(t,jumps)=>jumps.some(([at,duration])=>t>=at-duration&&t<at)?JUMP:0;
  const clean=[[411,27],[705,20],[972,39]];
  for(let t=0;t<1100;t++)leader.step(keys(t,clean));
  assert.equal(leader.player.misses,0);assert.equal(leader.player.excellent,2);
  const rival=E.finish(leader,bike,"贴边跑"),r=E.race(bike,[rival]);
  let largestGap=0;
  for(let t=0;t<1050;t++){
    r.step(keys(t,[[562,30],[856,20]]));
    largestGap=Math.max(largestGap,r.front-r.player.x);
  }
  assert.ok(largestGap>10*M&&largestGap<E.OUT,"lead "+largestGap/M);
  assert.equal(r.player.misses,1);assert.equal(r.player.cleared,2);
  assert.equal(r.player.excellent,1);assert.equal(r.player.good,1);
  assert.equal(r.player.reason,"");
});
