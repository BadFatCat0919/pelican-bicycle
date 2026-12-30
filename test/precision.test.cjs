const {test}=require("node:test");
const assert=require("node:assert/strict");
const E=require("../docs/engine.js"), R=require("../docs/records.js");
const {ride,demos}=require("../tools/riders.cjs");
const bike={art:0,scores:[80,86,73,75,74],faults:[]};

function leap({index=0,hold,runUp=3,version=E.RULES,air=1,speed,training=false}){
  const s=E.start(bike,version);
  const obstacle=E.inView(0,140*E.M)[index];
  s.obstacle=obstacle;s.v=s.bike.top;
  for(let k=0;k<hold;k++)E.tick(s,5,true);
  s.x=obstacle.x-Math.round(runUp*E.M);
  if(speed)s.v=speed*E.V;
  const takeoff=s.v;
  let apex=0,slowest=s.v;
  for(let k=0;k<240;k++){
    E.tick(s,air,training);
    if(s.z>apex)apex=s.z;
    slowest=Math.min(slowest,s.v);
    if(!s.z||s.misses)break;
  }
  return {s,apex,takeoff,slowest};
}

test("the camera stays one third in, even while reversing, falling behind and bringing the leader back",()=>{
  assert.equal(E.VIEW,30);
  assert.equal(E.REAR,10);
  const race=E.race(bike,[ride(bike,4.1)],3);
  let trailing=false,reversed=false;
  for(let i=0;i<650;i++){
    race.step(i<145?1:i<325?2:1);
    assert.equal(race.camera,race.player.x);
    trailing ||= race.front-race.camera>E.OUT;
    reversed ||= race.player.v<0;
  }
  assert.ok(trailing&&reversed);
  assert.equal(race.player.outTicks,0);
  assert.equal(race.player.reason,"");
});

test("at identical launch speed higher jumps lose more speed in flight and at landing",()=>{
  const jumps=[24,39,63].map(hold=>leap({hold,speed:10,air:0,training:true}));
  for(const [i,jump] of jumps.entries()){
    assert.equal(jump.takeoff,10*E.V);
    assert.ok(jump.s.v<jump.takeoff);
    assert.equal(jump.s.grade,null);
    if(i){
      assert.ok(jump.apex>jumps[i-1].apex);
      assert.ok(jump.slowest<jumps[i-1].slowest);
      assert.ok(jump.s.v<jumps[i-1].s.v);
    }
  }
  assert.ok(jumps[0].s.v-jumps[2].s.v>.7*E.V);
});

test("two-wheel clearance and peak distinguish Excellent, Good and a wasteful jump",()=>{
  const tight=leap({hold:27}),normal=leap({hold:36}),high=leap({hold:63});
  assert.deepEqual([tight,normal,high].map(r=>r.s.grade?.tier),["excellent","good","high"]);
  assert.ok(tight.s.grade.near<=10*E.CM);
  assert.deepEqual([tight.s.excellent,tight.s.good,normal.s.good,high.s.good],[1,0,1,0]);
  assert.ok(tight.s.v>normal.s.v&&normal.s.v>high.s.v);
  assert.ok(tight.s.grade.saved>0&&normal.s.grade.saved>0&&high.s.grade.saved===0);
  const short=leap({hold:10});
  assert.equal(short.s.misses,1);assert.equal(short.s.grade,null);
  assert.equal(short.s.excellent+short.s.good,0);
});

test("a high arc that grazes a box on the way down cannot earn Excellent",()=>{
  const candidates=Array.from({length:90},(_,i)=>leap({hold:63,runUp:4+i*.04}).s);
  const clip=candidates.find(s=>s.cleared===1&&s.grade?.near<8*E.CM);
  assert.ok(clip);assert.equal(clip.grade.tier,"high");
});

test("only the first forward jump is rewarded, even after jumping back and riding from zero again",()=>{
  const r=E.race(bike,[],3),s=r.player;
  const jump=()=>{
    for(let t=0;t<510;t++)r.step(t>=384&&t<411?5:1);
  };
  jump();
  const firstX=s.x;
  assert.equal(s.grade.tier,"excellent");
  assert.equal(s.grade.saved,Math.floor(s.drag*.5));
  for(let i=0;i<1500&&s.x>0;i++){
    const backwardsJump=s.v<0&&s.x>=27*E.M&&s.x<30*E.M;
    r.step(backwardsJump?6:2);
  }
  assert.equal(s.x,0);assert.equal(s.grade,null);
  jump();
  assert.ok(s.x>27*E.M&&s.x<firstX);
  assert.deepEqual([s.misses,s.cleared,s.excellent,s.good,s.grade],[0,1,1,0,null]);
  const run=E.finish(r,bike,"来回三次");
  const replay=E.verify(run);
  assert.equal(replay.x,s.x);
  assert.equal(replay.excellent,1);
});

test("recorded keys reproduce two live grades, their refunds and positions at every tick",()=>{
  const ride=E.race(bike,[],3),input=t=>(t>=384&&t<411)||(t>=685&&t<705)?5:1;
  for(let t=0;t<900;t++)ride.step(input(t));
  const run=E.finish(ride,bike,"擦边跳"), replay=E.verify(run);
  assert.equal(replay.excellent,1);assert.equal(replay.good,1);
  assert.equal(replay.grade.kind,"gap");assert.equal(replay.grade.tier,"good");
  assert.equal(replay.grade.saved,Math.floor(replay.drag*.25));
  const match=E.race(bike,[run],3),self=match.player,other=match.ghosts[0].s;
  for(let t=0;t<run.ticks;t++){
    match.step(input(t));
    assert.equal(other.x,self.x);assert.equal(other.v,self.v);
    assert.deepEqual(other.grade,self.grade);
  }
  assert.equal(E.distance(self),run.cm);
  assert.equal(other.reason,"stop");assert.equal(self.reason,"");
});

test("each solid obstacle can be skimmed, a gap judges landing, pads and nets give no jump grade",()=>{
  for(const index of [0,2,4]){
    const options=Array.from({length:64},(_,i)=>leap({index,hold:1+i}).s);
    assert.ok(options.some(s=>s.grade?.tier==="excellent"),"skim "+index);
    assert.ok(options.some(s=>s.grade?.tier==="good"),"good "+index);
  }
  const gaps=Array.from({length:50},(_,i)=>leap({index:1,hold:i+1,runUp:2}).s);
  assert.ok(gaps.some(s=>s.grade?.tier==="excellent"));
  assert.ok(gaps.some(s=>s.grade?.tier==="good"));
  assert.ok(gaps.some(s=>s.grade?.tier==="far"));
  for(const index of [3,5]){
    const s=E.start(bike);
    s.obstacle=E.inView(0,140*E.M)[index];s.x=s.obstacle.x-E.M;s.v=s.bike.top;
    for(let i=0;i<60;i++)E.tick(s,1);
    assert.equal(s.grade,null);
  }
});

test("rules 1 to 3 retain their published distances beside a new one-key run",()=>{
  const legacy={format:"pelican-race/2",version:2,course:"southwind-01",seed:733109,
    map:E.mapTo(14127),bikes:[bike],runs:[{name:"旧车",bike:0,ticks:1800,cm:14127,reason:"stop",
      keys:[1,2541,3257,3584,4081,4813,5593,5920,6417,6917,7761,8088,8585,10285,11137,11464,11961,12645,13465,13792,14289]}]};
  const [old]=R.parse(JSON.stringify(legacy),b=>b);
  const v3={version:3,course:E.COURSE,seed:E.SEED,name:"贴边示范",bike,ticks:960,
    cm:6767,reason:"stop",keys:[1,3077,3289,5485,5641],map:E.mapTo(6767)};
  const current=ride(bike,15),all=[current,v3,old,...demos()];
  assert.equal(current.version,4);
  assert.equal(E.verify(v3).excellent,1);
  assert.equal(E.distance(E.verify(old)),14127);
  assert.deepEqual(R.parse(R.file(all),b=>b),all);
  assert.throws(()=>E.verify({...old,version:3}));
  assert.throws(()=>E.verify({...current,version:2}));
});
