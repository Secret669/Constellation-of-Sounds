// ============================================================
// MEMORY CARD — star detail panel, shown on click
// ============================================================
const cardEl        = document.getElementById('card');
const cardConstEl   = document.getElementById('cardConst');
const cardTitleEl   = document.getElementById('cardTitle');
const cardArtistEl  = document.getElementById('cardArtist');
const cardYearEl    = document.getElementById('cardYear');
const cardMemoryEl  = document.getElementById('cardMemory');
const cardCoordEl   = document.getElementById('cardCoord');

document.getElementById('closeCard').addEventListener('click', closeCard);

function closeCard(){
  cardEl.classList.remove('on');
  activeStarId = null;
  stopAudio();
  const tEl = document.getElementById('playerTitle');
  tEl.classList.add('empty'); tEl.textContent = 'Select a star';
  document.getElementById('playerSub').textContent = '— · —';
  document.getElementById('playIcon').innerHTML = '<polygon points="6,4 20,12 6,20"/>';
}

function selectStar(s){
  if(!hintHidden){ document.getElementById('hint').classList.add('hide'); hintHidden = true; }
  activeStarId = s.id;

  // Pan camera toward star, leaving room on right for the card
  const rightPad = W > 900 ? 200 : 0;
  view.tx = -s._cx * view.tscale - rightPad;
  view.ty = -s._cy * view.tscale - 30;
  if(view.tscale < 1.0) view.tscale = 1.1;

  // Fill card
  cardConstEl.textContent = `${s.constName} · ${s.constEn}`;
  cardTitleEl.innerHTML   = `<em>${s.title}</em>`;
  cardArtistEl.textContent = s.artist || '—';
  cardYearEl.textContent   = s.year > 0 ? s.year : '∞ ще попереду';
  cardMemoryEl.textContent = s.memory;

  // Generate pseudo-astronomical coordinates from world position
  const ra  = Math.abs(((s._cx + 1500) / 50)).toFixed(0);
  const min = Math.abs(s._cx % 60).toFixed(0);
  const dec = ((s._cy) / 30).toFixed(0);
  cardCoordEl.textContent = `α ${ra}h ${min}m · δ ${dec >= 0 ? '+' : ''}${dec}°`;

  cardEl.classList.add('on');

  // Update player bar
  const tEl = document.getElementById('playerTitle');
  tEl.classList.remove('empty'); tEl.textContent = s.title;
  document.getElementById('playerSub').textContent = `${s.artist} · ${s.year > 0 ? s.year : '∞'} · ${s.constName}`;

  const durSec = 142 + (s.title.length*3) % 120;
  durSec_total = durSec; durSec_now = 0;
  document.getElementById('tDur').textContent = fmtTime(durSec);
  document.getElementById('tNow').textContent = "0:00";

  playAudio(s);
}
