/* A saved heat is a flat participant list, independent from the player's car.
   Use IndexedDB for larger fields so switching to the garage does not empty them. */
(() => {
  "use strict";
  const B=window.PelicanVehicles,R=window.PelicanRecords;
  let version=0,db=null;
  function database() {
    if(!db)db=new Promise((resolve,reject)=>{
      const result=indexedDB.open("pelican-southwind-1",1);
      result.onupgradeneeded=()=>result.result.createObjectStore("heats");
      result.onerror=()=>reject(result.error);
      result.onsuccess=()=>resolve(result.result);
    });
    return db;
  }
  async function archive(write,content) {
    const db=await database();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction("heats",write?"readwrite":"readonly");
      const store=tx.objectStore("heats");
      const op=write?store.put(content,"active"):store.get("active");
      tx.oncomplete=()=>resolve(op.result);tx.onabort=()=>reject(tx.error);
    });
  }
  async function save(group) {
    const current=++version;
    const participants=group.map(e=>({run:e.run,cid:e.cid,refs:e.cid?e.refs:undefined,author:e.author}));
    if(participants.length<=25 && B.store.set("lineup",participants))return true;
    try{
      await archive(true,participants);
      return current!==version||B.store.set("lineup","indexed");
    }catch{return current!==version||B.store.set("lineup",participants)}
  }
  async function load(progress){
    const saved=B.store.get("lineup");
    const participants=saved==="indexed"?await archive(false):saved;
    if(!Array.isArray(participants))return null;
    const list=[];let t=performance.now();
    for(const e of participants){
      list.push({...e,run:R.validate(e.run,B.verify)});
      if(performance.now()-t>18){
        progress(list.length,participants.length);
        await new Promise(resolve=>setTimeout(resolve,0));t=performance.now();
      }
    }
    return list;
  }
  window.PelicanHeat={save,load};
})();
