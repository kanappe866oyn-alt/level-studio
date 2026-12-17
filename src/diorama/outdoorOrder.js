// A requested itinerary names places, never positions. The layout builder
// assigns the places to its existing districts and checks each walking leg.
export function outdoorOrder(text='') {
 const m=String(text).match(/^(.{2,18}?)から(.+?)(?:へ|まで)/);
 if(!m)return null;
 const roles=[m[1],...m[2].split(/を通り[、]?|と|[、]/)].map(s=>s.trim()).filter(Boolean);
 return roles.length>=2&&roles.length<=6&&roles.every(s=>s.length<=18)?roles:null;
}
export function addOutdoorOrder(stage,plan,roles){
 if(!roles)return plan;
 const matches=(d,role)=>d.name===role||d.name.startsWith(role+'（');
 const points=roles.map(role=>{const d=plan.districts.find(d=>matches(d,role));return d?{...d,p:[...d.p]}:null;});
 const spawn=[...plan.anchors.spawn];
 for(const role of roles)for(const d of plan.districts.filter(d=>matches(d,role)))stage.piece(`${role}の順路の目印`,'dressing',k=>k.at(...d.p,0,q=>{
  if(/水場/.test(role)){q.cyl([0,.025,0],[2.8,.05,2.8],stage.theme.water);for(const x of [-1.5,1.5])q.box([x,.15,0],[.25,.3,2],stage.theme.rock[0]);}
  if(/廃墟/.test(role)){for(const x of [-2,2]){q.solid([x,1,1],[.6,2,.6],stage.theme.rock[0]);q.box([x,2.05,1],[1,.2,1],stage.theme.trim);}q.solid([0,.25,2.2],[2,.5,.6],stage.theme.rock[1]);}
  if(/灯台/.test(role)){q.solid([2.8,2,0],[1.2,4,1.2],stage.theme.wall[0]);q.box([2.8,4.2,0],[1.7,.5,1.7],stage.theme.glow);q.box([2.8,4.6,0],[2,.3,2],stage.theme.trim);}
  if(/市場/.test(role)){q.solid([2.5,.5,1.5],[1.8,1,1],stage.theme.wood);q.box([2.5,2.2,1.5],[2.2,.2,1.5],stage.theme.accent[0]);for(const x of [1.6,3.4])q.solid([x,1.2,1.5],[.12,2.4,.12],stage.theme.wood);}
  if(/畑/.test(role))for(let i=0;i<4;i++){q.box([-1.2+i*.8,.03,1.8],[.5,.06,2.4],stage.theme.wood);for(let j=0;j<3;j++)q.box([-1.2+i*.8,.22,1+j*.8],[.3,.4,.3],stage.theme.grass);}
 }));
 const original=plan.customChecks;
 return {...plan,requestOrder:roles,story:plan.story+` 順路：${roles.join(' → ')}。`,customChecks:ctx=>{
  const prior=original?.(ctx)||{checks:[],metrics:{}},pairs=points.map((p,i)=>p&&ctx.search(ctx.at(i?points[i-1]?.p||spawn:spawn)).reached(ctx.at(p.p)));
  return {checks:[...prior.checks,{id:'requestedOrder',ok:pairs.every(Boolean),label:'指定した場所を順に歩ける',detail:roles.map((r,i)=>`${r}:${pairs[i]?'通行可':'不可'}`).join(' → ')}],metrics:prior.metrics};
 }};
}
