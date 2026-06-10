// ============================================================
// MAIN — index sidebar, player, mobile burger, boot sequence
// ============================================================

// Build constellation index list
const indexList = document.getElementById('indexList');
CONSTELLATIONS.forEach((c, i) => {
  const li = document.createElement('li');
  li.dataset.id = c.id;
  li.innerHTML = `<span class="num">0${i + 1}</span><span>${c.name}</span><span class="en">${c.en}</span>`;
  li.addEventListener('click', () => {
    flyToConstellation(c.id);
    closeMobileIndex();
  });
  li.addEventListener('mouseenter', () => { hoverConstId = c.id; });
  li.addEventListener('mouseleave', () => { if (hoverConstId === c.id) hoverConstId = null; });
  indexList.appendChild(li);
});

// ━━━ Mobile burger / index drawer ━━━
const burgerBtn   = document.getElementById('burgerBtn');
const indexEl     = document.getElementById('index');
const backdropEl  = document.getElementById('drawerBackdrop');

function openMobileIndex() {
  indexEl.classList.add('open');
  burgerBtn.classList.add('open');
  backdropEl.classList.add('active');
}
function closeMobileIndex() {
  indexEl.classList.remove('open');
  burgerBtn.classList.remove('open');
  backdropEl.classList.remove('active');
}
function toggleMobileIndex() {
  indexEl.classList.contains('open') ? closeMobileIndex() : openMobileIndex();
}

burgerBtn.addEventListener('click', toggleMobileIndex);
backdropEl.addEventListener('click', closeMobileIndex);
backdropEl.addEventListener('touchstart', closeMobileIndex, { passive: true });

// Close drawer when tapping the canvas / outside
window.addEventListener('mousedown', e => {
  if (indexEl.classList.contains('open') && !e.target.closest('#index, #burgerBtn, #drawerBackdrop')) {
    closeMobileIndex();
  }
});
window.addEventListener('touchstart', e => {
  if (indexEl.classList.contains('open') && !e.target.closest('#index, #burgerBtn, #drawerBackdrop')) {
    closeMobileIndex();
  }
}, { passive: true });

// ━━━ Player play/pause button ━━━
document.getElementById('playBtn').addEventListener('click', () => {
  const s = ALL_STARS.find(x => x.id === activeStarId);
  if (!s) { selectStar(ALL_STARS[0]); return; }
  pauseOrResumeAudio(s);
});

// Click outside card to close
window.addEventListener('mousedown', e => {
  if (cardEl.classList.contains('on') && !e.target.closest('.card, .player, #index, .tools')) {
    closeCard();
  }
});

// ━━━ Boot sequence ━━━
setTimeout(() => {
  document.body.classList.add('booted');
  document.getElementById('loader').classList.add('gone');
  setTimeout(() => { document.body.classList.add('ready'); }, 400);
  setTimeout(() => {
    const l = document.getElementById('loader');
    if (l && l.parentNode) l.parentNode.removeChild(l);
  }, 1700);
}, 2600);
