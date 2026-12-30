// Optional local development server. Only serve the game's static files on loopback.
const http=require("node:http"),fs=require("node:fs"),path=require("node:path");
const base=path.resolve(__dirname,"../docs");
const types={html:"text/html",css:"text/css",js:"text/javascript",svg:"image/svg+xml",txt:"text/plain"};
function server(){
  return http.createServer((req,res)=>{
    const name=req.url.split("?")[0].slice(1)||"index.html";
    const match=name.match(/^(?:examples\/)?[a-z0-9-]+\.([a-z]+)$/);
    if(!match||!Object.hasOwn(types,match[1]))return res.writeHead(404).end();
    fs.readFile(path.join(base,name),(error,bytes)=>{
      if(error)return res.writeHead(404).end();
      res.writeHead(200,{"Content-Type":types[match[1]]+";charset=utf-8","Cache-Control":"no-store"});
      res.end(bytes);
    });
  });
}
if(require.main===module){
  const port=Number(process.argv[2]||8080);
  server().listen(port,"127.0.0.1",()=>console.log("http://127.0.0.1:"+port+"/"));
}
module.exports=server;
