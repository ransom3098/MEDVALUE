import {createHash} from 'node:crypto';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('.',import.meta.url)));
const target=process.argv[2]||'worker';
const remote=!['worker','standalone'].includes(target);
const apiBase=remote?new URL(target).origin:'';
if(remote&&(!apiBase.startsWith('https://')||![apiBase,apiBase+'/'].includes(target)))throw Error('Use a bare HTTPS Worker origin.');
const read=f=>readFileSync(f,'utf8').replace(/\r\n?/g,'\n');
let html=read('index.html');
const hashes=[];
html=html.replace(/<link rel="stylesheet" href="([\w.]+)">/g,(_,name)=>'<style>'+read(name)+'</style>');
html=html.replace(/<script src="([\w.]+)"><\/script>/g,(_,name)=>{
 let src=read(name);
 if(name==='muve.js'){
  src=src.replace("const apiBase='';",()=> 'const apiBase='+JSON.stringify(apiBase)+';')
     .replace('const hosted=false;', 'const hosted='+(target!=='standalone')+';')
     .replace(/const originOK=.*?;/,'const originOK=false;');
 }
 if(/<\/script/i.test(src))throw Error('Unsafe script in '+name);
 hashes.push("'sha256-"+createHash('sha256').update(src).digest('base64')+"'");
 return '<script>'+src+'</script>';
});
html=html.replace("script-src 'self'; connect-src 'self'",'script-src '+hashes.join(' ')+'; connect-src '+(apiBase||(target==='worker'?"'self'":"'none'")));
html=html.replace('<button id="connect">','<button hidden id="connect">').replace('<form id="keys"','<form hidden id="keys"');
const path=target==='standalone'?'dist/MUVE-PowerBI.html':remote?'pages/index.html':'public/index.html';
mkdirSync(path.split('/')[0],{recursive:true});
writeFileSync(path,html);
console.log('Created '+path);
