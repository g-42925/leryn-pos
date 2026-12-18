import http from 'node:http'
import crypto from 'node:crypto'
const SECRET = 'leryn-pos-test-secret-1234567890'
const b64u = (b) => Buffer.from(b).toString('base64').replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')
function sign(p) {
  const now = Math.floor(Date.now()/1000)
  const body = b64u(JSON.stringify({ ...p, iat: now, exp: now + 3600 }))
  return body + '.' + b64u(crypto.createHmac('sha256', SECRET).update(body).digest())
}
const cookies = `session_token=${sign({kind:'account',sub:'tester',accountId:'aaaaaaaaaaaaaaaaaaaaaaaa'})}; admin_session_token=${sign({kind:'admin',sub:'tester',accountId:'aaaaaaaaaaaaaaaaaaaaaaaa',role:'superadmin'})}`
http.createServer((req,res)=>{
  const h = { ...req.headers, host: '127.0.0.1:3012', cookie: cookies }
  const p = http.request({host:'127.0.0.1',port:3012,path:req.url,method:req.method,headers:h},(r)=>{
    const rh = { ...r.headers }; delete rh['set-cookie']; rh['set-cookie'] = [cookies]
    res.writeHead(r.statusCode, rh); r.pipe(res)
  })
  p.on('error',e=>{res.writeHead(502);res.end(String(e))})
  req.pipe(p)
}).listen(3013,'127.0.0.1',()=>console.log('up'))
