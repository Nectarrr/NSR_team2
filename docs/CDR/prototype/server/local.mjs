import {domainModules} from './modules.mjs';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {openDatabase} from './sqlite.mjs';
import {readFileSync,mkdirSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {dispatchAPI} from './api.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
mkdirSync(join(root,'data'),{recursive:true});
const db=openDatabase(process.env.DISPATCH_DB || join(root,'data','dispatch.sqlite'));
const types={html:'text/html',css:'text/css',mjs:'text/javascript',json:'application/json',svg:'image/svg+xml'};
const server=http.createServer(async(req,res)=>{
 try{
 const path=new URL(req.url,'http://127.0.0.1').pathname;
 if(path==='/api/dispatch'){
   let body='';for await(const chunk of req){body+=chunk;if(body.length>135000){res.writeHead(413);res.end('File too large');return;}}
   const response=await dispatchAPI(new Request('http://'+req.headers.host+path,{method:req.method,headers:req.headers,body:req.method==='POST'?body:undefined}),db);
   res.writeHead(response.status,Object.fromEntries(response.headers));res.end(await response.text());return;
 }
 const file=path==='/'?'public/index.html':domainModules.some(name=>path==='/'+name+'.mjs')?'lib'+path:'public'+path;
 if(file.includes('..')||!existsSync(join(root,file))){res.writeHead(404);res.end();return}
 res.setHeader('Content-Type',(types[file.split('.').pop()]||'application/octet-stream')+'; charset=utf-8');
 res.end(readFileSync(join(root,file)));
 }catch(e){console.error(e);res.writeHead(500);res.end('Request failed');}
});
server.listen(Number(process.env.PORT||4173),'127.0.0.1',()=>{
 const url='http://127.0.0.1:'+server.address().port;
 console.log('MRCC Ultimate Service is available at '+url);
 if(process.env.DISPATCH_OPEN==='1' && process.platform==='darwin')spawn('open',[url],{stdio:'ignore'});
});
