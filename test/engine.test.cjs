const {test}=require("node:test");
const assert=require("node:assert/strict");
const E=require("../docs/engine.js");
const {ride,demos}=require("../tools/riders.cjs");
const bike={art:0,scores:[80,86,73,75,74],faults:[]};
function hold(s,mask,ticks,practice=false){for(let i=0;i<ticks;i++)E.tick(s,mask,practice)}
function playerAt(run,p,frames){
  const dt=1000/frames;
  let budget=0,cursor=0,mask=0;
  while(run.player.t<p.ticks && !run.player.reason){
    budget+=dt*E.HZ;
    while(budget>=1000 && run.player.t<p.ticks && !run.player.reason){
      const k=p.keys[cursor];
      if(Math.floor(k/8)===run.player.t){mask=k%8;cursor++}
      run.step(mask);budget-=1000;
    }
  }
  return E.finish(run,p.bike,p.name);
}
test("three riders share tick zero and advance independently on the same course",()=>{
  const samples=demos(),r=E.race(bike,samples);
  for(const s of [r.player,...r.ghosts.map(g=>g.s)]) {
    assert.deepEqual([s.x,s.v,s.z,s.t],[0,0,0,0]);
    assert.deepEqual(s.obstacle,r.player.obstacle);
  }
  r.step(1);assert.equal(r.player.t,1);
  assert.deepEqual(r.ghosts.map(g=>g.s.t),[1,1]);
  assert.deepEqual(r.ghosts.map(g=>g.s.v>0),[true,false]);
  for(let t=1;t<80;t++) r.step(1);
  const lone=E.start(bike);hold(lone,1,80);
  assert.deepEqual(lone,r.player);
});
test("the camera's rider can pass both records and continue for kilometres at 30/60/144 Hz",()=>{
  const samples=demos(),p=ride(bike,300);
  assert.equal(p.reason,"stop");assert.ok(p.cm>250000);
  for(const fps of [30,60,144]){
    const run=E.race(bike,samples);
    assert.deepEqual(playerAt(run,p,fps),p);
    assert.ok(run.player.x>run.ghosts[1].s.x);
    for(const {record,s} of run.ghosts){
      assert.equal(E.distance(s),record.cm);
      assert.equal(s.reason,record.reason);
      assert.equal(s.t,record.ticks);
    }
  }
});
test("restart from zero with a short run alongside two older ones",()=>{
  const first=ride(bike,2),second=ride(bike,12),third=ride(bike,35);
  const r=E.race(bike,[first,second]);
  assert.deepEqual(playerAt(r,third,60),third);
  assert.deepEqual(r.ghosts.map(g=>g.s.t),[240,1440]);
  assert.ok(third.cm>second.cm);
  assert.ok([first,second].every(short=>short.map.every((o,i)=>o[0]===third.map[i][0])));
});
test("all nine faults leave a route through the first kilometre",()=>{
  for(const f of E.faults){
    const result=ride({scores:[71,71,74,78,78],faults:[f]},150);
    assert.ok(result.cm>100000,f);
  }
});
test("legacy v3: charged, slowed midair and braking choices retain their effects",()=>{
  const small=E.start(bike,3),full=E.start(bike,3),sail=E.start(bike,3),brake=E.start(bike,3);
  for(const p of [small,full,sail,brake])hold(p,1,370,true);
  hold(brake,2,50,true);assert.ok(brake.v<small.v);
  hold(small,5,2,true);hold(full,5,72,true);hold(sail,5,72,true);
  for(const p of [small,full,sail])E.tick(p,0,true);
  assert.ok(full.vz>small.vz);assert.ok(full.v<small.v);
  hold(full,0,45,true);hold(sail,4,45,true);
  assert.ok(sail.z>full.z);assert.ok(sail.v<full.v);
  E.tick(sail,0,true);E.tick(sail,4,true);assert.equal(sail.flap,false);
});
test("reject altered inputs, distance, end tick, map, version, seed or vehicle fields",()=>{
  const r=demos()[0];
  const bad=[o=>o.keys.push(1),o=>o.cm++,o=>o.reason="stop",o=>o.ticks++,
    o=>o.map[0][2]++,o=>o.version++,o=>o.seed++,o=>o.bike.scores[0]=101,
    o=>o.ticks=E.maxTicks+1,o=>o.name="<tag>",o=>o.keys=[NaN],o=>o.bike.faults=["typo"]];
  for(const change of bad){const o=structuredClone(r);change(o);assert.throws(()=>E.verify(o))}
});
test("obstacle order remains increasing without a level cap",()=>{
  let o=E.next();
  for(let n=0;n<100000;n++){const next=E.next(o);assert.ok(next.x>o.end);o=next}
  assert.ok(o.x>1000000*E.M);
});
