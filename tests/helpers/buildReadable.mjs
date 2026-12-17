// Keep the same esbuild compilation and assertions in a restricted Windows
// workspace where the native resolver cannot enumerate the parent directory.
// Node can read the authorised files directly. Only that filesystem failure
// retries with a resolver/loader; syntax errors and other failures still fail.
import { build as nativeBuild } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire, isBuiltin } from 'node:module';

export async function build(options) {
 try { return await nativeBuild(options); }
 catch(error) {
  if(process.platform!=='win32'||!error.errors?.some(e=>/Cannot read directory.*Access is denied/.test(e.text)))throw error;
 }
 const root=options.absWorkingDir||process.cwd();
 const plugin={name:'authorised-node-files',setup(b){
  b.onResolve({filter:/.*/},args=>{
   if(isBuiltin(args.path))return {path:args.path,external:true};
   const parent=path.isAbsolute(args.importer)?args.importer:path.join(options.stdin?.resolveDir||root,'__entry__.js');
   const req=createRequire(parent);
   const name=args.kind==='entry-point'&&!path.isAbsolute(args.path)?path.resolve(root,args.path):args.path;
   return {path:req.resolve(name),namespace:'node-file'};
  });
  b.onLoad({filter:/.*/,namespace:'node-file'},args=>{
   const ext=path.extname(args.path);
   const loader=options.loader?.[ext]||({'.js':'js','.jsx':'jsx','.mjs':'js','.cjs':'js','.json':'json'})[ext];
   if(!loader)throw Error(`No loader for ${ext}`);
   return {contents:fs.readFileSync(args.path,'utf8'),loader};
  });
 }};
 return nativeBuild({...options,plugins:[...(options.plugins||[]),plugin]});
}
