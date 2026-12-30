const {test}=require("node:test");
const assert=require("node:assert/strict");
const E=require("../docs/engine.js"),R=require("../docs/records.js");
const {ride,demos}=require("../tools/riders.cjs");
const bike={art:0,scores:[80,86,73,75,74],faults:[]};
function until(race,mask,done,max=3000){
  for(let i=0;i<max&&!done()&&!race.player.reason;i++)race.step(mask);
  assert.ok(done(),"target not reached at "+E.location(race.player)+" cm");
}
test("legacy v3: manual reverse, second approach and replayable personal best",()=>{
  const race=E.race(bike,[],3),s=race.player;
  until(race,1,()=>s.misses===1);
  const score=E.distance(s);
  assert.ok(score>2250&&score<2400);assert.equal(s.reason,"");
  until(race,2,()=>s.x<=11*E.M);
  assert.ok(s.v<0&&E.distance(s)===score);
  until(race,1,()=>s.x>=14*E.M);
  until(race,5,()=>s.x>=21*E.M);
  until(race,1,()=>s.cleared>0);
  assert.equal(s.misses,1);assert.equal(s.obstacle.kind,"gap");
  until(race,2,()=>s.v<0);
  until(race,2,()=>s.misses===2);
  assert.ok(s.x>s.last.end&&s.last.kind==="box");
  const recording=E.finish(race,bike,"回头再来");
  assert.equal(recording.version,3);assert.ok(recording.cm>E.location(s));
  assert.equal(E.verify(recording).x,s.x);
  const pack=R.file([recording,...demos()]);
  assert.deepEqual(R.parse(pack,b=>b),[recording,...demos()]);
});
test("legacy v2: a solo rider can retreat to the start and stop indefinitely",()=>{
  const race=E.race(bike,[],2),s=race.player;
  until(race,1,()=>s.x>6*E.M);
  for(let i=0;i<1100;i++)race.step(2);
  assert.equal(E.location(s),0);assert.equal(s.v,0);assert.equal(s.reason,"");
  assert.ok(E.distance(s)>600);
});
test("the camera follows the rider even when the lead gap triggers the three-second limit",()=>{
  const far=ride(bike,45);
  const race=E.race(bike,[far],3),s=race.player;
  until(race,0,()=>s.outTicks===E.GRACE-1);
  assert.ok(race.front-s.x>E.OUT);assert.equal(s.reason,"");
  assert.equal(race.camera,s.x);assert.equal(race.camera,0);
  race.step(0);assert.equal(s.reason,"out");
  const recorded=E.finish(race,bike,"等红灯");
  assert.equal(E.verify(recorded).reason,"out");
  const brief=E.race(bike,[ride(bike,3.8)],3);
  until(brief,0,()=>brief.player.outTicks>50);
  until(brief,0,()=>!brief.player.outTicks);
  for(let i=0;i<500;i++)brief.step(0);
  assert.equal(brief.player.reason,"");
});
test("a trailing recording is dropped too and its original record remains intact",()=>{
  const stationary=E.race(bike,[],3);
  for(let i=0;i<1500;i++)stationary.step(0);
  const ghost=E.finish(stationary,bike,"没睡醒");
  const race=E.race(bike,[ghost]);
  until(race,0,()=>race.player.t===384);
  until(race,E.JUMP,()=>race.player.t===411);
  until(race,0,()=>race.ghosts[0].s.reason==="out");
  assert.equal(race.active,1);assert.equal(race.player.reason,"");
  assert.equal(ghost.reason,"stop");assert.equal(ghost.ticks,1500);
});
test("visible crate and buoy height distinguish short, medium and full holds at cruising speed",()=>{
  const obs=E.inView(0,112*E.M);
  function clear(index,holdMs){
    const s=E.start(bike);s.v=s.bike.top;s.obstacle=obs[index];
    for(let i=0;i<Math.round(holdMs*.12);i++)E.tick(s,5,true);
    s.x=s.obstacle.x-3*E.M;
    for(let i=0;i<120&&!s.cleared&&!s.misses;i++)E.tick(s,1);
    return s.cleared>0;
  }
  assert.deepEqual([0,2,4].map(k=>obs[k].height),[45,61,84]);
  assert.deepEqual([0,2,4].map(k=>clear(k,250)),[true,false,false]);
  assert.deepEqual([0,2,4].map(k=>clear(k,350)),[true,true,false]);
  assert.deepEqual([0,2,4].map(k=>clear(k,500)),[true,true,true]);
});
