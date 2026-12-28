// Keep the curved offsets and all small-scale artwork procedural. Only the
// slow search for the centerline of a bundle of parallel tracks is cached.
// A board whose shape, parts or routing parameters changed plans itself again.
export function layoutOf({b,poly,streets,S,items}){
  const coords=items.map(q=>[q.x,q.z,q.w,q.d,q.angle,q.kind,!!q.pkg,!!q.silicon,!!q.circle,q.margin])
  return [b.w,b.d,poly,streets,[S.g,S.rim,S.trace,S.pitch,S.gap,S.turn,S.lane,S.corner,S.searches,S.reach],coords]
}

export function boardRoutes(plan,paths){
  return {layout:layoutOf(plan),paths:paths.map(({A,B,sa,sb,ta,tb,n,pitch,hw,line,viaEnd})=>({
    a:A.n,b:B.n,sa,sb,ta:[ta.lo,ta.hi],tb:[tb.lo,tb.hi],n,pitch,hw,line,viaEnd:!!viaEnd
  }))}
}

export function restoreRoutes(plan,record,reserve){
  if(!record||JSON.stringify(layoutOf(plan))!==JSON.stringify(record.layout))return null
  return record.paths.map(path=>{
    const bus={...path,A:plan.items[path.a],B:plan.items[path.b],
      ta:{lo:path.ta[0],hi:path.ta[1]},tb:{lo:path.tb[0],hi:path.tb[1]}}
    reserve(plan,bus)
    return bus
  })
}
