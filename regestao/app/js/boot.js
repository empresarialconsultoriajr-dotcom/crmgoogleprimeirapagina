// Boot: captura do prompt de instalação, preferências e erro de carregamento (sem scripts inline → CSP estrita).
window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); window.__RG_INSTALL = e; });
try {
  if (localStorage.getItem('rg:compact') === '1') document.documentElement.dataset.compact = '1';
  if (localStorage.getItem('rg:motion') === '0') document.documentElement.dataset.motion = 'reduce';
} catch (e) { /* armazenamento indisponível */ }
window.addEventListener('error', function (e) {
  var el = document.getElementById('app');
  if (!el || !el.querySelector('.boot')) return;
  el.innerHTML = '';
  var box = document.createElement('div'); box.className = 'boot';
  var logo = document.createElement('div'); logo.className = 'mono'; logo.textContent = 'RG';
  var msg = document.createElement('div'); msg.className = 'small'; msg.textContent = 'Falha ao carregar: ' + String(e.message || e.error || 'erro desconhecido');
  var btn = document.createElement('button'); btn.className = 'btn'; btn.textContent = 'Tentar novamente'; btn.addEventListener('click', function () { location.reload(); });
  box.appendChild(logo); box.appendChild(msg); box.appendChild(btn); el.appendChild(box);
});
