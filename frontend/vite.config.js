const apiOrigin='https://opsmemory-j1al.onrender.com';
export default {
 base:'/frontend/',
 server:{proxy:{'/api':{target:apiOrigin,changeOrigin:true,configure(proxy){
  proxy.on('proxyReq',(out,req)=>{ if(req.method==='POST'){
    const here='http://'+req.headers.host;
    if(req.headers.origin===here && req.headers['sec-fetch-site']!=='cross-site')out.setHeader('Origin',apiOrigin);
  }});
 }}}}
};
