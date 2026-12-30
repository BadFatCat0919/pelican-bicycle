const {test}=require("node:test");
const assert=require("node:assert/strict");
const R=require("../docs/records.js"),E=require("../docs/engine.js");
const {demos}=require("../tools/riders.cjs");
const samples=demos();
const participant=i=>({...samples[i%2],name:"对手 "+i,uid:i.toString(16).padStart(24,"0")});
const inspect=b=>b;
test("10,000 successive entrants can be found iteratively with one parent each",async()=>{
  const rows=new Map();
  for(let i=1;i<=10000;i++){
    const prev=rows.get(i-1);
    rows.set(i,{cid:i,run:participant(i),refs:prev?[[prev.cid,R.id(prev.run)]]:[]});
  }
  const result=await R.lineup(rows.get(10000),inspect,{resolve:async id=>rows.get(id)});
  assert.equal(result.entries.length,10000);assert.equal(result.skipped,0);
  assert.equal(result.entries.at(-1).cid,1);
  const refs=R.roots(result.entries);
  assert.deepEqual(refs,[[10000,R.id(rows.get(10000).run)]]);
  const post=await R.code(participant(10001),refs);
  assert.ok(post.length<1300);
  assert.deepEqual((await R.decode(post,inspect)).refs,refs);
});
test("same comment reached by two branches is a single rival; forward and cyclic references are skipped",async()=>{
  const a=participant(1), b=participant(2), c=participant(3), d=participant(4);
  const map=[null,{cid:1,run:a,refs:[[4,R.id(d)]]},{cid:2,run:b,refs:[[1,R.id(a)]]},
    {cid:3,run:c,refs:[[1,R.id(a)]]},{cid:4,run:d,refs:[[2,R.id(b)],[3,R.id(c)]]}];
  const result=await R.lineup(map[4],inspect,{resolve:async id=>map[id]});
  assert.deepEqual(result.entries.map(e=>e.cid),[4,2,3,1]);assert.equal(result.skipped,1);
  assert.deepEqual(R.roots(result.entries),[[4,R.id(d)]]);
});
test("all 1,000 riders start at zero, see identical hazards, and never affect the player",()=>{
  const field=Array.from({length:1000},(_,i)=>participant(i+1));
  const race=E.race(samples[0].bike,field),alone=E.race(samples[0].bike);
  assert.equal(race.ghosts.filter(g=>g.lane===-1).length,500);
  assert.equal(race.ghosts.filter(g=>g.lane===1).length,500);
  for(const {s} of race.ghosts){
    assert.deepEqual([s.t,s.v,s.x],[0,0,0]);
    assert.deepEqual(s.obstacle,race.player.obstacle);
  }
  for(let i=0;i<380;i++){race.step(i>=300?5:1);alone.step(i>=300?5:1)}
  assert.deepEqual(race.player,alone.player);
  assert.ok(race.ghosts.every(g=>g.s.t===race.player.t));
});
test("one map, two vehicles, and 1,001 replays survive an offline round trip",async()=>{
  const entries=Array.from({length:1001},(_,i)=>participant(i+1));
  const file=R.file(entries);
  const v=JSON.parse(file);
  assert.equal(v.runs.length,1001);assert.equal(v.bikes.length,2);
  assert.ok(v.runs.every(r=>!r.map));
  assert.ok(file.length<JSON.stringify(entries).length/2);
  const restored=await R.parseAsync(file,inspect);
  assert.equal(restored.length,1001);
  assert.deepEqual(restored.at(-1),entries.at(-1));assert.deepEqual(restored[0],entries[0]);
  v.map[0][0]+=1;assert.throws(()=>R.parse(JSON.stringify(v),inspect),/地图/);
  assert.deepEqual(R.parse(JSON.stringify({format:"pelican-race/1",runs:samples}),inspect),samples);
});
test("a downloaded heat preserves public links across offline rounds without publishing private riders",async t=>{
  t.mock.method(globalThis,"fetch",()=>{throw Error("a file must never request public data")});
  const a=participant(1),b=participant(2),c=participant(3),d=participant(4),privateRun=participant(5);
  const publicA={cid:800,run:a,refs:[]},publicB={cid:900,run:b,refs:[[800,R.id(a)]]};
  const pack=R.file([b,a,privateRun],[publicB,publicA,{run:privateRun}]);
  const participants=await R.parsePack(pack,inspect);
  assert.deepEqual(participants,[publicB,publicA,{run:privateRun}]);
  const repost=await R.parsePack(R.file([c,...participants.map(e=>e.run)],participants),inspect);
  assert.deepEqual(repost.map(e=>e.run),[c,b,a,privateRun]);
  const md=await R.markdown(d,R.roots(repost));
  const decoded=await R.decode(md,inspect);
  assert.deepEqual(decoded,{run:d,refs:[[900,R.id(b)]]});
  const next=await R.lineup({...decoded,cid:1000},inspect,
    {resolve:async n=>new Map([[800,publicA],[900,publicB]]).get(n)});
  assert.deepEqual(next.entries.map(e=>e.run),[d,b,a]);
  assert.equal(globalThis.fetch.mock.callCount(),0);
  const wrong=JSON.parse(pack);wrong.runs[0].post[1]="deadbeef";
  await assert.rejects(()=>R.parsePack(JSON.stringify(wrong),inspect),/引用/);
  const hidden=JSON.parse(pack);hidden.runs[0].parents.push(10);
  assert.deepEqual(await R.parsePack(JSON.stringify(hidden),inspect),participants);
});
test("deep GitHub histories use pages of 100, not a request for every author",async t=>{
  const count=320,list=[];
  for(let i=1;i<=count;i++){
    const run=participant(i);
    const refs=i>1?[[i-1,R.id(participant(i-1))]]:[];
    list.push({id:i,issue_url:"https://api.github.com/repos/"+R.repo+"/issues/1",body:await R.code(run,refs),user:{login:"r"+i}});
  }
  let requests=0;
  t.mock.method(globalThis,"fetch",async url=>{
    requests++;
    const n=new URL(url).searchParams.get("page");
    if(n)return Response.json(list.slice((n-1)*100,n*100),{headers:{Link:'<https://api.github.com/repos/'+R.repo+'/issues/1/comments?per_page=100&page=4>; rel="last"'}});
    return Response.json(list[Number(url.split("/").at(-1))-1]);
  });
  const newest=await R.lookup(count,inspect);
  const result=await R.lineup(newest,inspect);
  assert.equal(result.skipped,0);
  assert.equal(result.entries.length,count);
  assert.ok(requests<=7,String(requests));
});
