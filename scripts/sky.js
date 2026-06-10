// ============================================================
// SKY CANVAS — render loop, background stars, nebula, shooting stars
// ============================================================
const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');
let W = window.innerWidth, H = window.innerHeight, DPR = Math.min(window.devicePixelRatio||1, 2);

function resize(){
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = W*DPR; canvas.height = H*DPR;
  canvas.style.width = W+"px"; canvas.style.height = H+"px";
  ctx.setTransform(DPR,0,0,DPR,0,0);
}
window.addEventListener('resize', resize); resize();

// Background decorative stars
const BG_STARS = [];
for(let i=0;i<560;i++){
  BG_STARS.push({
    x:(Math.random()-0.5)*4500,
    y:(Math.random()-0.5)*3300,
    r:Math.random()*0.95+0.15,
    tw:Math.random()*Math.PI*2,
    sp:0.3+Math.random()*1.4,
    layer:Math.random()<0.45?0.35:(Math.random()<0.7?0.55:0.8),
    hue:Math.random()<0.15 ? "rgba(255,220,200," : (Math.random()<0.3 ? "rgba(220,230,255," : "rgba(255,255,255,")
  });
}

// Camera & view state (shared with interactions.js)
const view = { x:0, y:0, scale:0.82, tx:0, ty:0, tscale:0.82 };
const camera = {
  toScreen(wx, wy){ return [ wx*view.scale + view.x + W/2, wy*view.scale + view.y + H/2 ]; },
  toWorld(sx, sy){ return [ (sx - W/2 - view.x)/view.scale, (sy - H/2 - view.y)/view.scale ]; }
};

const TRAIL = [];
let mouseX = W/2, mouseY = H/2;

// Shooting stars
const SHOOTING = [];
function spawnShooting(){
  const startX = Math.random()*W*1.1 - 50;
  const startY = -20 - Math.random()*60;
  SHOOTING.push({ x:startX, y:startY, vx:5+Math.random()*5, vy:2+Math.random()*4, age:0, trail:[] });
}
setInterval(()=>{ if(Math.random()<0.55) spawnShooting(); }, 4800);

// Nebula puffs
const NEBULAS = [
  {x:-480, y:-200, r:500, c:"rgba(130,70,190,0.10)"},
  {x:420,  y:180,  r:520, c:"rgba(60,120,210,0.10)"},
  {x:-160, y:320,  r:420, c:"rgba(210,110,170,0.08)"},
  {x:360,  y:-260, r:400, c:"rgba(90,140,230,0.08)"},
  {x:0,    y:0,    r:680, c:"rgba(80,90,160,0.04)"},
];

// Shared interaction state (written by interactions.js, read by draw)
let activeStarId = null;
let hoverStarId  = null;
let hoverConstId = null;
let showConstellations = true;
let showNebula = true;
let hintHidden = false;

function hexA(hex, a){
  const h = hex.replace('#','');
  const r = parseInt(h.substr(0,2),16), g = parseInt(h.substr(2,2),16), b = parseInt(h.substr(4,2),16);
  return `rgba(${r},${g},${b},${a})`;
}

// ============================================================
// MAIN DRAW LOOP
// ============================================================
function draw(t){
  // Smooth camera
  view.x += (view.tx - view.x)*0.08;
  view.y += (view.ty - view.y)*0.08;
  view.scale += (view.tscale - view.scale)*0.08;

  // Compass needle
  const ang = Math.atan2(view.y, view.x) * 180/Math.PI;
  document.getElementById('needle').setAttribute('transform', `rotate(${-ang*0.4} 50 50)`);

  ctx.clearRect(0,0,W,H);

  // Nebula
  if(showNebula){
    NEBULAS.forEach(n=>{
      const [sx,sy] = camera.toScreen(n.x, n.y);
      const nr = n.r * view.scale;
      const g = ctx.createRadialGradient(sx,sy,0,sx,sy,nr);
      g.addColorStop(0, n.c);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0,0,W,H);
    });
  }

  // Background parallax stars
  BG_STARS.forEach(s=>{
    const sx = s.x*view.scale*s.layer + view.x*s.layer + W/2;
    const sy = s.y*view.scale*s.layer + view.y*s.layer + H/2;
    if(sx<-10||sx>W+10||sy<-10||sy>H+10) return;
    s.tw += 0.018*s.sp;
    const alpha = 0.3 + 0.4*Math.sin(s.tw);
    ctx.fillStyle = `${s.hue}${(alpha*s.layer).toFixed(3)})`;
    ctx.beginPath(); ctx.arc(sx, sy, s.r*s.layer*1.4, 0, Math.PI*2); ctx.fill();
  });

  // Constellation lines
  if(showConstellations){
    CONSTELLATIONS.forEach(c=>{
      const isHot = c.id === hoverConstId || c.stars.some(s=>s.id===activeStarId) || c.stars.some(s=>s.id===hoverStarId);
      const baseAlpha = isHot ? 0.55 : 0.16;
      ctx.lineWidth = isHot ? 1.2 : 0.6;
      c.lines.forEach(([a,b])=>{
        const sa = c.stars[a], sb = c.stars[b];
        const [ax,ay] = camera.toScreen(sa._cx, sa._cy);
        const [bx,by] = camera.toScreen(sb._cx, sb._cy);
        const grad = ctx.createLinearGradient(ax,ay,bx,by);
        grad.addColorStop(0, `rgba(255,255,255,${baseAlpha})`);
        grad.addColorStop(0.5, isHot ? `rgba(244,196,48,${baseAlpha*0.85})` : `rgba(180,200,255,${baseAlpha*0.6})`);
        grad.addColorStop(1, `rgba(255,255,255,${baseAlpha})`);
        ctx.strokeStyle = grad;
        ctx.beginPath(); ctx.moveTo(ax,ay); ctx.lineTo(bx,by); ctx.stroke();
      });
    });
  }

  // Main story stars
  const time = t*0.001;
  ALL_STARS.forEach(s=>{
    const [sx, sy] = camera.toScreen(s._cx, s._cy);
    if(sx<-80||sx>W+80||sy<-80||sy>H+80) return;
    const isActive = s.id===activeStarId;
    const isHover  = s.id===hoverStarId;
    const pulse   = isActive ? (1.0 + Math.sin(time*3.5)*0.35) : 1.0;
    const twinkle = 1 + Math.sin(time*1.6 + (s._cx + s._cy)*0.01) * 0.06;
    const baseR   = (2.2 + s.mag*3.5) * view.scale * pulse * twinkle;
    const color   = CONST_COLOR[s.color] || "#fff";

    // Glow halo — much more visible now
    const glowR = baseR * 10;
    const g = ctx.createRadialGradient(sx,sy,0,sx,sy,glowR);
    const glowA = isActive ? 0.75 : (isHover ? 0.55 : 0.38);
    g.addColorStop(0,   hexA(color, glowA));
    g.addColorStop(0.3, hexA(color, glowA * 0.55));
    g.addColorStop(1,   "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(sx, sy, glowR, 0, Math.PI*2); ctx.fill();

    // Core — gradient: white hot center → vivid color at edge
    const cg = ctx.createRadialGradient(sx, sy, 0, sx, sy, baseR);
    cg.addColorStop(0,    "#ffffff");
    cg.addColorStop(0.42, hexA(color, 1.0));
    cg.addColorStop(1,    hexA(color, 0.85));
    ctx.fillStyle = cg;
    ctx.beginPath(); ctx.arc(sx, sy, baseR, 0, Math.PI*2); ctx.fill();

    // Diffraction spikes for bright stars
    if(s.mag > 1.15){
      const spikeLen = baseR * (isActive ? 9 : 5.2);
      ctx.strokeStyle = hexA(color, isActive ? 0.5 : 0.22);
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(sx-spikeLen, sy); ctx.lineTo(sx+spikeLen, sy);
      ctx.moveTo(sx, sy-spikeLen); ctx.lineTo(sx, sy+spikeLen);
      ctx.stroke();
      if(isActive){
        const d = spikeLen*0.55;
        ctx.strokeStyle = hexA(color, 0.25);
        ctx.beginPath();
        ctx.moveTo(sx-d, sy-d); ctx.lineTo(sx+d, sy+d);
        ctx.moveTo(sx-d, sy+d); ctx.lineTo(sx+d, sy-d);
        ctx.stroke();
      }
    }

    // Active orbit ring
    if(isActive){
      ctx.strokeStyle = hexA(color, 0.4);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(sx, sy, baseR*3.5 + Math.sin(time*2)*4, 0, Math.PI*2);
      ctx.stroke();
    }
  });

  // Shooting stars
  for(let i=SHOOTING.length-1;i>=0;i--){
    const ss = SHOOTING[i];
    ss.age += 1/60;
    ss.x += ss.vx; ss.y += ss.vy;
    ss.trail.push({x:ss.x, y:ss.y});
    if(ss.trail.length>26) ss.trail.shift();
    ctx.lineCap = "round";
    for(let j=1;j<ss.trail.length;j++){
      const a = (j/ss.trail.length);
      ctx.strokeStyle = `rgba(255,250,225,${a*0.85})`;
      ctx.lineWidth = a*2.6;
      ctx.beginPath(); ctx.moveTo(ss.trail[j-1].x, ss.trail[j-1].y); ctx.lineTo(ss.trail[j].x, ss.trail[j].y); ctx.stroke();
    }
    if(ss.x > W+50 || ss.y > H+50) SHOOTING.splice(i,1);
  }

  // Cursor gold trail
  TRAIL.push({x:mouseX, y:mouseY});
  if(TRAIL.length>28) TRAIL.shift();
  ctx.lineCap = "round";
  for(let i=1;i<TRAIL.length;i++){
    const a = (i/TRAIL.length);
    ctx.strokeStyle = `rgba(244,196,48,${a*0.45})`;
    ctx.lineWidth = a*3;
    ctx.beginPath(); ctx.moveTo(TRAIL[i-1].x, TRAIL[i-1].y); ctx.lineTo(TRAIL[i].x, TRAIL[i].y); ctx.stroke();
  }

  // Sync active constellation in index sidebar
  document.querySelectorAll('.index li').forEach(li=>{
    const id = hoverConstId || (activeStarId && ALL_STARS.find(s=>s.id===activeStarId)?.constId);
    li.classList.toggle('active', li.dataset.id === id);
  });

  requestAnimationFrame(draw);
}
requestAnimationFrame(draw);
