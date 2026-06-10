// ============================================================
// INTERACTIONS — pan, zoom, click, touch, tools, keyboard
// ============================================================
const constLabelEl = document.getElementById('constLabel');
const starTipEl    = document.getElementById('starTip');

const IS_MOBILE = window.innerWidth <= 768 || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);

// Hit test: find the closest star to a screen point
function findStarAt(sx, sy){
  let best = null, bestD = Infinity;
  for(const s of ALL_STARS){
    const [px,py] = camera.toScreen(s._cx, s._cy);
    const dx = px-sx, dy = py-sy;
    const d2 = dx*dx+dy*dy;
    const hit = Math.max(IS_MOBILE ? 36 : 20, (2.2+s.mag*3.5)*view.scale*(IS_MOBILE ? 7 : 4));
    if(d2 < hit*hit && d2 < bestD){ best = s; bestD = d2; }
  }
  return best;
}

// ——— Mouse ———
let isPanning = false, lastPan = null, pannedDist = 0;

window.addEventListener('mousemove', e=>{
  mouseX = e.clientX; mouseY = e.clientY;
  cursorEl.style.left = mouseX+'px';
  cursorEl.style.top  = mouseY+'px';

  if(isPanning){
    const dx = e.clientX - lastPan.x;
    const dy = e.clientY - lastPan.y;
    view.tx += dx; view.ty += dy;
    pannedDist += Math.abs(dx) + Math.abs(dy);
    lastPan = {x:e.clientX, y:e.clientY};
    return;
  }

  const s = findStarAt(e.clientX, e.clientY);
  hoverStarId  = s ? s.id : null;
  hoverConstId = s ? s.constId : null;
  cursorEl.classList.toggle('hot', !!s);

  if(s){
    const c = CONSTELLATIONS.find(cc=>cc.id===s.constId);
    const [lx, ly] = camera.toScreen(c.coord.x, c.coord.y - 230);
    constLabelEl.style.left = Math.max(180, Math.min(W-180, lx))+'px';
    constLabelEl.style.top  = Math.max(100, Math.min(H-200, ly))+'px';
    constLabelEl.innerHTML  = `${s.constName}<span class="en">${s.constEn}</span>`;
    constLabelEl.classList.add('on');
    document.getElementById('tipTtl').textContent  = s.title;
    document.getElementById('tipMeta').textContent = `${s.year>0?s.year:'∞'} · ${s.artist}`;
    // Clamp tooltip so it never goes off-screen
    const tipW = starTipEl.offsetWidth || 200;
    const tipX = e.clientX + 14 + tipW > W ? e.clientX - tipW - 14 : e.clientX + 14;
    const tipY = Math.max(30, Math.min(H - 50, e.clientY));
    starTipEl.style.left = tipX + 'px';
    starTipEl.style.top  = tipY + 'px';
    starTipEl.style.transform = 'translateY(-50%)';
    starTipEl.classList.add('on');
  } else {
    constLabelEl.classList.remove('on');
    starTipEl.classList.remove('on');
  }
});

window.addEventListener('mousedown', e=>{
  if(e.target.closest('.card, .player, .tools, .topbar, .legend, .compass, .index')) return;
  isPanning = true;
  pannedDist = 0;
  lastPan = {x:e.clientX, y:e.clientY};
});

window.addEventListener('mouseup', e=>{
  if(!isPanning) return;
  isPanning = false;
  if(pannedDist < 6){
    const s = findStarAt(e.clientX, e.clientY);
    if(s) selectStar(s);
  }
});

// ——— Wheel zoom ———
window.addEventListener('wheel', e=>{
  if(e.target.closest('.card')) return;
  e.preventDefault();
  const factor = Math.exp(-e.deltaY*0.0015);
  const newScale = Math.max(0.45, Math.min(2.4, view.tscale * factor));
  const [wx, wy] = camera.toWorld(e.clientX, e.clientY);
  view.tscale = newScale;
  const [nsx, nsy] = [wx*newScale + view.tx + W/2, wy*newScale + view.ty + H/2];
  view.tx += (e.clientX - nsx);
  view.ty += (e.clientY - nsy);
  if(!hintHidden){ document.getElementById('hint').classList.add('hide'); hintHidden=true; }
}, {passive:false});

// ——— Touch ———
let touchStart = null, touchPinch = null;
canvas.addEventListener('touchstart', e=>{
  if(e.touches.length===1){
    touchStart = {x:e.touches[0].clientX, y:e.touches[0].clientY, vx:view.tx, vy:view.ty, t:Date.now()};
  } else if(e.touches.length===2){
    const dx = e.touches[0].clientX - e.touches[1].clientX;
    const dy = e.touches[0].clientY - e.touches[1].clientY;
    touchPinch = {d:Math.hypot(dx,dy), s:view.tscale};
  }
}, {passive:true});

canvas.addEventListener('touchmove', e=>{
  if(e.touches.length===1 && touchStart){
    view.tx = touchStart.vx + (e.touches[0].clientX - touchStart.x);
    view.ty = touchStart.vy + (e.touches[0].clientY - touchStart.y);
  } else if(e.touches.length===2 && touchPinch){
    const dx = e.touches[0].clientX - e.touches[1].clientX;
    const dy = e.touches[0].clientY - e.touches[1].clientY;
    const d = Math.hypot(dx,dy);
    view.tscale = Math.max(0.45, Math.min(2.4, touchPinch.s * d/touchPinch.d));
  }
}, {passive:true});

canvas.addEventListener('touchend', e=>{
  if(touchStart && Date.now()-touchStart.t < 250){
    const moved = Math.abs(touchStart.vx - view.tx) > 6 || Math.abs(touchStart.vy - view.ty) > 6;
    if(!moved){
      const last = e.changedTouches[0];
      const s = findStarAt(last.clientX, last.clientY);
      if(s) selectStar(s);
    }
  }
  touchStart = null; touchPinch = null;
}, {passive:true});

// ——— Tools ———
document.getElementById('toggleConst').addEventListener('click', e=>{
  showConstellations = !showConstellations;
  e.currentTarget.classList.toggle('on', showConstellations);
});
document.getElementById('toggleNebula').addEventListener('click', e=>{
  showNebula = !showNebula;
  e.currentTarget.classList.toggle('on', showNebula);
});
document.getElementById('recenter').addEventListener('click', ()=>{
  view.tx = 0; view.ty = 0; view.tscale = 0.82;
});

function flyToConstellation(id){
  const c = CONSTELLATIONS.find(cc=>cc.id===id);
  if(!c) return;
  view.tscale = 1.0;
  view.tx = -c.coord.x;
  view.ty = -c.coord.y;
  if(!hintHidden){ document.getElementById('hint').classList.add('hide'); hintHidden=true; }
}

// ——— Keyboard ———
window.addEventListener('keydown', e=>{
  if(e.key === 'Escape') closeCard();
  if(e.key === 'c' || e.key === 'C') document.getElementById('toggleConst').click();
});

// Hide hint on first interaction
window.addEventListener('mousedown', ()=>{
  if(!hintHidden){ document.getElementById('hint').classList.add('hide'); hintHidden=true; }
});
