// Optional end-to-end checks. Install Playwright and a Chromium browser in your development environment.
const {chromium}=require("playwright");
const assert=require("node:assert/strict");
const {once}=require("node:events");
const fs=require("node:fs"),path=require("node:path");
const R=require("../docs/records.js"), E=require("../docs/engine.js");
const serve=require("./serve.cjs");
const {demos}=require("./riders.cjs");
const render=process.env.PELICAN_SCREENSHOTS;
const width=1440,height=810;
async function main() {
  const server=serve().listen(0,"127.0.0.1");await once(server,"listening");
  const site="http://127.0.0.1:"+server.address().port+"/";
  let browser;
  try{
    browser=await chromium.launch({headless:true,channel:process.env.PELICAN_CHANNEL||undefined});
    const errors=[];
    const newPage=async()=>{
      const p=await browser.newPage({viewport:{width,height}});
      p.setDefaultTimeout(11000);
      p.on("pageerror",error=>errors.push(error.message));
      p.on("console",m=>{if(m.type()==="error"&&!m.text().includes("favicon"))errors.push(m.location().url+" "+m.text().slice(0,150))});
      return p;
    };
    const snap=async(p,file)=>{
      if(render)await p.screenshot({path:path.join(render,file+".png"),fullPage:true});
      if(render&&["home","two","excellent"].includes(file)){
        const out={home:"preview",two:"lights",excellent:"race"}[file];
        await p.screenshot({path:path.join(render,out+".jpg"),quality:88});
      }
    };
    const p=await newPage();
    await p.clock.install({time:new Date("2026-01-01T01:00:00Z")});
    await p.clock.pauseAt(new Date("2026-01-01T01:00:02Z"));
    const advance=async(n)=>{
      for(let left=n;left>0;left-=100)await p.clock.fastForward(Math.min(100,left));
    };
    const click=(page,id)=>page.locator("#"+id).click();
    const phase=page=>page.locator("body").getAttribute("data-phase");
    await p.goto(site);
    assert.equal(await p.locator("#total").innerText(),"2 名");
    await snap(p,"home");
    await click(p,"rename");
    await p.locator("#panel input").fill("飞行小队");
    await p.locator("#panel input").press("Enter");
    assert.equal(await phase(p),"ready","saving a nickname must not start a race");
    await click(p,"start");
    await advance(500);
    assert.equal(await phase(p),"intro");await snap(p,"intro");
    await advance(1400);
    assert.equal(await phase(p),"count");
    assert.equal(await p.locator("#distance").textContent(),"0.0");
    await snap(p,"count");
    assert.equal(await p.locator("#count").getAttribute("data-signal"),"3");
    await advance(800);await snap(p,"two");
    assert.equal(await p.locator("#count").getAttribute("data-signal"),"2");
    await advance(800);
    assert.equal(await p.locator("#count").getAttribute("data-signal"),"1");
    await advance(600);await snap(p,"go");
    assert.equal(await p.locator("#count").getAttribute("data-signal"),"go");
    await advance(2510);
    assert.equal(await phase(p),"race");
    const metres=async()=>Number(await p.locator("#distance").textContent());
    assert.ok(await metres()>11 && await metres()<15);
    await snap(p,"approach");
    // Measure the three outlines on the real canvas, including the outer
    // lanes. Identical physics alone would not catch a squashed drawing.
    const outlines=await p.evaluate(()=>{
      const canvas=document.getElementById("scene"),w=canvas.width,h=canvas.height;
      const pixels=canvas.getContext("2d").getImageData(0,0,w,h).data;
      return [307,477,647].map(ground=>{
        const ys=[],xs=[];
        for(let y=Math.floor((ground-42)*h/720);y<(ground+5)*h/720;y++){
          for(let x=Math.floor(w*.61);x<w*.81;x++){
            const i=4*(y*w+x);
            if(pixels[i]<90&&pixels[i+1]<130){ys.push(y);xs.push(x)}
          }
        }
        return {w:Math.max(...xs)-Math.min(...xs),h:Math.max(...ys)-Math.min(...ys),y:Math.max(...ys)};
      });
    });
    const [top,middle,bottom]=outlines;
    assert.ok(middle.h>20&&middle.w>42,JSON.stringify(outlines));
    for(const rect of [top,bottom]){
      assert.ok(Math.abs(rect.w-middle.w)<3&&Math.abs(rect.h-middle.h)<3,JSON.stringify(outlines));
    }
    assert.ok(Math.abs((middle.y-top.y)-(bottom.y-middle.y))<3);
    console.log("PASS equal lane spacing and identical crate dimensions",outlines);
    const charge=async()=>Number(await p.locator("#charge").getAttribute("aria-valuenow"));
    assert.ok(await p.locator("#speed").isVisible()&&await p.locator("#charge").isVisible());
    assert.equal(await charge(),0);
    await p.keyboard.down("Space");
    await advance(300);await snap(p,"partial");
    assert.ok(await charge()>45&&await charge()<65);
    await advance(450);await snap(p,"charge");
    assert.equal(await charge(),100);
    assert.ok(await metres()>18 && await metres()<22);
    const preJump=Number(await p.locator("#speed").textContent());
    await p.keyboard.up("Space");
    await advance(360);
    assert.equal(await charge(),0);
    assert.ok(Number(await p.locator("#speed").textContent())<preJump-2);
    await snap(p,"jump");

    await p.keyboard.press("p");
    const atPause=await metres();await advance(800);
    assert.equal(await metres(),atPause);
    assert.equal(await phase(p),"pause");
    await p.keyboard.press("p");
    await advance(1300);assert.ok(await metres()>30);
    await snap(p,"too-high");
    assert.equal(await p.locator("#grade").getAttribute("data-tier"),"high");
    assert.match(await p.locator("#grade-detail").innerText(),/损速/);
    await click(p,"stop");
    assert.equal(await phase(p),"end");
    await snap(p,"result");
    await click(p,"share");
    const waiting=p.waitForEvent("download");
    await p.getByRole("button",{name:/下载 3 人比赛包/}).click();
    const artifact=await waiting,raw=fs.readFileSync(await artifact.path(),"utf8");
    const runs=R.parse(raw,b=>b);assert.equal(runs.length,3);assert.equal(runs[0].name,"飞行小队");
    assert.equal(runs[0].version,4);
    assert.deepEqual(runs[0].keys.map(n=>n%8),[4,0]);
    await p.locator('#panel input[type="checkbox"]').check();await p.locator("#panel .accent").click();
    const post=await p.locator("#panel textarea").inputValue();
    const decoded=await R.decode(post,b=>b);
    assert.deepEqual(decoded.run,runs[0]);assert.equal(decoded.refs.length,0);
    await click(p,"close");await click(p,"back-home");
    await click(p,"history");assert.match(await p.locator("#panel").innerText(),/飞行小队/);
    await click(p,"close");await p.keyboard.press("r");
    await advance(200);assert.equal(await p.locator("#distance").textContent(),"0.0");
    await advance(600);await p.keyboard.press("p");await click(p,"quit");
    await click(p,"practice");
    await advance(7580);
    assert.equal(await phase(p),"race");
    assert.ok(await metres()>22 && await metres()<24);
    await advance(240);
    assert.ok(await p.locator("#returning").isVisible());
    assert.ok(await metres()<22);
    const midway=await metres();await snap(p,"rewind");
    await p.keyboard.press("p");await advance(1000);
    assert.equal(await metres(),midway);
    await p.keyboard.press("p");
    await p.keyboard.down("Space");await advance(115);
    assert.ok(await charge()>10&&await p.locator("#returning").isVisible());
    await snap(p,"early-hold");
    await p.keyboard.up("Space");await advance(125);
    assert.equal(await charge(),0);
    assert.ok(await metres()>16&&await metres()<16.5);
    assert.ok(await p.locator("#returning").isHidden());
    await advance(335);
    assert.ok(await metres()>18&&await metres()<20);
    await p.keyboard.down("Space");await advance(250);
    await snap(p,"retry-charge");
    await p.keyboard.up("Space");await advance(800);
    assert.ok((await metres())>27,"distance after the retry "+(await metres()));
    assert.ok(["excellent","good"].includes(await p.locator("#grade").getAttribute("data-tier")));
    await snap(p,"retry-land");
    await click(p,"stop");
    assert.match(await p.locator("#summary").innerText(),/越障 1 次 · 失误 1 次/);
    await click(p,"back-home");
    assert.equal(await p.locator("#total").innerText(),"2 名");
    await click(p,"start");await advance(9900);
    assert.equal(await phase(p),"race");
    assert.ok(await p.locator("#offscreen").isVisible());
    assert.ok(Number(await p.locator("#behind").innerText())>15);
    // The player's frame remains at one third during an automatic retry.
    const riderX=await p.evaluate(()=>{
      const canvas=document.getElementById("scene"),w=canvas.width,h=canvas.height;
      const pixels=canvas.getContext("2d").getImageData(0,0,w,h).data;
      const xs=[];
      for(let y=Math.floor(.5*h);y<.665*h;y++)for(let x=0;x<w;x++){
        const i=4*(y*w+x);
        if(pixels[i]===23&&pixels[i+1]===50&&pixels[i+2]===74)xs.push(x);
      }
      return (Math.max(...xs)+Math.min(...xs))/(2*w);
    });
    assert.ok(Math.abs(riderX-1/3)<.02,"rider drift "+riderX);
    await snap(p,"offscreen");
    await p.keyboard.press("p");const grace=await p.locator("#grace").textContent();
    await advance(1200);await p.keyboard.press("p");await advance(10);
    assert.ok(Math.abs(Number(await p.locator("#grace").textContent())-Number(grace))<.2);
    await advance(3400);
    assert.equal(await phase(p),"end");
    assert.equal(await p.locator("#reason").innerText(),"掉队淘汰");
    await snap(p,"eliminated");
    console.log("PASS hands-free retry, rewind pause, cancelled early hold, successful next jump, timed elimination");
    await p.close();
    console.log("PASS keyboard charge, jump, pause, result, history, R, share and three-rider export");

    const gradeSpeeds=[];
    for(const [hold,tier] of [[225,"excellent"],[300,"good"]]){
      const skill=await newPage();
      await skill.clock.install({time:new Date("2026-01-01T01:00:00Z")});
      await skill.clock.pauseAt(new Date("2026-01-01T01:00:02Z"));
      const runFor=async ms=>{
        for(let left=ms;left>0;left-=80)await skill.clock.fastForward(Math.min(80,left));
      };
      await skill.goto(site);
      await skill.keyboard.press("ArrowRight");await skill.keyboard.press("a");
      assert.equal(await phase(skill),"ready");
      await skill.keyboard.press("Space");
      if(tier==="good")await skill.keyboard.down("ArrowLeft");
      await runFor(7385-hold);
      await skill.keyboard.down("Space");await runFor(hold);
      await snap(skill,tier+"-charge");
      await skill.keyboard.up("Space");await runFor(333);
      await snap(skill,tier+"-flight");
      await runFor(405);await snap(skill,tier);
      assert.equal(await skill.locator("#grade").getAttribute("data-tier"),tier);
      assert.ok(await skill.locator("#grade").isVisible());
      assert.equal(await skill.locator("#"+tier).innerText(),"1");
      assert.match(await skill.locator("#grade-detail").innerText(),/cm/);
      gradeSpeeds.push(Number(await skill.locator("#speed").innerText()));
      if(tier==="excellent"){
        for(const [w,h] of [[1024,768],[1280,800],[1366,768],[1920,1080],[2560,1080],[width,height]]){
          await skill.setViewportSize({width:w,height:h});
          const fits=await skill.evaluate(()=>{
            const rect=id=>document.getElementById(id).getBoundingClientRect();
            const scene=rect("scene"),grade=rect("grade"),speed=rect("speed"),meter=rect("charge");
            const middleLeft=r=>r.top>=scene.top+scene.height*.45 && r.bottom<=scene.top+scene.height*.69
              && r.left>scene.left && r.right<=scene.left+scene.width*.28;
            return [middleLeft(grade),middleLeft(speed),middleLeft(meter),
              grade.bottom<=speed.top,speed.bottom<=meter.top,meter.width>=50,meter.height>=7,
              rect("splits").right<rect("tally").left];
          });
          assert.ok(fits.every(Boolean),w+"×"+h+" "+JSON.stringify(fits));
          if(w===1024)await snap(skill,"small-telemetry");
        }
      }
      if(tier==="good")await skill.keyboard.up("ArrowLeft");
      await skill.keyboard.press("p");await runFor(1400);
      await skill.keyboard.press("p");await runFor(50);
      assert.ok(await skill.locator("#grade").isVisible(),"freeze grade during pause");
      await runFor(1100);assert.ok(await skill.locator("#grade").isHidden());
      await click(skill,"stop");
      assert.ok((await skill.locator("#result-grades").innerText()).toLowerCase().includes(tier+" × 1"));
      await snap(skill,tier+"-result");
      await skill.keyboard.press("Space");await runFor(4040);
      assert.equal(await skill.locator("#"+tier).innerText(),"0");
      assert.ok(await skill.locator("#grade").isHidden());
      await skill.keyboard.down("Space");await runFor(3500);
      // Charging from launch changes the approach speed. Synchronise the
      // second attempt with the visible return, not a guessed collision time.
      for(let k=0;k<60&&!await skill.locator("#returning").isVisible();k++)await runFor(30);
      assert.ok(await skill.locator("#returning").isVisible());
      assert.equal(await skill.locator("#charge-label").innerText(),"松开重蓄");
      assert.equal(await skill.locator("#charge").getAttribute("aria-valuenow"),"0");
      await skill.keyboard.up("Space");await runFor(50);
      assert.equal(await skill.locator("#charge-label").innerText(),"蓄力");
      await skill.keyboard.down("Space");await runFor(650);
      for(let k=0;k<45&&Number(await skill.locator("#distance").textContent())<21;k++)await runFor(20);
      assert.equal(await skill.locator("#charge").getAttribute("aria-valuenow"),"100");
      await skill.keyboard.up("Space");await runFor(1080);
      assert.equal(await skill.locator("#grade").getAttribute("data-tier"),"high");
      assert.ok(await skill.locator("#grade").isVisible());
      await skill.close();
    }
    assert.ok(gradeSpeeds[0]>gradeSpeeds[1],JSON.stringify(gradeSpeeds));
    console.log("PASS Space to start and replay, no steering, held-key recovery, three grades and pause-safe effects",gradeSpeeds);

    // Keep the complete rider inside the letterbox even when an imported
    // drawing has a much taller silhouette than any of the sample bikes.
    const tall=fs.readFileSync(path.join(__dirname,"../docs/examples/tide.svg"),"utf8")
      .replace('viewBox="0 0 480 360">','viewBox="0 0 480 360"><g transform="matrix(.72 0 0 1.06 63 -12)">')
      .replace("</svg>","</g></svg>");
    for(const motion of ["no-preference","reduce"]){
      const custom=await newPage();
      await custom.emulateMedia({reducedMotion:motion});
      await custom.clock.install({time:new Date("2026-01-01T01:00:00Z")});
      await custom.clock.pauseAt(new Date("2026-01-01T01:00:02Z"));
      await custom.goto(site+"#bike="+encodeURIComponent(JSON.stringify(tall)));
      await custom.keyboard.press("Space");
      const silhouette=()=>custom.evaluate(()=>{
        const canvas=document.getElementById("scene"),w=canvas.width,h=canvas.height;
        const pixels=canvas.getContext("2d").getImageData(0,0,w,h).data;
        // This bike's navy outline differs from the starting line and the deck.
        let top=h,bottom=0;
        for(let y=0;y<h;y++)for(let x=Math.ceil(.29*w);x<.8*w;x++){
          const i=4*(y*w+x);
          if(pixels[i]===23&&pixels[i+1]===50&&pixels[i+2]===74){
            top=Math.min(top,y);bottom=y;
          }
        }
        return {top,bottom,bar:Math.ceil(.036*w),h};
      });
      await custom.clock.fastForward(100);
      const first=await silhouette();
      for(let k=0;k<6;k++)await custom.clock.fastForward(100);
      const close=await silhouette();
      assert.equal(await custom.locator("#intro-name").innerText(),"我的鹈鹕");
      for(const r of [first,close]){
        assert.ok(r.top>r.bar && r.bottom<r.h-r.bar && r.bottom-r.top>.55*r.h,
          motion+" "+JSON.stringify(r));
      }
      if(motion==="reduce")assert.deepEqual(first,close);
      await snap(custom,motion==="reduce"?"static-intro":"tall-intro");
      for(let k=0;k<11;k++)await custom.clock.fastForward(100);
      assert.equal(await phase(custom),"count");
      assert.equal(await custom.locator("#count").getAttribute("data-signal"),"3");
      assert.equal(await custom.locator("#timer").textContent(),"0:00.00");
      await custom.close();
    }
    console.log("PASS tall imported bike stays inside both animated and reduced-motion close-ups");

    const q=await newPage();
    await q.goto(site);
    await click(q,"import");
    await q.locator("#race-file").setInputFiles({name:"S01.pelican",mimeType:"application/json",buffer:Buffer.from(raw)});
    await q.locator("#modal").waitFor({state:"hidden"});
    assert.equal(await q.locator("#total").innerText(),"3 名");
    assert.match(await q.locator("#rivals").innerText(),/飞行小队/);
    await click(q,"garage");
    await q.locator("#radar text").first().waitFor();
    await snap(q,"garage");
    await q.keyboard.press("ArrowLeft");
    assert.equal(await q.locator("#ride").getAttribute("aria-pressed"),"false");
    await q.locator("#ride").click();
    await q.waitForFunction(()=>Number(document.getElementById("speed").textContent)>8);
    await q.keyboard.down("Space");await q.waitForFunction(()=>document.getElementById("action").textContent.includes("蓄力"));
    await q.keyboard.up("Space");await q.waitForFunction(()=>document.getElementById("action").textContent.includes("腾空"));
    await q.locator("#ride").click();
    const results=await q.evaluate(()=>window.PelicanVehicles.samples.map((_,i)=>{
      const B=window.PelicanVehicles,r=B.build(i);
      const d=B.build(B.source(i));
      const copy=B.build(d.bike.art);
      if (copy.result.key!==r.result.key || r.result.absent.length)throw Error("rig "+i);
      if (JSON.stringify(r.sheet)!==JSON.stringify(copy.sheet))throw Error("draw changed");
      return r.bike.faults;
    }));
    assert.deepEqual(results,[[],[],[],["saddle"],["feet"],["wheel"],["wing"],["reverse"]]);
    await click(q,"load-btn");
    await q.locator("#source-input").fill('<svg viewBox="0 0 480 360"><script>throw 1</script></svg>');
    await click(q,"confirm");
    assert.ok((await q.locator("#error").innerText()).length);
    const art=fs.readFileSync(path.join(__dirname,"../docs/examples/parcel.svg"),"utf8")
      .replace("#0caf86","#b069e7").replace("<g id=","<!-- local notes --><g id=");
    await q.locator("#source-input").fill(art);
    await click(q,"confirm");
    assert.equal(await q.locator("#advance").isDisabled(),true);
    await click(q,"reveal");await click(q,"advance");
    await q.locator("#bike-name").getByText("我的鹈鹕").waitFor();
    assert.equal(await q.locator("#total").innerText(),"3 名");
    const myArt=await q.evaluate(()=>window.PelicanVehicles.load().bike.art);
    assert.ok(myArt.includes("#b069e7")&&!myArt.includes("local notes"));
    await q.setViewportSize({width:1152,height:720});await q.waitForTimeout(100);
    assert.ok(await q.evaluate(()=>document.body.scrollWidth<=innerWidth));
    await snap(q,"laptop");
    await q.getByText("飞行小队",{exact:true}).first().click();
    await q.getByRole("button",{name:"借骑这辆车"}).click();
    assert.equal(await q.locator("#bike-name").innerText(),"浪花号");
    await click(q,"start");
    await q.waitForTimeout(2000);await snap(q,"laptopStart");
    await q.close();
    const pack=await newPage();
    await pack.goto(site);await click(pack,"import");
    const crowd=Array.from({length:1000},(_,i)=>({...runs[i%3],uid:i.toString(16).padStart(24,"0"),name:"赛车"+(i+1)}));
    const all=R.file(crowd);
    await pack.locator("#race-file").setInputFiles({name:"crowd.pelican",mimeType:"application/json",buffer:Buffer.from(all)});
    await pack.locator("#modal").waitFor({state:"hidden",timeout:30000});
    assert.equal(await pack.locator("#total").textContent(),"1000 名");
    await click(pack,"garage");
    await pack.locator("#advance").click();
    await pack.getByText("1000 名",{exact:true}).waitFor({timeout:25000});
    await pack.keyboard.press("Space");
    await pack.waitForTimeout(2050);
    await snap(pack,"crowd");
    assert.equal(await pack.locator("#splits").innerText().then(v=>v.includes("上道 500 人")),true);
    await pack.waitForFunction(()=>Number(document.getElementById("distance").textContent)>3);
    await click(pack,"stop");await click(pack,"all-ranks");
    await pack.getByText("完整排名 · 1001 名骑手").waitFor();
    await pack.getByRole("button",{name:"跳到我的位置"}).click();
    await pack.locator("#panel").getByText(/1001　路过的鹈鹕/).waitFor();
    await click(pack,"close");await click(pack,"share");
    await pack.getByText("下载 1001 人比赛包").waitFor();
    await pack.close();
    console.log("PASS 1,000 rivals on two ghost lanes, IndexedDB restore, rank 1001, grouped re-export");
    console.log("PASS independent browser import, all sample bikes, invalid SVG, custom car, loan and desktop layout");

    const t=await newPage();
    const [a,b]=demos();
    const comment=async(id,r,refs=[])=>({id,body:await R.markdown(r,refs),
      issue_url:"https://api.github.com/repos/"+R.repo+"/issues/"+R.issue,user:{login:"rider"+id}});
    const comments=[await comment(100,a),await comment(101,b,[[100,R.id(a)]])];
    await t.route("https://api.github.com/**",async route=>{
      const url=route.request().url();
      assert.equal(route.request().method(),"GET");
      const reply=url.includes("?per_page")?comments:comments.find(c=>url.endsWith("/"+c.id));
      assert.ok(reply);
      await route.fulfill({json:reply,headers:{"Access-Control-Allow-Origin":"*"}});
    });
    await t.goto(site+"#board");
    await t.getByText(/@rider101/).waitFor();
    const publicDownload=t.waitForEvent("download");
    await t.getByRole("button",{name:"下载",exact:true}).first().click();
    const bundle=fs.readFileSync(await (await publicDownload).path());
    const records=await R.parsePack(bundle.toString(),b=>b);
    assert.deepEqual(records.map(e=>e.cid),[101,100]);
    await t.getByText("并入",{exact:true}).first().click();
    await t.locator("#modal").waitFor({state:"hidden"});
    assert.equal(await t.locator("#total").innerText(),"2 名");
    assert.match(await t.locator("#rivals").innerText(),/公开轨迹/);
    await click(t,"board");
    await t.getByText("整组参赛",{exact:true}).first().click();
    await t.locator("#modal").waitFor({state:"hidden"});
    assert.equal(await t.locator("#total").innerText(),"2 名");
    assert.match(await t.locator("#rivals").innerText(),/公开轨迹/);
    await t.goto(site+"#race=101");
    await t.locator("#modal").waitFor({state:"hidden"});
    const offline=await newPage();
    await offline.goto(site,{waitUntil:"networkidle"});
    await offline.context().setOffline(true);
    await click(offline,"import");
    await offline.locator("#race-file").setInputFiles({name:"group.pelican",mimeType:"application/json",buffer:bundle});
    await offline.locator("#modal").waitFor({state:"hidden"});
    assert.equal(await offline.locator("#total").innerText(),"2 名");
    assert.match(await offline.locator("#rivals").innerText(),/导入轨迹/);
    await offline.keyboard.press("Space");
    assert.equal(await phase(offline),"intro","Space starts the heat immediately after an import");
    await offline.waitForFunction(()=>Number(document.getElementById("distance").textContent)>1);
    await click(offline,"stop");await click(offline,"share");
    await offline.locator('#panel input[type="checkbox"]').check();await offline.locator("#panel .accent").click();
    const nextPost=await offline.locator("#panel textarea").inputValue();
    const recorded=await R.decode(nextPost,b=>b);
    assert.deepEqual(recorded.refs,[[101,R.id(b)]]);
    await offline.close();
    comments.push({...comments[0],id:102,body:nextPost,user:{login:"rider102"}});
    await t.goto(site+"#race=102");
    await t.getByText("3 名",{exact:true}).waitFor();
    await t.locator("#modal").waitFor({state:"hidden"});
    await click(t,"choose");await t.getByText(/@rider102/).waitFor();
    await t.getByText(/@rider101/).waitFor();await t.getByText(/@rider100/).waitFor();
    await click(t,"close");
    console.log("PASS offline download of A+B, C rides and reposts, D loads C+B+A with one pointer");
    await click(t,"import");
    await t.locator("#panel textarea").fill(R.site+"?v=0.2.0#race=101");
    await t.getByRole("button",{name:"载入粘贴内容"}).click();
    await t.locator("#modal").waitFor({state:"hidden"});
    assert.equal(await t.locator("#total").innerText(),"2 名");
    await click(t,"import");
    await t.locator("#panel textarea").fill(post);
    await t.getByRole("button",{name:"载入粘贴内容"}).click();
    await t.locator("#modal").waitFor({state:"hidden"});
    assert.equal(await t.locator("#total").innerText(),"1 名");
    assert.ok(E.verify(runs[0]).x>0);
    await t.close();
    console.log("PASS public comment references (mocked API), comment link and clipboard import");
    assert.deepEqual(errors,[]);
  }finally{await browser?.close();server.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
