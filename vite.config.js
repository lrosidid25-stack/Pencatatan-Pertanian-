import {defineConfig,loadEnv} from 'vite';
import handler from './server/google.js';
export default defineConfig(({mode})=>{
  Object.assign(process.env,loadEnv(mode,process.cwd(),''));
  return {plugins:[{name:'taninote-api',configureServer(server){server.middlewares.use('/api/google',async(req,res)=>{
    // Vercel provides parsed bodies in production; match that locally.
    req.url='/api/google'+(req.url||'');
    try{if(['PUT','POST'].includes(req.method)){let body='';for await(const part of req){body+=part;if(Buffer.byteLength(body)>2000000){res.statusCode=413;res.end('{"error":"Data terlalu besar"}');return}}req.body=body?JSON.parse(body):{}}await handler(req,res)}catch{res.statusCode=400;res.end('{"error":"Permintaan tidak valid"}')}
  })}}],server:{host:'0.0.0.0',allowedHosts:true},build:{rollupOptions:{output:{manualChunks:{charts:['recharts']}}}}};
});
