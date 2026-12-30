/* Only runs explicitly chosen for export leave local storage. No GitHub login or write API. */
(function(root) {
  "use strict";
  const E=typeof module!=="undefined" ? require("./engine.js") : root.PelicanEngine;
  const repo="BadFatCat0919/pelican-bicycle", issue=1;
  const web="https://github.com/"+repo, site="https://badfatcat0919.github.io/pelican-bicycle/";
  const api="https://api.github.com/repos/"+repo+"/issues";
  const post=web+"/issues/"+issue;
  const maxBytes=2500000, maxPublic=640000, maxCode=61000;
  const requireThat=(ok,msg="无法识别这份轨迹，请导入 .pelican 文件或完整的回放码。")=>{if(!ok)throw Error(msg)};
  const utf8=new TextEncoder();
  const text=b=>new TextDecoder("utf-8",{fatal:true}).decode(b);
  const metres=cm=>(cm/100).toFixed(2)+" m";
  function id(r){
    // A non-secret fingerprint for deduplication, not a digital signature.
    const str=JSON.stringify([r.course,r.name,r.bike.art,r.bike.scores,r.ticks,r.cm,r.reason,r.keys]);
    let h=2166136261;
    for(let i=0;i<str.length;i++)h=Math.imul(h^str.charCodeAt(i),16777619);
    return (h>>>0).toString(16).padStart(8,"0");
  }
  const safeName=v=>Array.from(String(v).replace(/[\p{C}<>]/gu,"").replace(/\s+/g," ").trim()).slice(0,12).join("")||"路过的鹈鹕";
  function validate(record,inspect){
    E.verify(record);
    const {version,course,seed,name,ticks,cm,reason,keys,map}=record;
    const bike=inspect(record.bike);
    return {version,course,seed,name,bike,ticks,cm,reason,keys,map};
  }
  function unique(runs) {
    const seen=new Set();
    return runs.filter(r=>{const key=id(r);if(seen.has(key))return false;seen.add(key);return true});
  }
  function file(runs) {
    const output=JSON.stringify({format:"pelican-race/1",runs:unique(runs).slice(0,4)});
    requireThat(utf8.encode(output).length<=maxBytes,"比赛包超过容量，请减少同场对手。");
    return output;
  }
  function parse(raw,inspect) {
    requireThat(typeof raw==="string" && raw.length<=maxBytes && utf8.encode(raw).length<=maxBytes,"比赛包超过 2.5 MB。");
    let v;
    try{v=JSON.parse(raw)}catch{throw Error("文件不完整，请重新下载 .pelican 文件。")}
    requireThat(v?.format==="pelican-race/1" && Array.isArray(v.runs) && v.runs.length>=1 && v.runs.length<=4);
    return unique(v.runs.map(r=>validate(r,inspect)));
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
    requireThat(Array.isArray(list) && list.length<=2 && list.every(v=>Array.isArray(v)&&v.length===2&&
      commentId(v[0])&&typeof v[1]==="string"&&/^[a-f0-9]{8}$/.test(v[1])));
    return list;
  }
  // A public post contains exactly one own run plus optional pointers to two PUBLIC comments.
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
  async function request(suffix,limit){
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),12000);
    try{
      const res=await fetch(api+suffix,{credentials:"omit",referrerPolicy:"no-referrer",redirect:"error",
        headers:{Accept:"application/vnd.github+json"},signal:controller.signal});
      if(res.status===403||res.status===429)throw Error("GitHub 暂时限制了匿名读取，稍后刷新或粘贴回放码。");
      if(res.status===404)throw Error("没有找到这条公开记录，可能已被删除。");
      requireThat(res.ok && res.body,"暂时无法读取赛帖。请粘贴回放码，或导入比赛包。");
      return JSON.parse(text(await readLimited(res.body,limit)));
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
  async function lookup(n,inspect) {
    requireThat(commentId(n));
    if(cache.has(n))return cache.get(n);
    const info=metadata(await request("/comments/"+n,150000));
    requireThat(info.cid===n);
    return unpack(info,inspect);
  }
  async function unpack(info,inspect) {
    const {run,refs}=await decode(info.body,inspect);
    const entry={run,refs,cid:info.cid,author:info.author,source:"public"};
    if(cache.size>=60)cache.delete(cache.keys().next().value);
    cache.set(entry.cid,entry);return entry;
  }
  // Load one page per explicit request. Display no unverified scores or global rank.
  async function board(page,inspect) {
    requireThat(Number.isSafeInteger(page)&&page>0&&page<=99999);
    const comments=await request("/"+issue+"/comments?per_page=15&page="+page,2000000);
    requireThat(Array.isArray(comments)&&comments.length<=15);
    const entries=[];let skipped=0;
    for(const c of comments){
      if(typeof c?.body!=="string"||!pattern.test(c.body))continue;
      try{entries.push(await unpack(metadata(c),inspect))}catch{skipped++}
      await new Promise(resolve=>setTimeout(resolve,0));
    }
    return {entries,skipped,more:comments.length===15};
  }
  async function lineup(entry,inspect) {
    const entries=[entry];let skipped=0;
    for(const [n,key] of entry.refs||[]){
      try{
        const other=await lookup(n,inspect);
        if(id(other.run)!==key)throw Error("记录已变更");
        if(!entries.some(e=>id(e.run)===key))entries.push(other);
      }catch{skipped++}
    }
    return {entries,skipped};
  }
  function fromURL(raw) {
    const prefix=post+"#issuecomment-",link=site+"#race=";
    const s=raw.startsWith(prefix)?raw.slice(prefix.length):raw.startsWith(link)?raw.slice(link.length):"";
    return /^\d+$/.test(s)&&commentId(Number(s))?Number(s):null;
  }
  const service={repo,web,site,issue,post,maxBytes,metres,safeName,id,validate,unique,file,parse,code,
    decode,markdown,lookup,board,lineup,fromURL};
  if(typeof module!=="undefined"&&module.exports)module.exports=service;
  else root.PelicanRecords=Object.freeze(service);
})(globalThis);
