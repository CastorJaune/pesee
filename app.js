const STORAGE_KEY = 'pesee-v1-private-data';
const $ = (selector) => document.querySelector(selector);
const today = new Date();
const localDateKey = (date = new Date()) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};
const parseWeight = (value) => Number(String(value).trim().replace(',', '.'));
const formatWeight = (value) => Number(value).toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const formatDate = (key, options = { weekday: 'long', day: 'numeric', month: 'long' }) => new Intl.DateTimeFormat('fr-FR', options).format(new Date(`${key}T12:00:00`));

function readData() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    return { name: typeof raw.name === 'string' ? raw.name : '', goal: validNumber(raw.goal) ? Number(raw.goal) : null, height: validHeight(raw.height) ? Number(raw.height) : null, entries: Array.isArray(raw.entries) ? raw.entries.filter((item) => item && /^\d{4}-\d{2}-\d{2}$/.test(item.date) && validNumber(item.weight)).sort((a, b) => a.date.localeCompare(b.date)) : [] };
  } catch { return { name: '', goal: null, height: null, entries: [] }; }
}
function validNumber(value) { return Number.isFinite(Number(value)) && Number(value) > 0 && Number(value) < 500; }
function validHeight(value) { return Number.isFinite(Number(value)) && Number(value) >= 80 && Number(value) <= 250; }
let state = readData();
let editingDate = null;
let deletingDate = null;
let toastTimer;
let chartPeriod = 'all';

function save() { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
function applyTheme(themeName) {
  const themes = ['sauge', 'bleu', 'lavande', 'peche', 'miel', 'rose', 'violet'];
  const theme = themes.includes(themeName) ? themeName : 'sauge';
  document.documentElement.dataset.theme = theme;
  document.querySelectorAll('.theme-option').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.themeChoice === theme)));
  return theme;
}
function render() {
  const latest = state.entries.at(-1);
  $('#today-label').textContent = formatDate(localDateKey(), { weekday: 'long', day: 'numeric', month: 'long' });
  $('#entry-date').textContent = formatDate(localDateKey(), { day: 'numeric', month: 'short' });
  $('#greeting').textContent = state.name ? `Bonjour ${state.name}.` : 'Votre suivi, à votre rythme.';
  $('#latest-weight').innerHTML = latest ? `${formatWeight(latest.weight)} <span>kg</span>` : '— <span>kg</span>';
  $('#latest-date').textContent = latest ? `Mesuré le ${formatDate(latest.date, { day: 'numeric', month: 'long' })}` : 'Ajoutez votre première mesure';
  $('#goal-value').textContent = state.goal ? `${formatWeight(state.goal)} kg` : 'À définir';
  $('#goal-chip').classList.toggle('no-goal', !state.goal);
  const bmi = latest && state.height ? latest.weight / ((state.height / 100) ** 2) : null;
  const bmiInfo = bmi === null ? null : getBmiCategory(bmi);
  $('#bmi-value').textContent = bmi === null ? '—' : formatWeight(bmi);
  $('#bmi-category').textContent = bmiInfo?.label || 'À calculer';
  $('#bmi-category').dataset.level = bmiInfo?.key || 'empty';
  document.querySelectorAll('.bmi-scale-item').forEach((item) => item.classList.toggle('is-current', item.dataset.bmiLevel === bmiInfo?.key));
  $('#bmi-range').textContent = !state.height ? 'Renseigne ta taille dans Profil & objectif.' : !latest ? 'Ajoute une pesée pour calculer ton IMC.' : `Repère adulte : ${bmiInfo.range}.`;
  $('#entry-count').textContent = `${state.entries.length} ${state.entries.length === 1 ? 'mesure' : 'mesures'}`;
  renderHistory();
  renderChart();
}
function getBmiCategory(bmi) {
  if (bmi < 18.5) return { label: 'Insuffisance pondérale', range: 'moins de 18,5', key: 'under' };
  if (bmi < 25) return { label: 'Corpulence normale', range: '18,5 à 24,9', key: 'normal' };
  if (bmi < 30) return { label: 'Surpoids', range: '25 à 29,9', key: 'over' };
  if (bmi < 35) return { label: 'Obésité classe I', range: '30 à 34,9', key: 'obesity-1' };
  if (bmi < 40) return { label: 'Obésité classe II', range: '35 à 39,9', key: 'obesity-2' };
  return { label: 'Obésité classe III', range: '40 ou plus', key: 'obesity-3' };
}
function renderHistory() {
  const list = $('#history-list');
  const entries = [...state.entries].reverse();
  $('#empty-note').hidden = entries.length > 0;
  list.innerHTML = entries.map((entry) => `<article class="history-row"><div class="history-date">${escapeHtml(capitalize(formatDate(entry.date, { weekday: 'long', day: 'numeric', month: 'long' })))}<small>${entry.date === localDateKey() ? "Aujourd’hui" : formatDate(entry.date, { year: 'numeric' })}</small></div><strong class="history-weight">${formatWeight(entry.weight)} <span>kg</span></strong><div class="row-actions"><button class="row-action edit-entry" type="button" data-date="${entry.date}" aria-label="Modifier la mesure du ${formatDate(entry.date, { day: 'numeric', month: 'long' })}" title="Modifier">✎</button><button class="row-action delete-entry" type="button" data-date="${entry.date}" aria-label="Supprimer la mesure du ${formatDate(entry.date, { day: 'numeric', month: 'long' })}" title="Supprimer">×</button></div></article>`).join('');
  list.querySelectorAll('.edit-entry').forEach((button) => button.addEventListener('click', () => editEntry(button.dataset.date)));
  list.querySelectorAll('.delete-entry').forEach((button) => button.addEventListener('click', () => confirmDelete(button.dataset.date)));
}
function renderChart() {
  const periodNames = { week: '1 semaine', month: '1 mois', quarter: '3 mois', all: 'Depuis le début' };
  document.querySelectorAll('.chart-filter').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.period === chartPeriod)));
  let cutoffKey = null;
  if (chartPeriod === 'week') {
    const cutoff = new Date(); cutoff.setDate(cutoff.getDate() - 6); cutoffKey = localDateKey(cutoff);
  } else if (chartPeriod === 'month' || chartPeriod === 'quarter') {
    const monthsBack = chartPeriod === 'month' ? 1 : 3;
    const cutoff = new Date(); const day = cutoff.getDate(); cutoff.setDate(1); cutoff.setMonth(cutoff.getMonth() - monthsBack);
    cutoff.setDate(Math.min(day, new Date(cutoff.getFullYear(), cutoff.getMonth() + 1, 0).getDate())); cutoffKey = localDateKey(cutoff);
  }
  const entries = cutoffKey ? state.entries.filter((entry) => entry.date >= cutoffKey) : state.entries;
  $('#chart-range').textContent = `${periodNames[chartPeriod]} · ${entries.length} ${entries.length === 1 ? 'mesure' : 'mesures'}`;
  if (!entries.length) { $('#chart').className = 'chart-empty'; $('#chart').textContent = state.entries.length ? 'Aucune mesure sur cette période.' : 'Les mesures apparaîtront ici.'; return; }
  $('#chart').className = '';
  const values = entries.map((entry) => entry.weight);
  const low = Math.min(...values, state.goal || Infinity);
  const high = Math.max(...values, state.goal || -Infinity);
  const spread = Math.max(high - low, 1);
  const min = low - spread * .16; const max = high + spread * .16;
  const width = 430; const height = 130; const left = 32; const right = 12; const top = 12; const bottom = 25;
  const x = (index) => entries.length === 1 ? (left + width - right) / 2 : left + (index / (entries.length - 1)) * (width - left - right);
  const y = (value) => top + ((max - value) / (max - min)) * (height - top - bottom);
  const points = entries.map((entry, index) => [x(index), y(entry.weight)]);
  const path = points.map(([px, py], index) => `${index ? 'L' : 'M'} ${px.toFixed(1)} ${py.toFixed(1)}`).join(' ');
  const areaPath = `${path} L ${points.at(-1)[0].toFixed(1)} ${(height - bottom).toFixed(1)} L ${points[0][0].toFixed(1)} ${(height - bottom).toFixed(1)} Z`;
  const goalLine = state.goal && state.goal >= min && state.goal <= max ? `<line class="goal-line" x1="${left}" x2="${width - right}" y1="${y(state.goal)}" y2="${y(state.goal)}" />` : '';
  const themeColor = getComputedStyle(document.documentElement).getPropertyValue('--green').trim();
  const label = (entry) => formatDate(entry.date, { day: 'numeric', month: 'short' });
  $('#chart').innerHTML = `<svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Courbe du poids sur les ${entries.length} dernières mesures"><defs><linearGradient id="chartFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="${themeColor}" stop-opacity=".2"/><stop offset="100%" stop-color="${themeColor}" stop-opacity="0"/></linearGradient></defs><line class="chart-grid" x1="${left}" x2="${width - right}" y1="${top + 8}" y2="${top + 8}"/><line class="chart-grid" x1="${left}" x2="${width - right}" y1="${height - bottom}" y2="${height - bottom}"/>${goalLine}<path class="chart-area" d="${areaPath}"/><path class="chart-line" d="${path}"/>${points.map(([px, py]) => `<circle class="chart-dot" cx="${px}" cy="${py}" r="3.2"/>`).join('')}<text class="chart-label" x="${left}" y="${height - 5}">${escapeHtml(label(entries[0]))}</text><text class="chart-label" text-anchor="end" x="${width - right}" y="${height - 5}">${escapeHtml(label(entries.at(-1)))}</text><text class="chart-label" text-anchor="end" x="28" y="${top + 12}">${formatWeight(max)}</text></svg>`;
}
function escapeHtml(text) { return String(text).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]); }
function capitalize(text) { return text.charAt(0).toLocaleUpperCase('fr-FR') + text.slice(1); }
function showToast(message) { const el = $('#toast'); el.textContent = message; el.classList.add('visible'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('visible'), 2300); }
function editEntry(date) { const entry = state.entries.find((item) => item.date === date); if (!entry) return; editingDate = date; $('#weight-input').value = formatWeight(entry.weight); $('#submit-label').textContent = 'Modifier'; $('#entry-title').textContent = 'Modifier cette mesure'; $('#weight-input').focus(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
function resetForm() { editingDate = null; $('#weight-input').value = ''; $('#submit-label').textContent = 'Enregistrer'; $('#entry-title').textContent = 'Comment ça va aujourd’hui ?'; $('#form-error').textContent = ''; }
$('#weight-form').addEventListener('submit', (event) => {
  event.preventDefault(); const weight = parseWeight($('#weight-input').value);
  if (!validNumber(weight)) { $('#form-error').textContent = 'Entre un poids valide en kg (par exemple 72,4).'; $('#weight-input').focus(); return; }
  const wasEditing = Boolean(editingDate); const date = editingDate || localDateKey(); const existingIndex = state.entries.findIndex((entry) => entry.date === date);
  if (existingIndex >= 0) state.entries[existingIndex] = { date, weight }; else state.entries.push({ date, weight });
  state.entries.sort((a, b) => a.date.localeCompare(b.date)); save(); render(); resetForm(); showToast(wasEditing ? 'Mesure modifiée' : 'Mesure enregistrée');
});
$('#settings-button').addEventListener('click', () => { $('#name-input').value = state.name; $('#goal-input').value = state.goal ? String(state.goal).replace('.', ',') : ''; $('#height-input').value = state.height ? String(state.height).replace('.', ',') : ''; $('#profile-dialog').showModal(); });
$('#theme-button').addEventListener('click', () => $('#theme-dialog').showModal());
document.querySelectorAll('.theme-option').forEach((button) => button.addEventListener('click', () => { const selectedTheme = applyTheme(button.dataset.themeChoice); localStorage.setItem('pesee-theme', selectedTheme); renderChart(); }));
$('#profile-form').addEventListener('submit', (event) => {
  if (event.submitter?.value !== 'save') return; event.preventDefault();
  const goalText = $('#goal-input').value.trim(); const goal = goalText ? parseWeight(goalText) : null;
  if (goalText && !validNumber(goal)) { $('#goal-input').setCustomValidity('Entre un objectif compris entre 0 et 500 kg.'); $('#goal-input').reportValidity(); $('#goal-input').setCustomValidity(''); return; }
  const heightText = $('#height-input').value.trim(); const height = heightText ? parseWeight(heightText) : null;
  if (heightText && !validHeight(height)) { $('#height-input').setCustomValidity('Entre une taille comprise entre 80 et 250 cm.'); $('#height-input').reportValidity(); $('#height-input').setCustomValidity(''); return; }
  state.name = $('#name-input').value.trim(); state.goal = goal; state.height = height; save(); render(); $('#profile-dialog').close(); showToast('Profil mis à jour');
});
function confirmDelete(date) { deletingDate = date; $('#confirm-dialog').showModal(); }
$('#confirm-dialog').addEventListener('close', () => { if ($('#confirm-dialog').returnValue === 'delete' && deletingDate) { state.entries = state.entries.filter((entry) => entry.date !== deletingDate); save(); render(); showToast('Mesure supprimée'); } deletingDate = null; });
$('#chart-filter-toggle').addEventListener('click', () => { const panel = $('#chart-filters'); panel.hidden = !panel.hidden; $('#chart-filter-toggle').setAttribute('aria-expanded', String(!panel.hidden)); });
document.querySelectorAll('.chart-filter').forEach((button) => button.addEventListener('click', () => { chartPeriod = button.dataset.period; renderChart(); $('#chart-filters').hidden = true; $('#chart-filter-toggle').setAttribute('aria-expanded', 'false'); }));
let savedTheme = 'sauge';
try { savedTheme = localStorage.getItem('pesee-theme') || 'sauge'; } catch {}
applyTheme(savedTheme);
render();
const installDialog = $('#install-dialog');
const installNoticeKey = 'pesee-install-instructions-never';
let installNoticeHidden = false;
try { installNoticeHidden = localStorage.getItem(installNoticeKey) === 'yes'; } catch {}
if (installDialog && !installNoticeHidden) {
  installDialog.addEventListener('close', () => {
    if (installDialog.returnValue === 'understood' && $('#install-never').checked) {
      try { localStorage.setItem(installNoticeKey, 'yes'); } catch {}
    }
  });
  installDialog.showModal();
}
if ('serviceWorker' in navigator && location.protocol !== 'file:') window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
