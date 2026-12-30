/* Only runs explicitly chosen for export leave local storage. No GitHub login or write API. */
(function(root) {
  "use strict";
  const E=typeof module!=="undefined" ? require("./engine.js") : root.PelicanEngine;
  const repo="BadFatCat0919/pelican-bicycle", issue=1;
  const web="https://github.com/"+repo, site="https://badfatcat0919.github.io/pelican-bicycle/";
  const api="https://api.github.com/repos/"+repo+"/issues";
  const post=web+"/issues/"+issue;
  const maxBytes=64*1024*1024, maxPublic=640000, maxCode=61000;
  const requireThat=(ok,msg="无法识别这份轨迹，请导入 .pelican 文件或完整的回放码。")=>{if(!ok)throw Error(msg)};
  const utf8=new TextEncoder();
  const text=b=>new TextDecoder("utf-8",{fatal:true}).decode(b);
  const metres=cm=>(cm/100).toFixed(2)+" m";
  function id(r){
    // A non-secret fingerprint for deduplication, not a digital signature.
    const str=JSON.stringify([r.course,r.name,r.bike.art,r.bike.scores,r.ticks,r.cm,r.reason,r.keys])+(r.uid||"");
    let h=2166136261;
    for(let i=0;i<str.length;i++)h=Math.imul(h^str.charCodeAt(i),16777619);
    return (h>>>0).toString(16).padStart(8,"0");
  }
  const safeName=v=>Array.from(String(v).replace(/[\p{C}<>]/gu,"").replace(/\s+/g," ").trim()).slice(0,12).join("")||"路过的鹈鹕";
  function validate(record,inspect){
    E.verify(record);
    const {version,course,seed,name,ticks,cm,reason,keys,map}=record;
    const bike=inspect(record.bike);
    if(record.uid!==undefined)requireThat(typeof record.uid==="string"&&/^[a-f0-9]{24}$/.test(record.uid));
    return {version,course,seed,name,bike,ticks,cm,reason,keys,map,...(record.uid?{uid:record.uid}:{})};
  }
  function unique(runs) {
    const seen=new Set();
    return runs.filter(r=>{const key=r.uid||id(r);if(seen.has(key))return false;seen.add(key);return true});
  }
  // Local race packs are flat. Share the course and identical bike payloads once.
  function file(runs,participants=[]) {
    const group=unique(runs);
    requireThat(group.length,"没有可导出的轨迹。");
    // Public pointers travel alongside the corresponding visible runs. Private
    // recordings have no pointers and their content never enters a new post.
    const published=new Map();
    for(const e of participants)if(commentId(e.cid))published.set(e.run,e);
    const included=new Map();
    for(const r of group){
      const e=published.get(r);
      if(e)included.set(e.cid,id(r));
    }
    const bikes=[],catalog=new Map(),rows=[];
    let map=[],size=0;
    for(const r of group){
      const {name,bike,ticks,cm,reason,keys}=r;
      const desc=JSON.stringify(bike);
      if(!catalog.has(desc)){
        catalog.set(desc,bikes.length);bikes.push(bike);
        size+=utf8.encode(desc).length;
      }
      if(r.map.length>map.length)map=r.map;
      const row={name,bike:catalog.get(desc),ticks,cm,reason,keys};
      if(r.version!==E.RULES)row.version=r.version;
      if(r.uid)row.uid=r.uid;
      const e=published.get(r);
      if(e){
        row.post=[e.cid,id(r)];
        const parents=(e.refs||[]).filter(([n,k])=>n<e.cid&&included.get(n)===k).map(([n])=>n);
        if(parents.length)row.parents=parents;
      }
      size+=utf8.encode(JSON.stringify(row)).length;
      requireThat(size<maxBytes,"比赛包过大，请选择仅下载本人的轨迹。");
      rows.push(row);
    }
    const output=JSON.stringify({format:"pelican-race/2",version:E.RULES,course:E.COURSE,seed:E.SEED,map,bikes,runs:rows});
    requireThat(utf8.encode(output).length<=maxBytes,"比赛包超过 64 MiB。");
    return output;
  }
  function unpackFile(raw){
    requireThat(typeof raw==="string" && raw.length<=maxBytes && utf8.encode(raw).length<=maxBytes,"比赛包超过 64 MiB。");
    let v;
    try{v=JSON.parse(raw)}catch{throw Error("文件不完整，请重新下载 .pelican 文件。")}
    requireThat(Array.isArray(v?.runs) && v.runs.length>0);
    if(v.format==="pelican-race/1")return {rows:v.runs,expand:r=>r};
    const {version,course,seed,map,bikes}=v;
    requireThat(v.format==="pelican-race/2"&&Array.isArray(map)&&map.length<2500&&Array.isArray(bikes));
    requireThat((version===1||version===E.RULES)&&course===E.COURSE&&seed===E.SEED,"比赛包的赛道与本期不一致。");
    let longest=0;
    for(const r of v.runs){
      requireThat(r && Number.isSafeInteger(r.cm)&&r.cm>=0&&r.cm<=E.maxTicks*12);
      longest=Math.max(r.cm,longest);
    }
    const road=E.mapTo(longest);
    requireThat(road.length===map.length && road.every((o,i)=>Array.isArray(map[i])&&map[i].length===4&&
      o.every((f,j)=>f===map[i][j])),"比赛包内的地图与本期统一赛道不符。");
    const expand=r=>{
      requireThat(Number.isSafeInteger(r.bike)&&r.bike>=0&&r.bike<bikes.length);
      let n=0;while(n<map.length && map[n][0]<=r.cm+3600)n++;
      return {...r,version:r.version??version,course,seed,bike:bikes[r.bike],map:map.slice(0,n)};
    };
    return {rows:v.runs,expand,posts:true};
  }
  function parse(raw,inspect) {
    const {rows,expand}=unpackFile(raw);
    return unique(rows.map(row=>validate(expand(row),inspect)));
  }
  const yieldToUI=()=>new Promise(resolve=>setTimeout(resolve,0));
  async function parsePack(raw,inspect,progress=()=>{}){
    const {rows,expand,posts}=unpackFile(raw),result=[],seen=new Set(),links=new Map();
    let t=performance.now();
    for(const [index,row] of rows.entries()){
      const run=validate(expand(row),inspect),key=run.uid||id(run);
      if(!seen.has(key)){
        seen.add(key);
        const entry={run};
        if(posts&&row.post!==undefined){
          const [[n,hash]]=refs([row.post]);
          requireThat(hash===id(run)&&!links.has(n),"比赛包内的公开引用与骑手不符。");
          const parents=row.parents??[];
          requireThat(Array.isArray(parents)&&parents.length<=rows.length&&
            parents.every(p=>commentId(p)&&p<n),"比赛包的比赛引用错误。");
          links.set(n,hash);entry.cid=n;entry.refs=parents;
        }
        result.push(entry);
      }
      if(performance.now()-t>18){
        progress(index+1,rows.length);
        await yieldToUI();t=performance.now();
      }
    }
    // The file does not establish authorship. Only GitHub can do that. Never
    // import hidden parent IDs or request remote data just by opening a file.
    for(const e of result)if(e.cid){
      e.refs=Array.from(new Set(e.refs)).filter(n=>links.has(n)).map(n=>[n,links.get(n)]);
    }
    return result;
  }
  async function parseAsync(...args){
    return (await parsePack(...args)).map(e=>e.run);
  }
  async function readLimited(stream,max) {
    const reader=stream.getReader(),chunks=[];let size=0;
    try{
      while(true){
        const {done,value}=await reader.read();
        if(done)break;
        size+=value.byteLength;
        if(size>max){await reader.cancel();throw Error("记录过大，已停止读取。")}
        chunks.push(value);
      }
      const out=new Uint8Array(size);let offset=0;
      for(const chunk of chunks){out.set(chunk,offset);offset+=chunk.length}
      return out;
    }finally{reader.releaseLock()}
  }
  const commentId=n=>Number.isSafeInteger(n)&&n>0;
  function refs(list) {
    requireThat(Array.isArray(list) && list.every(v=>Array.isArray(v)&&v.length===2&&
      commentId(v[0])&&typeof v[1]==="string"&&/^[a-f0-9]{8}$/.test(v[1])));
    return list;
  }
  // A public post contains exactly one own run plus pointers to PUBLIC roots.
  async function code(run,publicRefs=[]) {
    let bytes=utf8.encode(JSON.stringify([run,refs(publicRefs)]));
    requireThat(bytes.length<=maxPublic,"这局较长，请下载比赛包直接分享。");
    const gzip=typeof CompressionStream!=="undefined";
    if(gzip)bytes=await readLimited(new Blob([bytes]).stream().pipeThrough(new CompressionStream("gzip")),maxPublic);
    requireThat(bytes.length<=45000,"这份回放超过评论长度，请改用比赛包。");
    let s="";
    for(const b of bytes)s+=String.fromCharCode(b);
    return "PB1."+(gzip?"z":"j")+"."+btoa(s).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,"");
  }
  const pattern=/\bPB1\.[zj]\.[A-Za-z0-9_-]+/;
  async function decode(value,inspect) {
    requireThat(typeof value==="string"&&value.length<=70000);
    const encoded=value.match(pattern)?.[0];
    requireThat(encoded&&encoded.length<=maxCode);
    let [_,format,payload]=encoded.split(".");
    try{
      const base64=payload.replace(/-/g,"+").replace(/_/g,"/");
      let bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
      if(format==="z"){
        requireThat(typeof DecompressionStream!=="undefined","请使用支持解压缩的新版浏览器。");
        bytes=await readLimited(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip")),maxPublic);
      }
      const data=JSON.parse(text(bytes));
      requireThat(Array.isArray(data)&&data.length===2);
      return {run:validate(data[0],inspect),refs:refs(data[1])};
    }catch(error){
      if(error?.message && /[\u4e00-\u9fa5]/.test(error.message))throw error;
      throw Error("回放码解码失败，请确认复制了完整的一行。");
    }
  }
  async function markdown(run,publicRefs) {
    const encoded=await code(run,publicRefs);
    const name=run.name.replace(/[^\p{L}\p{N} \-]/gu,"").trim()||"鹈鹕骑手";
    return ["🏁 **南风栈桥 01** · "+name+" · **"+metres(run.cm)+"** · "+(run.ticks/E.HZ).toFixed(2)+" s",
      "", "[同场竞速]("+site+"#board) · 大家从 0 米同时发车，按最远距离排名。","",
      "我同意在本游戏、回放与比赛包中展示和转发这次提交的整车图案与记录。","",
      "<details><summary>回放码 · 可复制到游戏中导入</summary>","","~~~text",encoded,"~~~","","</details>"].join("\n");
  }
  async function request(suffix,limit,headers){
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),12000);
    try{
      const res=await fetch(api+suffix,{credentials:"omit",referrerPolicy:"no-referrer",redirect:"error",
        headers:{Accept:"application/vnd.github+json"},signal:controller.signal});
      if(res.status===403||res.status===429)throw Error("GitHub 暂时限制了匿名读取，稍后刷新或粘贴回放码。");
      if(res.status===404)throw Error("没有找到这条公开记录，可能已被删除。");
      requireThat(res.ok && res.body,"暂时无法读取赛帖。请粘贴回放码，或导入比赛包。");
      headers?.(res);return JSON.parse(text(await readLimited(res.body,limit)));
    }catch(e){
      if(/[\u4e00-\u9fa5]/.test(e.message))throw e;
      throw Error("未能连接 GitHub。仍可本地骑行、导入文件或粘贴回放码。");
    }finally{clearTimeout(timer)}
  }
  function metadata(c){
    requireThat(c?.issue_url===api+"/"+issue && commentId(c.id) && typeof c.body==="string" &&
      typeof c.user?.login==="string" && pattern.test(c.body),"该评论不是本期参赛记录。");
    return {cid:c.id,author:c.user.login,body:c.body};
  }
  const cache=new Map();
  const unavailable=e=>/限制了匿名|未能连接|暂时无法读取/.test(e.message);
  // The two project-owned recordings also ship offline. No player post is embedded.
  function examples(inspect){
    if(!root.PelicanDemos)return [];
    const ids=[8212681910,8212684967];
    return root.PelicanDemos.map((r,i)=>({
      cid:ids[i],author:"BadFatCat0919",run:validate(r,inspect),source:"public",offline:true,
      refs:i===1?[[ids[0],id(root.PelicanDemos[0])]]:[]
    }));
  }
  async function lookup(n,inspect) {
    requireThat(commentId(n));
    if(cache.has(n))return cache.get(n);
    try{
      const info=rawComments.get(n)||metadata(await request("/comments/"+n,150000));
      requireThat(info.cid===n);
      return unpack(info,inspect);
    }catch(e){
      if(unavailable(e)){
        const demo=examples(inspect).find(item=>item.cid===n);
        if(demo){cache.set(n,demo);return demo}
      }
      throw e;
    }
  }
  async function unpack(info,inspect) {
    const {run,refs}=await decode(info.body,inspect);
    const entry={run,refs,cid:info.cid,author:info.author,source:"public"};
    if(cache.size>=250)cache.delete(cache.keys().next().value);
    cache.set(entry.cid,entry);return entry;
  }
  // Load one page per explicit request. Display no unverified scores or global rank.
  async function board(page,inspect) {
    requireThat(Number.isSafeInteger(page)&&page>0&&page<=99999);
    if(page===1){rawComments.clear();ranges.clear();cache.clear()}
    let comments;
    try{comments=await request("/"+issue+"/comments?per_page=15&page="+page,2000000)}
    catch(e){
      if(page===1 && unavailable(e) && root.PelicanDemos){
        const entries=examples(inspect);
        for(const row of entries)cache.set(row.cid,row);
        return {entries,skipped:0,more:false,warning:e.message};
      }
      throw e;
    }
    requireThat(Array.isArray(comments)&&comments.length<=15);
    const entries=[];let skipped=0;
    for(const c of comments){
      if(typeof c?.body!=="string"||!pattern.test(c.body))continue;
      try{const info=metadata(c);rawComments.set(info.cid,info);entries.push(await unpack(info,inspect))}catch{skipped++}
      await new Promise(resolve=>setTimeout(resolve,0));
    }
    return {entries,skipped,more:comments.length===15};
  }
  // Only the newest public roots need to travel with a new run. Following a long
  // line of riders costs one comment reference per submission, not a nested archive.
  function roots(entries){
    const publicRows=entries.filter(e=>commentId(e.cid));
    const covered=new Map();
    for(const e of publicRows)for(const [n,key] of e.refs||[]){
      if(n<e.cid)covered.set(n,key);
    }
    const output=new Map();
    for(const e of publicRows){
      const key=id(e.run);
      if(covered.get(e.cid)!==key)output.set(e.cid,key);
    }
    return [...output];
  }
  // Fetch older comments by page for long heats instead of spending one API call
  // per rider. A lone remote link uses the single-comment endpoint first.
  const rawComments=new Map(),ranges=new Map();
  async function pageOfComments(page){
    let last=0;
    const rows=await request("/"+issue+"/comments?per_page=100&page="+page,8500000,res=>{
      const links=res.headers.get("Link")||"";
      const link=links.split(",").find(v=>v.includes('rel="last"'));
      last=Number(link?.match(/[?&]page=(\d+)/)?.[1])||0;
    });
    requireThat(Array.isArray(rows)&&rows.length<=100);
    for(const row of rows){
      try{const info=metadata(row);rawComments.set(info.cid,info)}catch{}
    }
    const range={first:rows[0]?.id||Infinity,last:rows.at(-1)?.id||0,
      final:last||(rows.length<100?page:0)};
    ranges.set(page,range);return range;
  }
  async function lookupBatch(n,inspect){
    if(cache.has(n)||rawComments.has(n))return lookup(n,inspect);
    for(const bounds of ranges.values())if(n>=bounds.first && n<=bounds.last)return lookup(n,inspect);
    let lo=1,hi=0;
    const head=ranges.get(1)||await pageOfComments(1);
    if(head.final)hi=head.final;
    if(n>head.last)lo=2;
    while(!rawComments.has(n)&&(!hi||lo<=hi)){
      const page=hi ? Math.floor((lo+hi)/2) : lo;
      const range=ranges.get(page)||await pageOfComments(page);
      if(n<range.first)hi=page-1;
      else if(n>range.last){lo=page+1;if(range.final)hi=range.final}
      else break;
      if(page===1&&n<range.first)break;
      if(!range.last||!hi&&lo===1)break;
    }
    return lookup(n,inspect);
  }
  async function lineup(entry,inspect,options={}) {
    const entries=[entry],loaded=new Map([[entry.cid,id(entry.run)]]);
    let skipped=0,misses=0,frame=performance.now();
    for(let cursor=0;cursor<entries.length;cursor++){
      const row=entries[cursor];
      for(const [n,key] of row.refs||[]){
        if(options.cancelled?.())throw Error("已停止加载比赛。");
        if(n>=row.cid){skipped++;continue}
        if(loaded.has(n)){if(loaded.get(n)!==key)skipped++;continue}
        try{
          const batch=!cache.has(n)&&!rawComments.has(n)&&++misses>2;
          const other=await (options.resolve||(batch?lookupBatch:lookup))(n,inspect);
          if(other.cid!==n||id(other.run)!==key){skipped++;continue}
          entries.push(other);loaded.set(n,key);
        }catch(err){
          // Never call a rate-limited or interrupted load complete.
          if(unavailable(err))throw err;
          skipped++;
        }
        if(performance.now()-frame>20){
          options.progress?.(entries.length);await yieldToUI();frame=performance.now();
        }
      }
    }
    return {entries,skipped};
  }
  function fromURL(raw) {
    const prefix=post+"#issuecomment-";
    const match=raw.startsWith(prefix)?raw.slice(prefix.length).match(/^(\d+)$/):
      raw.startsWith(site)?raw.slice(site.length).match(/^(?:index\.html)?(?:\?v=\d+\.\d+\.\d+)?#race=(\d+)$/):null;
    const n=Number(match?.[1]);
    return commentId(n)?n:null;
  }
  const service={repo,web,site,issue,post,maxBytes,metres,safeName,id,validate,unique,file,parse,parseAsync,parsePack,roots,code,
    decode,markdown,lookup,board,lineup,fromURL};
  if(typeof module!=="undefined"&&module.exports)module.exports=service;
  else root.PelicanRecords=Object.freeze(service);
})(globalThis);
