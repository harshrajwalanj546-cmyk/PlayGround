(() => {
  'use strict';
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const mini = document.getElementById('minimap'), mctx = mini.getContext('2d');
  const bigmap = document.getElementById('bigmap'), bctx = bigmap.getContext('2d');
  const $ = id => document.getElementById(id);
  const W = 3600, H = 2500;
  const roads = [
    [[200,930],[410,915],[610,925],[800,900],[1010,900],[1220,860],[1450,790],[1660,690],[1840,585],[2040,495],[2240,490],[2420,580],[2500,750],[2430,940],[2500,1120],[2670,1280],[2910,1410],[3170,1500],[3400,1540]],
    [[190,930],[300,1150],[510,1280],[760,1300],[980,1190],[1130,1020],[1220,860]],
    [[610,925],[600,700],[780,520],[1000,470],[1190,570],[1220,860]],
    [[800,900],[790,720],[920,620],[1110,630],[1260,740],[1220,860]],
    [[1010,900],[1160,1040],[1400,1120],[1640,1050],[1790,900],[1840,740],[1840,585]],
    [[1840,585],[1960,730],[2130,850],[2430,940]],
    [[2430,940],[2640,900],[2830,1010],[2910,1210],[2910,1410]],
    [[2670,1280],[2510,1480],[2470,1680],[2670,1810],[2940,1790],[3170,1660],[3170,1500]],
    [[1400,1120],[1530,1350],[1760,1450],[2020,1400],[2250,1310],[2500,1120]],
    [[760,1300],[820,1530],[1050,1660],[1260,1600],[1400,1430],[1400,1120]],
    [[2040,495],[2180,300],[2400,220],[2640,320],[2750,510],[2640,680],[2420,580]],
    [[2240,490],[2260,720],[2130,850]]
  ];
  const race = [[830,900],[1190,864],[1500,765],[1835,590],[2045,492],[2300,530],[2470,670],[2455,930],[2550,1170],[2830,1370],[3140,1490],[2910,1410],[2650,1260],[2470,1110],[2240,1310],[1980,1410],[1750,1440],[1430,1120],[1190,1050]];
  const districts = [
    {name:'PUNE · OLD CITY',x:790,y:900,r:610},
    {name:'LONAVALA · GHATS',x:2270,y:470,r:520},
    {name:'MUMBAI · COASTAL',x:2920,y:1550,r:690}
  ];
  const colors = ['#ed5d39','#25b9a2','#f2bd47','#677ee8','#e8e5d7'];
  const rides = [
    {name:'MONSOON GT',label:'SPORT HATCH',kind:'car',max:690,accel:270,turn:2.55,grip:1,color:colors[0],emoji:'🏎',drive:'RWD'},
    {name:'GHAT RUNNER',label:'STREET BIKE',kind:'bike',max:820,accel:330,turn:3.0,grip:.82,color:colors[1],emoji:'🏍',drive:'RWD'},
    {name:'KONKAN SPRINT',label:'RALLY COUPE',kind:'car',max:760,accel:245,turn:2.25,grip:1.16,color:colors[2],emoji:'🏎',drive:'AWD'}
  ];
  const player = {x:830,y:900,a:0,speed:0,damage:0,nitro:1,ride:0,color:colors[0],cash:2450};
  const camera = {x:player.x,y:player.y,zoom:1};
  const keys = Object.create(null), touch = {left:false,right:false,throttle:false,brake:false,boost:false};
  let started=false, last=performance.now(), elapsed=0, checkpoints=0, toastTimer=0, collisionLock=0, wreckLock=0, cashPickups=[];
  let traffic=[];
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const dist=(x1,y1,x2,y2)=>Math.hypot(x1-x2,y1-y2);
  const rand=(n)=>{let x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x)};
  function resize(){const d=Math.min(window.devicePixelRatio||1,2),w=innerWidth,h=innerHeight;canvas.width=Math.floor(w*d);canvas.height=Math.floor(h*d);ctx.setTransform(d,0,0,d,0,0);}
  window.addEventListener('resize',resize);resize();
  function roadDistance(x,y){let best=1e9;for(const road of roads){for(let i=1;i<road.length;i++){const a=road[i-1],b=road[i],dx=b[0]-a[0],dy=b[1]-a[1],t=clamp(((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy),0,1);best=Math.min(best,Math.hypot(x-a[0]-dx*t,y-a[1]-dy*t));}}return best;}
  function districtAt(x,y){let best=districts[0],d=1e9;for(const a of districts){const n=dist(x,y,a.x,a.y);if(n<d){d=n;best=a;}}return best;}
  function pointOnPath(path,t){let lengths=[],total=0;for(let i=1;i<path.length;i++){let l=dist(path[i-1][0],path[i-1][1],path[i][0],path[i][1]);lengths.push(l);total+=l;}let d=((t%1)+1)%1*total;for(let i=0;i<lengths.length;i++){if(d<=lengths[i]){let f=d/lengths[i],a=path[i],b=path[i+1];return {x:a[0]+(b[0]-a[0])*f,y:a[1]+(b[1]-a[1])*f,a:Math.atan2(b[1]-a[1],b[0]-a[0])};}d-=lengths[i];}return {x:path[0][0],y:path[0][1],a:0};}
  function initTraffic(){traffic=[];for(let i=0;i<10;i++){let lane=i%2?1:-1;traffic.push({path:i<6?roads[i%6]:roads[6+(i%6)],t:(i*.147)%1,speed:105+rand(i)*65,lane,paint:['#e8e1c8','#4387a5','#cf6f3a','#d2b94d','#dad8ce'][i%5],hit:0});}}
  initTraffic();
  for(let i=0;i<14;i++){const p=pointOnPath(race,(i+.45)/14);cashPickups.push({x:p.x+((i%3)-1)*34,y:p.y+((i%2)?28:-28),taken:false,spin:rand(i)*6});}
  function pathStroke(c,path,width,color){c.beginPath();c.moveTo(path[0][0],path[0][1]);for(let i=1;i<path.length;i++)c.lineTo(path[i][0],path[i][1]);c.lineWidth=width;c.strokeStyle=color;c.lineCap='round';c.lineJoin='round';c.stroke();}
  function drawTerrain(){
    ctx.fillStyle='#809a62';ctx.fillRect(0,0,W,H);
    // rich fields and scrub patches
    for(let i=0;i<1150;i++){let x=rand(i+4)*W,y=rand(i+2000)*H;if(x>3180&&y>500&&y<2200)continue;const s=8+rand(i+77)*45;ctx.fillStyle=i%4===0?'rgba(181,186,116,.15)':i%3===0?'rgba(49,83,50,.11)':'rgba(222,207,145,.08)';ctx.beginPath();ctx.ellipse(x,y,s*1.7,s*.72,rand(i+9)*3,0,Math.PI*2);ctx.fill();}
    // Arabian sea & foamy shoreline
    ctx.fillStyle='#477f80';ctx.beginPath();ctx.moveTo(3300,0);ctx.lineTo(W,0);ctx.lineTo(W,H);ctx.lineTo(3270,H);ctx.lineTo(3200,2140);ctx.lineTo(3290,1930);ctx.lineTo(3225,1770);ctx.lineTo(3300,1570);ctx.lineTo(3225,1400);ctx.lineTo(3300,1210);ctx.lineTo(3250,1000);ctx.lineTo(3320,820);ctx.lineTo(3260,620);ctx.lineTo(3310,430);ctx.closePath();ctx.fill();
    ctx.fillStyle='rgba(185,211,172,.56)';ctx.beginPath();ctx.moveTo(3300,0);ctx.lineTo(3320,430);ctx.lineTo(3260,620);ctx.lineTo(3320,820);ctx.lineTo(3250,1000);ctx.lineTo(3300,1210);ctx.lineTo(3225,1400);ctx.lineTo(3300,1570);ctx.lineTo(3225,1770);ctx.lineTo(3290,1930);ctx.lineTo(3270,2140);ctx.lineTo(3300,H);ctx.lineTo(3265,H);ctx.lineTo(3217,2140);ctx.lineTo(3240,1930);ctx.lineTo(3185,1770);ctx.lineTo(3230,1570);ctx.lineTo(3175,1400);ctx.lineTo(3240,1210);ctx.lineTo(3190,1000);ctx.lineTo(3260,820);ctx.lineTo(3200,620);ctx.lineTo(3250,430);ctx.lineTo(3235,0);ctx.closePath();ctx.fill();
    // hill range in the Ghats
    for(let i=0;i<20;i++){let x=1880+i*61,y=150+Math.sin(i*.68)*120;ctx.fillStyle=i%2?'#607c54':'#708b5a';ctx.beginPath();ctx.ellipse(x,y,145,55+rand(i+99)*22,-.1,0,Math.PI*2);ctx.fill();ctx.strokeStyle='rgba(196,199,139,.24)';ctx.lineWidth=2;ctx.beginPath();ctx.arc(x-15,y-4,75,3.55,5.75);ctx.stroke();}
    // farms, orchards and grove dots
    for(let i=0;i<160;i++){let x=rand(i+300)*W,y=rand(i+800)*H;if(roadDistance(x,y)<150||x>3180)continue;let r=5+rand(i+1000)*7;ctx.fillStyle=i%3?'#3e6341':'#9daf6d';ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();ctx.fillStyle='#a7b67a';ctx.beginPath();ctx.arc(x-2,y-2,r*.46,0,Math.PI*2);ctx.fill();}
    // roads: warm shoulders, asphalt, subtle edge, dashed centre line
    for(const road of roads){pathStroke(ctx,road,110,'#baa98b');pathStroke(ctx,road,100,'#d7c8a9');pathStroke(ctx,road,88,'#454a46');pathStroke(ctx,road,2,'rgba(230,225,199,.18)');ctx.setLineDash([22,22]);pathStroke(ctx,road,2.1,'rgba(245,233,196,.66)');ctx.setLineDash([]);}
    // city roads get a dotted, painted rhythm
    ctx.fillStyle='rgba(242,229,187,.36)';for(const road of roads.slice(1,5)){for(let i=1;i<road.length;i++){const a=road[i-1],b=road[i],len=dist(...a,...b),n=Math.floor(len/85);for(let j=1;j<n;j++){let t=j/n,x=a[0]+(b[0]-a[0])*t,y=a[1]+(b[1]-a[1])*t;ctx.fillRect(x-2,y-1,4,2);}}}
    // low-rise city blocks, placed away from the carriageway
    const centers=[[790,900,520,490,86],[2920,1540,400,320,58]];
    centers.forEach((c,ci)=>{for(let i=0;i<c[4];i++){let x=c[0]+(rand(i+ci*800)-.5)*c[2]*2,y=c[1]+(rand(i+ci*900+31)-.5)*c[3]*2;if(roadDistance(x,y)<95)continue;const w=30+rand(i+81)*50,h=27+rand(i+112)*44;if(x>3210)continue;ctx.fillStyle='rgba(27,39,31,.18)';ctx.fillRect(x-w/2+6,y-h/2+7,w,h);ctx.fillStyle=ci===0?['#c6a889','#d1bd98','#ad9a81','#ddc9a9'][i%4]:['#d4ba91','#b0aa8d','#d5d0b6'][i%3];ctx.fillRect(x-w/2,y-h/2,w,h);ctx.fillStyle='rgba(91,106,82,.35)';ctx.fillRect(x-w/2+4,y-h/2+4,Math.max(4,w-8),4);ctx.fillStyle='rgba(81,103,92,.62)';for(let j=0;j<Math.floor(w/14);j++)ctx.fillRect(x-w/2+6+j*14,y-h/2+12,5,5);if(i%5===0){ctx.fillStyle='#e4c85e';ctx.fillRect(x-w/2+4,y+h/2-4,7,2);}}});
    // Mumbai palm-lined esplanade
    for(let i=0;i<13;i++){let x=2820+(i%4)*65,y=1170+Math.floor(i/4)*75;if(roadDistance(x,y)>120){ctx.fillStyle='#554638';ctx.fillRect(x-2,y-10,4,18);ctx.fillStyle='#527b4b';ctx.beginPath();ctx.arc(x,y-13,11,0,Math.PI*2);ctx.fill();}}
    // district typography
    ctx.textAlign='center';ctx.font='700 36px Barlow Condensed, sans-serif';ctx.fillStyle='rgba(248,238,204,.76)';ctx.fillText('P U N E',790,557);ctx.font='10px DM Mono, monospace';ctx.fillStyle='rgba(244,235,207,.58)';ctx.fillText('THE OLD PETHS',790,577);
    ctx.font='700 28px Barlow Condensed, sans-serif';ctx.fillStyle='rgba(241,234,193,.8)';ctx.fillText('L O N A V A L A',2280,95);ctx.font='9px DM Mono, monospace';ctx.fillStyle='rgba(238,232,193,.6)';ctx.fillText('WESTERN GHATS',2280,114);
    ctx.font='700 29px Barlow Condensed, sans-serif';ctx.fillStyle='rgba(236,232,206,.79)';ctx.fillText('M U M B A I',2910,1900);ctx.font='9px DM Mono, monospace';ctx.fillText('KONKAN COAST',2910,1918);
    // roadside posts
    for(let i=0;i<race.length;i++){let p=race[i];ctx.fillStyle='#eee6c8';ctx.fillRect(p[0]-3,p[1]-53,6,9);ctx.fillStyle='#e9814e';ctx.fillRect(p[0]-3,p[1]-53,6,3);}
  }
  function drawRide(x,y,a,color,kind,scale=1){ctx.save();ctx.translate(x,y);ctx.rotate(a);ctx.scale(scale,scale);ctx.fillStyle='rgba(17,21,17,.4)';ctx.beginPath();ctx.ellipse(-1,6,30,17,0,0,Math.PI*2);ctx.fill();
    if(kind==='bike'){
      ctx.fillStyle='#191d1b';ctx.beginPath();ctx.ellipse(-20,0,4.8,11,0,0,Math.PI*2);ctx.ellipse(20,0,4.8,11,0,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle='#d9d7c5';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-20,0);ctx.lineTo(-7,1);ctx.lineTo(8,-1);ctx.lineTo(20,0);ctx.stroke();
      ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(-12,-5);ctx.lineTo(5,-7);ctx.lineTo(14,-4);ctx.lineTo(6,5);ctx.lineTo(-7,5);ctx.closePath();ctx.fill();
      ctx.fillStyle='#2e3b38';ctx.beginPath();ctx.ellipse(0,-1,7,4,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#f9e69a';ctx.beginPath();ctx.arc(17,-1,2.5,0,Math.PI*2);ctx.fill();ctx.fillStyle='#e46954';ctx.fillRect(-18,-3,3,6);
    } else {
      ctx.fillStyle='#151a18';ctx.fillRect(-20,-14,12,4);ctx.fillRect(8,-14,12,4);ctx.fillRect(-20,10,12,4);ctx.fillRect(8,10,12,4);
      ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(-28,-10);ctx.quadraticCurveTo(-25,-15,-15,-15);ctx.lineTo(17,-14);ctx.quadraticCurveTo(25,-12,28,-7);ctx.lineTo(29,8);ctx.quadraticCurveTo(26,14,17,14);ctx.lineTo(-17,14);ctx.quadraticCurveTo(-26,12,-29,7);ctx.closePath();ctx.fill();
      ctx.fillStyle='rgba(20,38,43,.86)';ctx.beginPath();ctx.moveTo(-13,-11);ctx.lineTo(8,-11);ctx.lineTo(17,-7);ctx.lineTo(17,7);ctx.lineTo(8,11);ctx.lineTo(-13,11);ctx.closePath();ctx.fill();
      ctx.strokeStyle='rgba(208,227,218,.35)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(-1,-10);ctx.lineTo(-1,10);ctx.stroke();
      ctx.fillStyle='#fff0bb';ctx.fillRect(25,-8,3,5);ctx.fillRect(25,4,3,5);ctx.fillStyle='#ef5140';ctx.fillRect(-28,-7,3,4);ctx.fillRect(-28,3,3,4);
      ctx.fillStyle='rgba(255,255,255,.16)';ctx.fillRect(-16,-13,22,2);
    }
    ctx.restore();}
  function drawCheckpoint(p,idx){const active=idx===checkpoints%race.length, pulse=(Math.sin(elapsed*3)+1)/2;ctx.save();ctx.translate(p[0],p[1]);ctx.strokeStyle=active?`rgba(218,244,107,${.55+pulse*.4})`:'rgba(231,214,139,.5)';ctx.lineWidth=active?5:3;ctx.beginPath();ctx.arc(0,0,active?37+pulse*5:24,0,Math.PI*2);ctx.stroke();ctx.fillStyle=active?'rgba(218,244,107,.13)':'rgba(231,214,139,.08)';ctx.beginPath();ctx.arc(0,0,active?31+pulse*4:19,0,Math.PI*2);ctx.fill();if(active){ctx.fillStyle='#e4ff91';ctx.beginPath();ctx.moveTo(-5,-52);ctx.lineTo(15,-52);ctx.lineTo(15,-43);ctx.lineTo(29,-43);ctx.lineTo(5,-22);ctx.lineTo(5,-38);ctx.lineTo(-5,-38);ctx.closePath();ctx.fill();}ctx.restore();}
  function drawPickup(p){if(p.taken)return;const bob=Math.sin(elapsed*3+p.spin)*3;ctx.save();ctx.translate(p.x,p.y+bob);ctx.fillStyle='rgba(12,18,14,.28)';ctx.beginPath();ctx.ellipse(0,8,12,5,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#efd16d';ctx.beginPath();ctx.arc(0,0,9,0,Math.PI*2);ctx.fill();ctx.fillStyle='#8c7236';ctx.font='bold 11px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('₹',0,1);ctx.restore();}
  function draw(){const w=innerWidth,h=innerHeight;ctx.clearRect(0,0,w,h);ctx.save();ctx.translate(w/2,h/2);ctx.scale(camera.zoom,camera.zoom);ctx.translate(-camera.x,-camera.y);drawTerrain();
    for(let i=0;i<race.length;i++)drawCheckpoint(race[i],i);
    cashPickups.forEach(drawPickup);
    for(const t of traffic){const p=pointOnPath(t.path,t.t);const offset=t.lane*22;drawRide(p.x-Math.sin(p.a)*offset,p.y+Math.cos(p.a)*offset,p.a,t.paint,'car',.8);}
    // the luminous route is a subtle guide, not a minimap substitute
    ctx.save();ctx.setLineDash([8,17]);pathStroke(ctx,race,2.5,'rgba(223,239,155,.30)');ctx.restore();
    drawRide(player.x,player.y,player.a,player.color,rides[player.ride].kind,1.14);
    ctx.restore();drawMini();}
  function mapCanvas(c,w,h,large=false){c.clearRect(0,0,w,h);c.fillStyle='#263b2e';c.fillRect(0,0,w,h);let pad=large?30:8,s=Math.min((w-pad*2)/W,(h-pad*2)/H),ox=(w-W*s)/2,oy=(h-H*s)/2;c.save();c.translate(ox,oy);c.scale(s,s);c.fillStyle='#65834f';c.fillRect(0,0,W,H);c.fillStyle='#397277';c.beginPath();c.moveTo(3300,0);c.lineTo(W,0);c.lineTo(W,H);c.lineTo(3270,H);c.lineTo(3200,2140);c.lineTo(3290,1930);c.lineTo(3225,1770);c.lineTo(3300,1570);c.lineTo(3225,1400);c.lineTo(3300,1210);c.lineTo(3250,1000);c.lineTo(3320,820);c.lineTo(3260,620);c.lineTo(3310,430);c.closePath();c.fill();for(const r of roads){pathStroke(c,r,86,'#aaa184');pathStroke(c,r,72,'#3f4943');}pathStroke(c,race,13,'rgba(211,210,151,.55)');if(large){c.font='700 100px Barlow Condensed, sans-serif';c.fillStyle='#f0e9ce';c.textAlign='center';c.fillText('P U N E',790,557);c.fillText('L O N A V A L A',2280,100);c.fillText('M U M B A I',2910,1900);for(let i=0;i<race.length;i++){c.fillStyle='#d8f46b';c.beginPath();c.arc(race[i][0],race[i][1],25,0,Math.PI*2);c.fill();}}c.beginPath();c.arc(player.x,player.y,large?38:43,0,Math.PI*2);c.fillStyle='#d8f46b';c.shadowColor='#d8f46b';c.shadowBlur=large?100:60;c.fill();c.shadowBlur=0;c.restore();}
  function drawMini(){mapCanvas(mctx,mini.width,mini.height,false);if($('map-overlay').classList.contains('open'))mapCanvas(bctx,bigmap.width,bigmap.height,true);}
  function notify(msg){const el=$('toast');el.textContent=msg;el.classList.add('show');toastTimer=2.2;}
  function swapRide(dir=1){player.ride=(player.ride+dir+rides.length)%rides.length;player.speed*=.68;player.damage=Math.max(0,player.damage-5);syncRide();notify(`${rides[player.ride].name} · READY TO ROLL`);}
  function syncRide(){const r=rides[player.ride];$('vehicle-label').textContent=r.label;$('drive-tag').textContent=r.drive;$('garage-name').textContent=r.name;$('garage-emoji').textContent=r.emoji;$('garage-spec').textContent=`${r.label} · ${r.drive}`;}
  function update(dt){elapsed+=dt;if(!started)return;const r=rides[player.ride];const forward=keys.KeyW||keys.ArrowUp||touch.throttle;const reverse=keys.KeyS||keys.ArrowDown||touch.brake;const left=keys.KeyA||keys.ArrowLeft||touch.left;const right=keys.KeyD||keys.ArrowRight||touch.right;const boost=(keys.Space||touch.boost)&&player.nitro>0.01&&forward;
    let accel=r.accel*(1-player.damage*.007);if(forward)player.speed+=accel*(boost?1.8:1)*dt;else if(reverse)player.speed-=accel*.72*dt;else player.speed*=Math.pow(.985,dt*60);
    player.speed=clamp(player.speed,-r.max*.22,r.max*(boost?1.23:1));if(boost)player.nitro=Math.max(0,player.nitro-.27*dt);else player.nitro=Math.min(1,player.nitro+.045*dt);
    let steer=(right?1:0)-(left?1:0);let steerPower=(.2+Math.min(Math.abs(player.speed)/200,1))*r.turn*(keys.ShiftLeft||keys.ShiftRight?.48:1);player.a+=steer*steerPower*dt*(player.speed<0?-1:1);
    if(keys.ShiftLeft||keys.ShiftRight)player.speed*=Math.pow(.96,dt*60);
    const oldx=player.x,oldy=player.y;player.x+=Math.cos(player.a)*player.speed*dt;player.y+=Math.sin(player.a)*player.speed*dt;
    player.x=clamp(player.x,70,W-80);player.y=clamp(player.y,90,H-70);
    const off=roadDistance(player.x,player.y);if(off>76){player.speed*=Math.pow(off>145?.965:.989,dt*60);if(Math.abs(player.speed)>270){player.damage=Math.min(100,player.damage+dt*.65);if(wreckLock<=0){notify('OFF-ROAD · WATCH YOUR LINE');wreckLock=5;}}}else player.damage=Math.max(0,player.damage-dt*.03);
    for(const t of traffic){t.t=(t.t+t.speed*dt/2600)%1;const p=pointOnPath(t.path,t.t),ox=p.x-Math.sin(p.a)*t.lane*22,oy=p.y+Math.cos(p.a)*t.lane*22;if(collisionLock<=0&&dist(player.x,player.y,ox,oy)<35){player.speed*=-.23;player.damage=Math.min(100,player.damage+6+Math.abs(player.speed)*.016);collisionLock=1.1;notify('CONTACT · VEHICLE DAMAGED');}}
    for(const p of cashPickups){if(!p.taken&&dist(player.x,player.y,p.x,p.y)<35){p.taken=true;player.cash+=100;$('cash').textContent=`₹ ${player.cash.toLocaleString('en-IN')}`;notify('₹ 100 · STREET CASH COLLECTED');}}
    const target=race[checkpoints%race.length];if(dist(player.x,player.y,target[0],target[1])<52){checkpoints++;player.cash+=250;$('cash').textContent=`₹ ${player.cash.toLocaleString('en-IN')}`;if(checkpoints%race.length===0){player.cash+=2000;$('mission-title').textContent='Circuit Champion';$('mission-copy').textContent='A clean lap. The whole city knows your name.';notify('CIRCUIT COMPLETE · ₹ 2,250 BONUS');}else notify(`CHECKPOINT ${String(checkpoints).padStart(2,'0')} · ₹ 250`);}
    collisionLock=Math.max(0,collisionLock-dt);wreckLock=Math.max(0,wreckLock-dt);toastTimer-=dt;if(toastTimer<=0)$('toast').classList.remove('show');
    camera.x+=(player.x-camera.x)*Math.min(1,dt*3.1);camera.y+=(player.y-camera.y)*Math.min(1,dt*3.1);camera.zoom+=(1-camera.zoom)*Math.min(1,dt*2);updateHUD(off,boost);
  }
  function updateHUD(off,boost){const kmh=Math.round(Math.abs(player.speed)*.43);$('speed').textContent=String(kmh).padStart(3,'0');$('speed-fill').style.width=`${Math.min(100,kmh/3.3)}%`;$('gear').textContent=kmh<3?'N':player.speed<0?'R':String(Math.min(6,Math.floor(kmh/37)+1));$('engine-status').textContent=`${Math.round(100-player.damage)}%`;$('grip-status').textContent=off>80?'LOW':Math.abs(player.speed)>360?'MED':'HIGH';$('nitro-fill').style.width=`${player.nitro*100}%`;$('nitro-text').textContent=boost?'BOOST':player.nitro>.95?'FULL':`${Math.round(player.nitro*100)}%`;$('district-name').textContent=districtAt(player.x,player.y).name;const p=race[checkpoints%race.length],d=Math.round(dist(player.x,player.y,p[0],p[1]));$('checkpoint-distance').textContent=`${d} m`;$('progress-fill').style.width=`${(checkpoints%race.length+1)/race.length*100}%`;$('progress-text').innerHTML=`${String(checkpoints%race.length+1).padStart(2,'0')} <span>/ 09</span>`;const mins=42+Math.floor(elapsed/90);$('clock').textContent=`${String(17+Math.floor(mins/60)).padStart(2,'0')}:${String(mins%60).padStart(2,'0')}`;}
  function frame(now){const dt=Math.min(.04,(now-last)/1000);last=now;update(dt);draw();requestAnimationFrame(frame);}requestAnimationFrame(frame);
  window.addEventListener('keydown',e=>{keys[e.code]=true;if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))e.preventDefault();if(e.repeat)return;if(e.code==='KeyQ')swapRide(-1);if(e.code==='KeyE')swapRide(1);if(e.code==='KeyM')toggleMap();if(e.code==='Escape'){closeOverlays();}});
  window.addEventListener('keyup',e=>keys[e.code]=false);
  $('start-button').addEventListener('click',()=>{started=true;$('start-screen').classList.add('hidden');notify('THE GRAND CIRCUIT · FOLLOW THE MARKERS');});
  $('vehicle-button').addEventListener('click',()=>swapRide(1));$('garage-button').addEventListener('click',()=>{$('garage-overlay').classList.add('open');});$('map-button').addEventListener('click',toggleMap);
  function toggleMap(){$('map-overlay').classList.toggle('open');drawMini();}function closeOverlays(){$('map-overlay').classList.remove('open');$('garage-overlay').classList.remove('open');}
  $('close-map').addEventListener('click',closeOverlays);$('close-garage').addEventListener('click',closeOverlays);
  document.querySelectorAll('.swatch').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('.swatch').forEach(x=>x.classList.remove('active'));b.classList.add('active');player.color=b.dataset.color;notify('FRESH COAT · LOOKING SHARP');}));
  $('repair-button').addEventListener('click',()=>{const cost=Math.max(0,Math.ceil(player.damage*3));if(player.cash<cost){notify('NOT ENOUGH CASH FOR SERVICE');return;}player.cash-=cost;player.damage=0;$('cash').textContent=`₹ ${player.cash.toLocaleString('en-IN')}`;$('repair-cost').textContent='₹ 0';notify('FULL SERVICE COMPLETE · GO GET ’EM');});
  document.querySelectorAll('.touch-controls button').forEach(b=>{const key=b.dataset.control;const down=e=>{e.preventDefault();touch[key]=true;if(!started){started=true;$('start-screen').classList.add('hidden');}};const up=e=>{e.preventDefault();touch[key]=false;};b.addEventListener('pointerdown',down);b.addEventListener('pointerup',up);b.addEventListener('pointercancel',up);b.addEventListener('pointerleave',up);});
  syncRide();$('cash').textContent=`₹ ${player.cash.toLocaleString('en-IN')}`;
})();
