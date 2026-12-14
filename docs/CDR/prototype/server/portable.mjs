import {domainModules,stripImports} from './modules.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
const read=path=>readFileSync(path,'utf8');
const script=path=>stripImports(read(path)).replace(/^export /gm,'');
const code=[...domainModules.map(name=>script('lib/'+name+'.mjs')),script('public/icons.mjs'),script('server/offline-client.mjs'),
 'const loadCoast=async()=>'+read('public/maps/coast.json')+';',script('public/mission-ui.mjs'),script('public/ui.mjs')].join('\n');
const html=read('public/index.html').replace('<link rel="stylesheet" href="/style.css">','<style>'+read('public/style.css')+'</style>')
 .replace('<script type="module" src="/ui.mjs"></script>',()=>'<script type="module">'+code.replace(/<\/script/gi,'<\\/script')+'</script>');
writeFileSync('Polar-Dispatch.html',html);
