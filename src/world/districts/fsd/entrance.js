import {C,plate,span,sides} from './atelier.js'

// Each entrance is a shallow glazed room. The desk, ceiling rails, terminal
// and door pulls have their own positions behind the reflective front wall.
export function lobbyEntry(site,s){
  const {d,main:m,detail:l}=site
  const x=s*22.11,z=-20.06
  site.component(null,x,-19.22,10.91,2.66,null,{margin:.36})
  const box=(mat,col,u,y,v,...dims)=>l.box(mat,col,x+s*u,y,z+v,...dims)
  const panel=(part,y,h,v,w,col)=>part.sheet([
    [[x-w/2,y,z+v],[x+w/2,y,z+v]],[[x-w/2,y+h,z+v],[x+w/2,y+h,z+v]]
  ],col,[.02,.284],[.25,.375])
  panel(d.window,.69,3.74,-2.02,10.32,C.white)
  panel(d.shop,.73,3.24,0,9.76,C.lamp)
  plate(d.hull,C.ink,x,.543,z-1.04,10.68,.386,3.71,.43,.087,3)
  plate(d.frame,C.steel,x,.762,z-1.04,10.54,.079,3.55,.34,.028,3)
  for(let i=0;i<4;i++){
    plate(d.frame,i%2?C.rim:C.steel,x,.103+.182*i,z+1.85-i*.395,8.34,.206,.523,.104,.047,2)
    box('light',C.sun,0,.177+.182*i,2.106-i*.395,7.84,.034,.034)
  }
  plate(d.frame,C.pale,x,4.228,z-.45,11.36,.32,4.05,.737,.09,3)
  plate(d.hull,C.shadow,x,4.022,z-.405,11.17,.157,3.93,.632,.056,3)
  box('light',C.sun,0,4.21,1.59,9.74,.076,.033)
  for(let j=-3;j<=3;j++){
    box('copper',C.bronze,j*1.43,3.902,-.36,.08,.082,3.58)
    box('light',j%3?C.sun:C.lamp,j*1.43+.17,3.917,-.31,.119,.117,3.31)
  }
  for(const q of sides){
    m.box('chrome',C.pale,x+q*4.86,2.36,z,.317,3.35,.372)
    box('light',s<0?C.amber:C.ice,q*4.71,2.38,.198,.063,2.983,.076)
    box('chrome',C.steel,q*1.32,2.371,.058,.102,3.23,.144)
    box('chrome',C.rim,q*2.864,2.375,0,.106,3.21,.105)
    box('light',C.sun,q*1.38,2.34,.121,.042,3.11,.04)
    box('copper',C.gold,q*.178,2.16,.114,.079,1.071,.158)
    box('chrome',C.steel,q*.021,2.376,.068,.043,3.23,.067)
    box('chrome',C.rim,q*1.42,2.013,.109,2.74,.042,.048)
    for(let j=0;j<5;j++){
      box('light',j%2?C.sun:C.white,q*(1.59+.23*j),2.131,.116,.086,.072,.045)
    }
  }
  const px=x+s*2.98
  plate(d.fine.hull,C.smoke,px,1.235,z-1.11,2.58,.851,.77,.19,.068,3)
  plate(d.fine.copper,C.gold,px,1.53,z-1.11,2.696,.112,.848,.2,.034,3)
  plate(d.fine.frame,C.pale,px,1.719,z-1.11,2.81,.132,.96,.22,.043,3)
  box('chrome',C.rim,2.99,1.908,-1.249,.093,.38,.099)
  box('chip',C.shadow,2.99,2.233,-1.249,1.14,.664,.094)
  for(let j=0;j<3;j++){
    box('light',j?C.ice:C.amber,2.87+j*.068,2.39-j*.154,-1.2,.49+j*.1,.048,.029)
    box('chip',C.night,-2.77,1.13,-1.18-j*.249,2.86,.639,.23)
  }
}

// Fine seams and flush brass inlays frame the two sensor routes. A pedestrian
// can cross the plaza in any direction, including between the twin towers.
export function paving(site){
  const {d,detail:l}=site
  for(const s of sides){
    for(let j=0;j<18;j++){
      const x=s*(j*2.02+1.08)
      for(let i=0;i<6;i++){
        const z=-9.962-i*1.815
        const point=(u,v)=>[x+s*(u-v*.082),.019,z+v]
        d.hull.sheet([[-.893],[.893]].map(([v])=>[point(-.996,v),point(.996,v)]),
          (i+2*j)%5===0?'#253444':(i+j)%3?'#26323d':'#202d37')
      }
    }
    for(const v of [-9.21,-9.38,-19.68]){
      const end=span(1,t=>[s*(1.35+t*34.83),.041,v])
      d.copper.sweep(end,[0,1,0],.027,.069,C.gold)
    }
    for(let j=0;j<7;j++){
      const z=-11.7-j*3.11
      l.box('chrome',C.rim,s*1.193,.039,z,.178,.062,1.037)
      l.box('light',s>0?C.ice:C.amber,s*1.193,.074,z,.059,.022,.58)
    }
    for(let j=0;j<9;j++){
      const x=s*(2.43+j*3.97)
      const z=-9.57
      l.box('chrome',C.rim,x,.048,z,1.77,.062,.193)
      l.box('light',j%2?C.lamp:C.sun,x,.086,z,1.27,.054,.063)
    }
  }
}
