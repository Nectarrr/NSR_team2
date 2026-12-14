import {domainModules,stripImports} from "./modules.mjs";
import {readFileSync,writeFileSync,mkdirSync,readdirSync} from 'node:fs';
const files=readdirSync('public',{recursive:true,withFileTypes:true}).filter(f=>f.isFile());
const assets={};
for(const f of files){const name=(f.parentPath+'/'+f.name).replace(/^public\//,'/');assets[name==='/index.html'?'/':name]=readFileSync(f.parentPath+'/'+f.name,'utf8');}
for(const name of domainModules) assets['/'+name+'.mjs']=readFileSync('lib/'+name+'.mjs','utf8');
const domain=domainModules.map(name=>stripImports(assets['/'+name+'.mjs'])).join('\n');
const api=stripImports(readFileSync('server/api.mjs','utf8'));
mkdirSync('dist/server',{recursive:true});
writeFileSync('dist/server/index.js',domain+'\n'+api+'\nconst assets='+JSON.stringify(assets)+`;
export default {async fetch(request,env){
 const path=new URL(request.url).pathname;
 if(path==='/api/dispatch') return dispatchAPI(request,env.DB);
 if(!Object.hasOwn(assets,path))return new Response('Page not found',{status:404});
 const type=path==='/'?'text/html':path.endsWith('.css')?'text/css':path.endsWith('.mjs')?'text/javascript':path.endsWith('.svg')?'image/svg+xml':'application/json';
 return new Response(assets[path],{headers:{'Content-Type':type+'; charset=utf-8','X-Content-Type-Options':'nosniff'}});
}};`);
