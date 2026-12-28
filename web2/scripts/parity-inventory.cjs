const ts=require('typescript'),fs=require('fs')
const mobile=fs.existsSync('frontend/app')
const dirs=mobile?['app','components','utils','hooks','contexts','services','store'].map(d=>'frontend/'+d):['src']
const files=[],routes=[],keys=new Set()
let actions=0,requests=0
function scan(path){
 const events=[],calls=[]
 const f=ts.createSourceFile(path,fs.readFileSync(path,'utf8'),ts.ScriptTarget.Latest,true)
 const line=n=>f.getLineAndCharacterOfPosition(n.getStart()).line+1
 const short=n=>n?.getText(f).replace(/\s+/g,' ').slice(0,110)
 function visit(n){
   if(ts.isJsxAttribute(n)&&/^(onPress|onClick|onSubmit|onLongPress|href|onValueChange)$/.test(n.name.getText(f))){
     actions++
     events.push([line(n),n.name.getText(f),short(n.initializer)])
   }
   if(ts.isCallExpression(n)&&/^(fetch|apiFetch|api|axios|axios\.(get|put|post|patch|delete)|api\.(get|put|post|patch|delete))$/.test(n.expression.getText(f))){
     const fn=n.expression.getText(f),arg=short(n.arguments[0])||''
     const method=fn.split('.')[1]?.toUpperCase()||short(n.arguments[1])?.match(/['"](GET|POST|DELETE|PATCH|PUT)['"]/)?.[1]||(n.arguments[1]?'?':'GET')
     const key=arg.replace(/^['"\x60]/,'').replace(/^\$\{[^}]+\}/,'').replace(/^\/?(api\/)?/,'').match(/^([a-z][\w-]+)(?:[/?'" \x60]|$)/)?.[1]
     if(key&&key!=='https')keys.add(key)
     calls.push([line(n),method,fn,arg])
     requests++
   }
   ts.forEachChild(n,visit)
 }
 visit(f)
 const route=mobile?/^frontend\/app\/.*\.tsx$/.test(path)&&!/(?:_layout|\+html)\.tsx$/.test(path):/\/page\.tsx$/.test(path)
 if(route)routes.push(path)
 if(route||events.length||calls.length)files.push({path,route,events,calls})
}
function walk(dir){
 if(!fs.existsSync(dir))return
 for(const e of fs.readdirSync(dir,{withFileTypes:true})){
   const p=dir+'/'+e.name
   if(e.isDirectory()&&!['node_modules','__tests__','.next'].includes(e.name))walk(p)
   else if(e.isFile()&&/\.[jt]sx?$/.test(p)&&!/\.(test|spec|d)\.ts/.test(p))scan(p)
 }
}
dirs.forEach(walk)
const summary={screens:routes.length,actions,requests}
fs.writeFileSync(mobile?'docs/MOBILE_INVENTORY.json':'WEB2_INVENTORY.json',JSON.stringify({summary,routes,keys:[...keys].sort(),files},null,2))
console.log(JSON.stringify(summary))

