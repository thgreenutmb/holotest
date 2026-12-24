"use strict";
// Small, original, low-poly models built from real 3D geometry.
window.HOLO_MODELS=(()=>{
  const M=[], PI=Math.PI;
  const sub=(a,b)=>a.map((x,i)=>x-b[i]),add=(a,b)=>a.map((x,i)=>x+b[i]),mul=(a,s)=>a.map(x=>x*s);
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]], norm=a=>mul(a,1/(Math.hypot(...a)||1));
  let faces=[];
  function face(v,m='metal',edge=true){faces.push({v,m,edge})}
  function box(x,y,z,w,h,d,m='metal'){
    const a=[x-w/2,y-h/2,z-d/2],b=[x+w/2,y+h/2,z+d/2];
    const v=[[a[0],a[1],a[2]],[b[0],a[1],a[2]],[b[0],b[1],a[2]],[a[0],b[1],a[2]],[a[0],a[1],b[2]],[b[0],a[1],b[2]],[b[0],b[1],b[2]],[a[0],b[1],b[2]]];
    [[0,3,2,1],[4,5,6,7],[0,4,7,3],[1,2,6,5],[3,7,6,2],[0,1,5,4]].forEach(f=>face(f.map(i=>v[i]),m));
  }
  function tube(a,b,r1,r2=r1,n=14,m='metal'){
    const d=norm(sub(b,a)),u=norm(cross(d,Math.abs(d[1])>.9?[1,0,0]:[0,1,0])),v=cross(d,u);
    const ring=(p,r)=>Array.from({length:n},(_,i)=>add(p,add(mul(u,Math.cos(i*2*PI/n)*r),mul(v,Math.sin(i*2*PI/n)*r))));
    const p=ring(a,r1),q=ring(b,r2); for(let i=0;i<n;i++){let j=(i+1)%n;face([p[i],p[j],q[j],q[i]],m)}face(p.slice().reverse(),m);face(q,m);
  }
  function ell(x,y,z,rx,ry,rz,n=16,k=9,m='metal'){
    const rings=Array.from({length:k+1},(_,j)=>Array.from({length:n},(_,i)=>{
      const t=-PI/2+PI*j/k,a=2*PI*i/n;return[x+rx*Math.cos(t)*Math.cos(a),y+ry*Math.sin(t),z+rz*Math.cos(t)*Math.sin(a)]
    }));
    for(let j=0;j<k;j++)for(let i=0;i<n;i++)face([rings[j][i],rings[j][(i+1)%n],rings[j+1][(i+1)%n],rings[j+1][i]],m);
  }
  function slab(points,y0,y1,m='metal'){
    const a=points.map(([x,z])=>[x,y0,z]),b=points.map(([x,z])=>[x,y1,z]);face(a.slice().reverse(),m);face(b,m);for(let i=0;i<a.length;i++){let j=(i+1)%a.length;face([a[i],a[j],b[j],b[i]],m)}
  }
  function hull(rings,m='metal'){
    // z, width, height, center y; octagonal cross-section from nose to tail.
    const s=[[1,.48],[.65,1],[-.65,1],[-1,.48],[-1,-.48],[-.65,-1],[.65,-1],[1,-.48]];
    const p=rings.map(([z,w,h,y=0])=>s.map(([x,t])=>[x*w,y+t*h,z]));
    for(let i=0;i<p.length-1;i++)for(let j=0;j<8;j++)face([p[i][j],p[i][(j+1)%8],p[i+1][(j+1)%8],p[i+1][j]],m);
    face(p[0].slice().reverse(),m);face(p.at(-1),m);
  }
  function engine(x,y,z,length,r=.27){
    tube([x,y,z-length/2],[x,y,z+length/2],r,r*.9,12,'metal');
    tube([x,y,z-length/2-.08],[x,y,z-length/2+.04],r*.76,r*.76,12,'bright');
    tube([x,y,z+length/2-.13],[x,y,z+length/2+.08],r*1.05,r*.75,12,'panel');
  }
  function seat(x,y,z){box(x,y,z,.53,.12,.64,'dark');box(x,y+.27,z-.25,.53,.45,.12,'dark')}
  function model(category,name,make){
    faces=[];make();
    const vs=faces.flatMap(f=>f.v),lo=[0,1,2].map(i=>Math.min(...vs.map(v=>v[i]))),hi=[0,1,2].map(i=>Math.max(...vs.map(v=>v[i])));
    const c=lo.map((x,i)=>(x+hi[i])/2),r=Math.max(...vs.map(v=>Math.hypot(...sub(v,c))));
    M.push({category,name,faces:faces.map(f=>({...f,v:f.v.map(v=>mul(sub(v,c),1/r))}))});
  }
  model('speeder','Open hover cruiser',()=>{
    hull([[-1.65,.75,.22],[-1.05,.94,.24],[.65,.88,.22],[1.6,.68,.16],[2,.2,.12]],'metal');
    slab([[-.8,-1.3],[.8,-1.3],[.85,.3],[-.85,.3]],.13,.22,'panel');
    seat(-.35,.24,-.44);seat(.35,.24,-.44);
    slab([[-.76,.03],[.76,.03],[.60,.34],[-.60,.34]],.23,.36,'glass');
    for(const s of [-1,1]){
      engine(s*1.01,-.05,-.80,1.3,.27);box(s*.7,.04,.96,.09,.11,.72,'bright');
      box(s*.76,-.24,-.1,.30,.14,1.1,'panel');
    } engine(0,.29,-1.26,.64,.26);box(0,.25,.65,.25,.08,.68,'panel');
  });
  model('speeder','Hover motorbike',()=>{
    hull([[-1.3,.38,.24],[-.65,.39,.31],[.45,.29,.18],[1.55,.11,.1]],'metal');
    ell(0,.3,-.5,.32,.15,.59,12,6,'dark');
    tube([0,.02,.15],[0,.52,.81],.08,.08,10);tube([-.43,.52,.81],[.43,.52,.81],.052,.052,10,'bright');
    for(const s of [-1,1]){
      tube([s*.22,.04,.15],[s*.51,-.12,1.62],.11,.08,10);
      slab([[s*.46,1.72],[s*.83,1.21],[s*.64,.82],[s*.44,1.0]],-.20,-.11);
      engine(s*.26,-.12,-1.05,.85,.19);
      tube([s*.20,-.16,-.2],[s*.55,-.16,-.2],.05,.05,8,'bright');
    }
    box(0,.16,-1.33,.31,.14,.18,'bright');
  });
  model('speeder','Wedge hover skiff',()=>{
    slab([[-1.05,-1.5],[1.05,-1.5],[1.2,-.1],[.8,1.35],[0,1.85],[-.8,1.35],[-1.2,-.1]],-.23,.13);
    slab([[-.95,-1.4],[.95,-1.4],[.9,.9],[0,1.63],[-.9,.9]],.13,.25,'panel');
    for(const s of [-1,1]){seat(s*.38,.23,-.5);engine(s*1.05,-.23,-.58,1.15,.28);box(s*.98,.21,.38,.15,.22,1.06,'bright')}
    slab([[-.66,.05],[.66,.05],[.45,.55],[-.45,.55]],.23,.49,'glass');
    box(0,.28,-1.15,1.5,.19,.36,'metal');
    tube([0,-.23,-.45],[0,-.23,.62],.38,.30,12,'panel');
  });
  model('speeder','Tandem scout runner',()=>{
    hull([[-1.85,.43,.24],[-1.2,.53,.28],[.20,.36,.2],[1.25,.58,.16],[1.75,.25,.13]]);
    seat(0,.28,-.64);seat(0,.23,.12);box(0,.38,.50,.59,.17,.22,'glass');
    for(const s of [-1,1]){
      engine(s*.68,-.12,-.78,1.6,.23);
      tube([s*.25,-.09,.45],[s*.74,-.09,1.37],.12,.1,10);
      slab([[s*.55,1.65],[s*.94,1.27],[s*.92,.86],[s*.58,1.06]],-.17,-.06,'bright');
      box(s*.51,-.12,-.32,.45,.12,.36,'metal');
    }
    engine(0,-.27,-1.12,.65,.25);box(0,.1,1.5,.32,.1,.22,'bright');
  });
  model('speeder','Armored hover truck',()=>{
    hull([[-1.6,1,.44],[-.8,1,.48],[.65,.95,.34],[1.65,.77,.24],[1.95,.4,.19]]);
    box(0,.53,-.39,1.4,.53,1.2,'metal');
    slab([[-.65,.23],[.65,.23],[.63,.69],[-.63,.69]],.43,.74,'glass');
    box(0,.65,-.77,1.31,.16,.69,'panel');
    for(const s of [-1,1]){
      engine(s*1.13,-.2,-1.02,1.37,.36);engine(s*1.08,-.2,.72,1.25,.31);
      box(s*.9,.03,-.05,.22,.26,2.21,'panel');box(s*.55,.02,1.6,.35,.15,.22,'bright');
    }box(0,-.36,.23,1.28,.18,1.4,'dark');
  });
  model('starfighter','Four-wing interceptor',()=>{
    hull([[-1.4,.36,.35],[-.68,.41,.29],[.75,.27,.18],[2.1,.10,.08]]);
    ell(0,.31,.03,.29,.21,.66,14,7,'glass');
    for(const s of [-1,1])for(const t of [-1,1]){
      const wing=[[s*.32,-.3], [s*1.92,-.68],[s*1.97,.04],[s*.36,.61]];
      const v=wing.map(([x,z])=>[x,t*(.13+Math.abs(x)*.26),z]);
      face(v,'panel');face(v.map(p=>[p[0],p[1]-.09,p[2]]),'metal');
      for(let i=0;i<4;i++)face([v[i],v[(i+1)%4],[v[(i+1)%4][0],v[(i+1)%4][1]-.09,v[(i+1)%4][2]],[v[i][0],v[i][1]-.09,v[i][2]]],'metal');
      engine(s*1.05,t*.40,-.63,.79,.19);
      tube([s*1.94,t*.63,-.70],[s*1.94,t*.63,.85],.055,.035,10,'bright');
    }
  });
  model('starfighter','Twin fin interceptor',()=>{
    ell(0,0,0,.53,.50,.58,16,10);ell(0,0,.42,.38,.35,.26,16,8,'glass');
    for(const s of [-1,1]){
      tube([0,0,0],[s*1.43,0,0],.16,.12,10);
      // Original angular vertical fins, not circular wings.
      const yz=[[-1.0,-.67],[-.68,-1.08],[.77,-.89],[1.1,-.25],[.71,.92],[-.76,.78]];
      const v=yz.map(([y,z])=>[s*1.45,y,z]);
      const q=v.map(p=>[p[0]+s*.12,p[1],p[2]]);
      face(v,'panel');face(q,'panel');for(let i=0;i<v.length;i++)face([v[i],v[(i+1)%v.length],q[(i+1)%v.length],q[i]],'bright');
      box(s*1.38,0,0,.25,1.64,.11,'metal');box(s*1.38,0,0,.25,.12,1.4,'metal');engine(s*.56,0,-.45,.46,.19);
    }
  });
  model('starfighter','Twin-boom bomber',()=>{
    hull([[-1.28,.46,.35],[-.51,.54,.38],[.52,.38,.29],[1.77,.14,.13]]);
    ell(0,.38,.36,.34,.26,.57,14,7,'glass');
    for(const s of [-1,1]){
      slab([[s*.42,.32],[s*1.37,.1],[s*1.42,-.95],[s*.45,-.72]],-.10,.09,'metal');
      hullPod(s*1.35,0,-.5,1.98,.29);
      slab([[s*1.03,-1.02],[s*1.72,-1.34],[s*1.83,-.91],[s*1.16,-.42]],.06,.14,'panel');
      tube([s*1.36,.11,.30],[s*1.36,.11,1.13],.10,.07,12,'bright');
      box(s*.83,.15,-.31,.29,.13,.60,'panel');
    }
    function hullPod(x,y,z,l,r){engine(x,y,z,l,r);tube([x,y,z-l/2-.39],[x,y,z-l/2],r*.54,r*.9,12,'panel')}
  });
  model('starfighter','Delta dart',()=>{
    slab([[0,2.0],[1.76,-.95],[1.26,-1.41],[.34,-1.08],[0,-1.25],[-.34,-1.08],[-1.26,-1.41],[-1.76,-.95]],-.14,.08,'metal');
    hull([[-1.17,.48,.34],[-.38,.49,.33],[.6,.32,.24],[1.85,.07,.05]]);
    ell(0,.34,.25,.30,.25,.63,16,8,'glass');
    for(const s of [-1,1]){engine(s*.69,-.01,-.81,1,.27);tube([s*1.45,.07,-1.17],[s*1.53,.07,-.03],.06,.045,10,'bright');box(s*.72,.15,-.39,.35,.14,.7,'panel');slab([[s*.64,-1.24],[s*.97,-1.14],[s*.77,-.47]],.1,.37,'metal')}
  });
  model('starfighter','Sleek long-range fighter',()=>{
    hull([[-1.9,.065,.065],[-1,.29,.21],[.01,.34,.35],[.94,.24,.18],[1.6,.045,.04]]);
    ell(0,.33,.06,.27,.22,.59,14,7,'glass');
    for(const s of [-1,1]){
      slab([[s*.22,.47],[s*1.38,.04],[s*1.72,-.56],[s*.32,-.65]],-.11,.08,'metal');
      engine(s*1.38,.01,-.13,1.36,.34);
      tube([s*1.38,.01,.55],[s*1.38,.01,1.01],.34,.07,14,'bright');
      tube([s*1.38,.01,-.79],[s*1.38,.01,-1.82],.27,.04,14,'panel');
      tube([s*.69,.09,.02],[s*.69,.09,.79],.065,.04,10,'bright');
    }
  });
  function saberGrip(y0,y1,r=.18,t='metal',ribs=6){
    tube([0,y0,0],[0,y1,0],r,r,16,t);
    for(let j=0;j<ribs;j++){let y=y0+(y1-y0)*(j+1)/(ribs+1);tube([0,y-.026,0],[0,y+.026,0],r*1.10,r*1.10,16,'panel')}
  }
  function collar(y,r,h=.10,m='metal'){tube([0,y-h/2,0],[0,y+h/2,0],r,r,16,m)}
  function blade(y0,y1,x=0,z=0,r=.065){tube([x,y0,z],[x,y1,z],r,r*.94,12,'energy');ell(x,y1,z,r,r,r,12,5,'energy')}
  model('saber','Single blade',()=>{
    saberGrip(-1.15,-.19,.17,'dark',7);collar(-1.18,.21,.16);collar(-.42,.22,.16,'bright');
    tube([0,-.20,0],[0,.04,0],.13,.20,16);collar(.06,.23,.12,'bright');box(.15,-.62,.04,.12,.25,.18,'panel');
    blade(.11,3.02);
  });
  model('saber','Ribbed emitter hilt',()=>{
    saberGrip(-.85,.59,.21,'dark',9);collar(-.89,.25,.12);collar(.64,.28,.13,'bright');tube([0,.7,0],[0,1,0],.20,.28,16,'metal');
    for(let i=0;i<6;i++){let a=i*PI/3;box(.19*Math.cos(a),-.34,.19*Math.sin(a),.11,.63,.11,'metal')}
    box(.22,.29,0,.14,.28,.24,'panel');box(.3,.29,0,.035,.1,.12,'bright');
  });
  model('saber','Double blade',()=>{
    saberGrip(-.74,.74,.16,'metal',8);
    for(const s of [-1,1]){collar(s*.72,.24,.13,'bright');collar(s*.93,.19,.24);blade(s*1.05,s*2.95,0,0,.062);collar(s*.27,.19,.07,'dark')}
    box(.16,.0,0,.12,.26,.22,'dark');
  });
  model('saber','Ornate segmented hilt',()=>{
    saberGrip(-.77,.71,.19,'metal',5);for(const y of [-.85,-.56,.22,.62])collar(y,.25,.12,'bright');
    tube([0,.69,0],[0,.97,0],.24,.19,16,'metal');collar(.99,.27,.12,'panel');
    for(let i=0;i<4;i++){let a=i*PI/2;box(.20*Math.cos(a),-.1,.20*Math.sin(a),.09,.66,.09,'dark')}
    box(.20,.37,0,.12,.28,.24,'metal');box(.27,.37,0,.045,.16,.16,'bright');
  });
  model('saber','Crossguard blade',()=>{
    saberGrip(-1.19,-.23,.18,'dark',6);collar(-1.20,.23,.10);collar(-.2,.23,.15,'panel');
    tube([0,-.14,0],[0,.18,0],.19,.18,14);blade(.18,2.75);
    for(const s of [-1,1]){tube([s*.08,-.02,0],[s*.37,-.02,0],.13,.12,12,'metal');tube([s*.37,-.02,0],[s*.99,-.02,0],.069,.05,10,'energy');ell(s*.99,-.02,0,.06,.05,.05,10,5,'energy')}
    box(.16,-.59,0,.1,.22,.17,'panel');
  });
  // Helmet variants use an original armored dome, layered visors and face plates.
  function helmetShell(type){
    const ring=(y,rx,rz,zc=0)=>Array.from({length:20},(_,i)=>{let a=2*PI*i/20;return[rx*Math.cos(a),y,zc+rz*Math.sin(a)]});
    const r=[ring(-.87,.51,.43,-.06),ring(-.65,.78,.62,-.03),ring(-.29,.85,.70),ring(.2,.89,.79,-.04),ring(.62,.77,.72,-.08),ring(.91,.50,.48,-.10),ring(1.02,.18,.17,-.10),ring(1.04,.012,.012,-.10)];
    if(type===2){r[0]=ring(-1.0,.70,.52);r[1]=ring(-.7,.87,.65)}
    if(type===3){r[2]=ring(-.29,.90,.73);r[3]=ring(.2,.95,.80)}
    for(let j=0;j<r.length-1;j++)for(let i=0;i<20;i++)face([r[j][i],r[j][(i+1)%20],r[j+1][(i+1)%20],r[j+1][i]],'metal');
    face(r[0].slice().reverse(),'dark');
  }
  // Face panel at +z drawn as flat angled armor geometry with actual depth.
  function plate(points,z=.73,depth=.10,mat='metal'){
    const a=points.map(([x,y])=>[x,y,z-.13*Math.abs(x)]),b=a.map(p=>[p[0],p[1],p[2]+depth]);face(a.slice().reverse(),mat);face(b,mat);
    for(let i=0;i<a.length;i++)face([a[i],a[(i+1)%a.length],b[(i+1)%a.length],b[i]],mat);
  }
  function visor(points,z=.76){plate(points,z,.065,'dark')}
  function earpieces(big=false){for(const s of [-1,1]){tube([s*.75,-.16,-.03],[s*(big?1.02:.92),-.16,-.03],big?.28:.22,big?.26:.18,14,'panel');tube([s*.91,-.16,-.03],[s*.98,-.16,-.03],.13,.13,12,'bright')}}
  function vents(x,y,z,n=4){for(let i=0;i<n;i++)box(x+(i-(n-1)/2)*.105,y,z,.042,.10,.04,'dark')}
  model('helmet','Patrol armor helmet',()=>{
    helmetShell(0);earpieces();
    plate([[-.77,.32],[.77,.32],[.68,.15],[-.68,.15]],.72,.13,'panel');
    visor([[-.70,.13],[-.08,.06],[-.17,-.15],[-.54,-.14],[-.71,-.04]],.79);
    visor([[.70,.13],[.08,.06],[.17,-.15],[.54,-.14],[.71,-.04]],.79);
    plate([[-.10,.03],[.10,.03],[.34,-.48],[.19,-.71],[-.19,-.71],[-.34,-.48]],.71,.19);
    visor([[-.20,-.41],[.20,-.41],[.15,-.58],[-.15,-.58]],.92);vents(0,-.49,.995,3);
    for(const s of [-1,1]){plate([[s*.24,-.22],[s*.72,-.12],[s*.69,-.58],[s*.37,-.72]],.62,.16,'panel');tube([s*.37,-.65,.41],[s*.43,-.53,.79],.14,.14,12,'bright')}
  });
  model('helmet','Scout armor helmet',()=>{
    helmetShell(1);earpieces(true);
    plate([[-.78,.42],[.78,.42],[.68,.10],[-.68,.10]],.77,.25,'metal');
    visor([[-.71,.16],[.71,.16],[.57,-.13],[.25,-.26],[-.25,-.26],[-.57,-.13]],.89);
    plate([[-.58,-.27],[.58,-.27],[.44,-.72],[-.44,-.72]],.73,.24,'metal');
    plate([[-.24,-.36],[.24,-.36],[.27,-.61],[-.27,-.61]],.96,.12,'panel');vents(0,-.50,1.1,3);
    for(const s of [-1,1])plate([[s*.52,-.16],[s*.78,-.06],[s*.72,-.62],[s*.44,-.72]],.62,.16,'panel');
  });
  model('helmet','Cold-weather armor helmet',()=>{
    helmetShell(2);plate([[-.79,.29],[.79,.29],[.68,.04],[-.68,.04]],.72,.15,'metal');
    visor([[-.62,.03],[.62,.03],[.60,-.12],[-.60,-.12]],.80);
    plate([[-.59,-.15],[.59,-.15],[.69,-.95],[-.69,-.95]],.65,.2,'panel');
    plate([[-.23,-.25],[.23,-.25],[.30,-.92],[-.30,-.92]],.84,.10,'metal');
    for(const s of [-1,1]){plate([[s*.35,-.19],[s*.78,-.17],[s*.84,-.95],[s*.57,-.97]],.60,.17,'metal');for(let i=0;i<3;i++)box(s*(.37+i*.085),-.65,.86,.035,.35,.04,'dark')}
    vents(0,-.74,.97,3);
  });
  model('helmet','Desert armor helmet',()=>{
    helmetShell(3);earpieces(true);
    plate([[-.83,.33],[.83,.33],[.73,.17],[-.73,.17]],.74,.19,'panel');
    visor([[-.74,.11],[-.10,.09],[-.20,-.14],[-.62,-.15]],.82);
    visor([[.74,.11],[.10,.09],[.20,-.14],[.62,-.15]],.82);
    plate([[-.20,.01],[.20,.01],[.35,-.48],[.21,-.75],[-.21,-.75],[-.35,-.48]],.73,.2);
    visor([[-.23,-.37],[.23,-.37],[.19,-.60],[-.19,-.60]],.94);
    vents(0,-.48,1.012,4);
    for(const s of [-1,1]){plate([[s*.27,-.26],[s*.78,-.16],[s*.72,-.68],[s*.34,-.79]],.62,.16,'panel');tube([s*.50,-.64,.39],[s*.48,-.54,.86],.17,.17,14,'bright');box(s*.61,.47,.55,.21,.08,.18,'dark')}
    tube([.81,.0,-.22],[.81,1.19,-.22],.032,.025,8,'bright');
  });
  model('helmet','Heavy assault armor helmet',()=>{
    helmetShell(4);earpieces();
    plate([[-.78,.35],[.78,.35],[.76,.12],[-.76,.12]],.73,.19);
    visor([[-.72,.09],[.72,.09],[.69,-.09],[.27,-.18],[.13,-.09],[-.13,-.09],[-.27,-.18],[-.69,-.09]],.82);
    plate([[-.62,-.18],[.62,-.18],[.62,-.52],[.35,-.75],[-.35,-.75],[-.62,-.52]],.64,.26,'metal');
    visor([[-.34,-.32],[.34,-.32],[.29,-.48],[-.29,-.48]],.90);
    for(const s of [-1,1]){plate([[s*.54,-.14],[s*.79,-.09],[s*.74,-.64],[s*.49,-.72]],.64,.13,'panel');vents(s*.38,-.58,.91,3)}
    box(0,-.71,.58,.48,.12,.24,'bright');
  });
  return M;
})();
