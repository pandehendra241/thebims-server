
const CORS={"Access-Control-Allow-Origin":"https://pandehendra241.github.io","Access-Control-Allow-Methods":"GET,POST,OPTIONS","Access-Control-Allow-Headers":"Content-Type,X-Key,X-Ctl"};
const J=(o,s=200)=>new Response(JSON.stringify(o),{status:s,headers:{...CORS,"Content-Type":"application/json","Cache-Control":"no-store"}});
export class Monitor{
 constructor(state,env){this.state=state;this.env=env;this.data=null;}
 async load(){if(!this.data)this.data=await this.state.storage.get("d")||{charts:{},bars:{},series:[],cmd:null,last:0,payload:null,lastSeries:0};}
 async save(){await this.state.storage.put("d",this.data);}
 async fetch(req){
  await this.load();const u=new URL(req.url),env=this.env,d=this.data,now=Math.floor(Date.now()/1000);
  if(req.method==="OPTIONS")return new Response(null,{headers:CORS});
  if(u.pathname==="/api/push"&&req.method==="POST"){
    if(env.PUSH_KEY&&req.headers.get("X-Key")!==env.PUSH_KEY)return J({error:"key"},401);
    const p=await req.json().catch(()=>null);if(!p)return J({error:"json"},400);
    d.payload=p;d.last=now;
    if(p.chart&&p.chart.sym){const c={...p.chart};if(c.bars){d.bars[c.sym]=c.bars;delete c.bars;}c._t=now;d.charts[c.sym]=c;
      const b=d.bars[c.sym];if(b&&c.bar){if(b.length&&b[b.length-1][0]===c.bar[0])b[b.length-1]=c.bar;else{b.push(c.bar);if(b.length>160)b.splice(0,b.length-160);}}}
    if(p.acc&&now-d.lastSeries>=60){d.series.push([now,p.acc.balance,p.acc.equity]);if(d.series.length>3000)d.series.splice(0,d.series.length-3000);d.lastSeries=now;}
    if(p.ack&&d.cmd&&p.ack.id===d.cmd.id){d.cmd.acks=d.cmd.acks||{};d.cmd.acks[p.ack.sym||p.chart?.sym||"?"]=p.ack;}
    await this.save();
    const cmd=d.cmd&&now-d.cmd.ts<=120?{...d.cmd,age:now-d.cmd.ts}:null;
    return J(cmd?{ok:true,cmd}:{ok:true});
  }
  if(u.pathname==="/api/state"){
    if(env.VIEW_KEY&&u.searchParams.get("k")!==env.VIEW_KEY)return J({error:"key"},401);
    if(!d.payload)return J({age:null,charts:[],positions:[],series:[],ctl:!!env.CTL_KEY,srv:now});
    const p=d.payload;
    const charts=Object.values(d.charts).filter(c=>now-c._t<120).map(({_t,...c})=>c);
    return J({acc:p.acc,positions:p.positions||[],history:p.history||[],cal:p.cal||{},today:p.today,charts,series:d.series,age:now-d.last,srv:now,ctl:!!env.CTL_KEY,cmd:d.cmd});
  }
  if(u.pathname==="/api/bars"){
    if(env.VIEW_KEY&&u.searchParams.get("k")!==env.VIEW_KEY)return J({error:"key"},401);
    const sym=u.searchParams.get("sym")||"",c=d.charts[sym]||{};
    return J({bars:d.bars[sym]||[],dg:c.dg??2,tf:c.tf||"M5",bid:c.bid,ask:c.ask,st:c.st});
  }
  if(u.pathname==="/api/cmd"&&req.method==="POST"){
    if(!env.CTL_KEY)return J({error:"ctl off"},403);
    if(req.headers.get("X-Ctl")!==env.CTL_KEY)return J({error:"key"},401);
    if(d.cmd&&now-d.cmd.ts<3)return J({error:"wait"},429);
    const b=await req.json().catch(()=>({}));
    d.cmd={id:Date.now(),ts:now,action:b.action,sym:b.sym,lot:b.lot,rr:b.rr,autooff:!!b.autooff,acks:{}};
    await this.save();return J({id:d.cmd.id});
  }
  return J({ok:true,service:"THEBIMS Monitor"});
 }
}
export default{async fetch(req,env){const id=env.MONITOR.idFromName("main");return env.MONITOR.get(id).fetch(req);}};
