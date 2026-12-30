const {test}=require("node:test");
const assert=require("node:assert/strict");
const R=require("../docs/records.js");
const {ride,demos}=require("../tools/riders.cjs");
const [first,second]=demos(), bike={art:0,scores:[80,86,73,75,74],faults:[]};
const myself=ride(bike,60,0,"小鱼");
const checked=b=>b;
test("the race link on a release page can also be pasted into the game",()=>{
  assert.equal(R.fromURL(R.site+"?v=0.2.0#race=8212684967"),8212684967);
  assert.equal(R.fromURL(R.site+"index.html?v=0.2.1#race=123"),123);
  assert.equal(R.fromURL(R.site+"#race=123"),123);
  for(const suffix of ["?v=0.2.1#race=0","garage.html#race=123","?v=bad#race=123",
                       "?v=0.2.1#race=99999999999999999","#race=123&more"]){
    assert.equal(R.fromURL(R.site+suffix),null);
  }
});
test("one portable file can hold three distinct runs, including Chinese nicknames",()=>{
  const file=R.file([myself,first,second,first]);
  assert.deepEqual(R.parse(file,checked),[myself,first,second]);
  assert.throws(()=>R.parse(file.replace("southwind","other"),checked));
  assert.throws(()=>R.parse(file,()=>{throw Error("art mismatch")}));
  assert.throws(()=>R.parse("{bad",checked));
});
test("a public code contains only one run plus two comment IDs and fingerprints",async()=>{
  const refs=[[123,R.id(first)],[456,R.id(second)]];
  const post=await R.markdown(myself,refs);
  const v=await R.decode(post,checked);
  assert.deepEqual(v,{run:myself,refs});
  assert.ok(post.length<2000);assert.ok(!post.includes(first.name));
  await assert.rejects(()=>R.code(myself,[first]));
  await assert.rejects(()=>R.decode("PB1.z.not-a-gzip-stream",checked));
  await assert.rejects(()=>R.decode("PB1.j."+"X".repeat(75000),checked));
  assert.equal(R.fromURL(R.post+"#issuecomment-123"),123);
  assert.equal(R.fromURL(R.post+"0#issuecomment-123"),null);
  assert.equal(R.fromURL("https://example.com/#race=1"),null);
});
test("a third rider can load both public ghosts, but a changed post is skipped",async t=>{
  const mock=async (r,id,refs=[])=>({id,issue_url:"https://api.github.com/repos/"+R.repo+"/issues/"+R.issue,
    user:{login:"pelican-"+id},body:await R.markdown(r,refs)});
  const a=await mock(first,1),b=await mock(second,2,[[1,R.id(first)]]),c=await mock(myself,3,[[2,R.id(second)],[1,"00000000"]]);
  const raw=[a,b,c,{id:10,body:"hello"},{...c,id:11,body:"PB1.z.invalid"}];
  t.mock.method(globalThis,"fetch",async(url,opts)=>{
    assert.equal(opts.credentials,"omit");
    if(url.endsWith("comments/2"))return Response.json(b);
    assert.ok(url.endsWith("/issues/1/comments?per_page=15&page=1"));
    return Response.json(raw);
  });
  const e=await R.lookup(2,checked);assert.deepEqual(e.run,second);
  const board=await R.board(1,checked);
  assert.equal(board.skipped,1);
  assert.deepEqual(board.entries.map(e=>e.run.name),[first.name,second.name,myself.name]);
  const result=await R.lineup(board.entries[1],checked);
  assert.equal(result.skipped,0);
  assert.deepEqual(result.entries.map(e=>e.run),[second,first]);
  const changed=await R.lineup(board.entries[2],checked);
  assert.deepEqual(changed.entries.map(e=>e.run),[myself,second,first]);assert.equal(changed.skipped,1);
});
test("the receiver refuses a multi-megabyte expansion before parsing",async()=>{
  const raw=new Uint8Array(4000000);
  const packed=await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer();
  await assert.rejects(()=>R.decode("PB1.z."+Buffer.from(packed).toString("base64url"),checked),/过大/);
});
