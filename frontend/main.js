// Same-origin API on Spaces/Local
const API_BASE = '';

let RANGES = { Number_Beds: null, Number_Baths: null };

// ---------- Utils ----------
async function fetchCatalog() {
  const res = await fetch(`${API_BASE}/catalog`);
  if (!res.ok) throw new Error('Failed to load /catalog');
  return res.json();
}

function setAttr(el, attrs) { if (!el) return; Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v)); }

function setHelp(el, msg, isError = false) {
  if (!el) return;
  el.textContent = msg || '';
  el.classList.remove('hidden', 'text-slate-400', 'text-red-400');
  el.classList.add(isError ? 'text-red-400' : 'text-slate-400');
  if (!msg) el.classList.add('hidden');
}
function setFieldError(inputEl, helpEl, msg) {
  if (inputEl) {
    inputEl.classList.remove('border-slate-700', 'focus:ring-cyan-500');
    inputEl.classList.add('border-red-500', 'focus:ring-red-500');
  }
  setHelp(helpEl, msg, true);
}
function clearFieldError(inputEl, helpEl) {
  if (inputEl) {
    inputEl.classList.remove('border-red-500', 'focus:ring-red-500');
    inputEl.classList.add('border-slate-700', 'focus:ring-cyan-500');
  }
  setHelp(helpEl, '', false);
}

function showAlert(type, msg) {
  const box = document.getElementById('formAlert');
  if (!box) { alert(msg); return; }
  box.className = 'md:col-span-2 rounded-xl border px-4 py-3 text-sm';
  if (type === 'error') box.classList.add('border-red-500','bg-red-500/10','text-red-300');
  else if (type === 'warn') box.classList.add('border-amber-500','bg-amber-500/10','text-amber-300');
  else box.classList.add('border-emerald-500','bg-emerald-500/10','text-emerald-300');
  box.textContent = msg;
}
function hideAlert() {
  const box = document.getElementById('formAlert');
  if (!box) return;
  box.classList.add('hidden');
  box.textContent = '';
}

const fmtCAD = (n) => Intl.NumberFormat(undefined, { style: 'currency', currency: 'CAD', maximumFractionDigits: 0 }).format(n ?? 0);
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

// ---------- Populate form from /catalog ----------
function populateDropdowns(catalog) {
  const provSel  = document.getElementById('province');
  const citySel  = document.getElementById('city');
  const bedsInp  = document.getElementById('beds');
  const bathsInp = document.getElementById('baths');
  const bedsHelp = document.getElementById('bedsHelp');
  const bathsHelp= document.getElementById('bathsHelp');

  RANGES = catalog.ranges || {};
  const br  = RANGES['Number_Beds']  || {};
  const bar = RANGES['Number_Baths'] || {};

  if (br.min != null)  setAttr(bedsInp,  { min: br.min });
  if (br.max != null)  setAttr(bedsInp,  { max: br.max,  placeholder: `${br.min}–${br.max}` });
  setHelp(bedsHelp,  (br.min != null && br.max != null) ? `Allowed: ${br.min}–${br.max}` : '');

  if (bar.min != null) setAttr(bathsInp, { min: bar.min });
  if (bar.max != null) setAttr(bathsInp, { max: bar.max, placeholder: `${bar.min}–${bar.max}` });
  setHelp(bathsHelp, (bar.min != null && bar.max != null) ? `Allowed: ${bar.min}–${bar.max}` : '');

  // Provinces
  provSel.innerHTML = '';
  (catalog.provinces || []).forEach(p => {
    const opt = document.createElement('option');
    opt.value = p; opt.textContent = p;
    provSel.appendChild(opt);
  });

  // Cities for selected province
  function updateCities() {
    const selected = provSel.value;
    citySel.innerHTML = '';
    ((catalog.cities_by_province || {})[selected] || []).forEach(c => {
      const opt = document.createElement('option');
      opt.value = c; opt.textContent = c;
      citySel.appendChild(opt);
    });
  }
  provSel.addEventListener('change', updateCities);
  updateCities();

  bedsInp.addEventListener('input', () => clearFieldError(bedsInp,  bedsHelp));
  bathsInp.addEventListener('input', () => clearFieldError(bathsInp, bathsHelp));
}

// ---------- Client-side validation ----------
function validateClient(payload) {
  const bedsInp  = document.getElementById('beds');
  const bathsInp = document.getElementById('baths');
  const bedsHelp = document.getElementById('bedsHelp');
  const bathsHelp= document.getElementById('bathsHelp');

  hideAlert();
  let ok = true;

  const br  = RANGES['Number_Beds']  || {};
  const bar = RANGES['Number_Baths'] || {};

  if (br.min != null && payload.beds  < br.min)  { setFieldError(bedsInp,  bedsHelp,  `Beds must be ≥ ${br.min}.`);   ok = false; }
  if (br.max != null && payload.beds  > br.max)  { setFieldError(bedsInp,  bedsHelp,  `Beds must be ≤ ${br.max}.`);   ok = false; }
  if (bar.min != null && payload.baths < bar.min) { setFieldError(bathsInp, bathsHelp, `Baths must be ≥ ${bar.min}.`); ok = false; }
  if (bar.max != null && payload.baths > bar.max) { setFieldError(bathsInp, bathsHelp, `Baths must be ≤ ${bar.max}.`); ok = false; }

  return ok;
}

// ---------- API ----------
async function predict(payload) {
  const res = await fetch(`${API_BASE}/predict`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  });

  if (!res.ok) {
    let msg = 'Request failed.';
    try {
      const err = await res.json();
      if (Array.isArray(err.detail)) {
        const messages = [];
        err.detail.forEach(d => {
          const loc = Array.isArray(d.loc) ? d.loc.join('.') : '';
          const field = (loc.includes('beds') && 'Beds') || (loc.includes('baths') && 'Baths') || null;
          if (field && d.msg) messages.push(`${field}: ${d.msg.replace('Input ', '')}`);
        });
        if (messages.length) msg = messages.join('  •  ');
        // Reflect inline
        const bedsInp  = document.getElementById('beds');
        const bathsInp = document.getElementById('baths');
        const bedsHelp = document.getElementById('bedsHelp');
        const bathsHelp= document.getElementById('bathsHelp');
        messages.forEach(m => {
          if (m.toLowerCase().startsWith('beds'))  setFieldError(bedsInp,  bedsHelp,  m.replace(/^Beds:\s?/, ''));
          if (m.toLowerCase().startsWith('baths')) setFieldError(bathsInp, bathsHelp, m.replace(/^Baths:\s?/, ''));
        });
      } else if (typeof err.detail === 'string') {
        msg = err.detail;
      }
    } catch {
      msg = await res.text().catch(() => msg);
    }
    throw new Error(msg);
  }

  return res.json();
}

// ---------- UI update for result panel ----------
function updateResultUI(out, payload) {
  const priceText   = document.getElementById('priceText');
  const versionText = document.getElementById('versionText');
  const pillProvince= document.getElementById('pillProvince');
  const pillCity    = document.getElementById('pillCity');

  const accWrap = document.getElementById('accWrap');
  const accText = document.getElementById('accText');

  const rangeWrap = document.getElementById('rangeWrap');
  const rangeText = document.getElementById('rangeText');
  const covText   = document.getElementById('covText');

  // main numbers
  if (priceText)   priceText.textContent   = fmtCAD(out.price_pred || 0);
  if (versionText) versionText.textContent = `model: ${out.model_version || '—'}`;

  // pills
  if (pillProvince) pillProvince.textContent = payload.province || '—';
  if (pillCity)     pillCity.textContent     = payload.city || '—';

  // accuracy %
  if (out.expected_accuracy_pct != null) {
    const pct = clamp(Math.round(out.expected_accuracy_pct), 0, 100);
    if (accText) accText.textContent = `${pct}%`;
    if (accWrap) accWrap.classList.remove('hidden');
  } else {
    if (accWrap) accWrap.classList.add('hidden');
  }

  // likely range
  if (out.interval && typeof out.interval.low === 'number' && typeof out.interval.high === 'number') {
    if (rangeText) rangeText.textContent = `${fmtCAD(out.interval.low)} – ${fmtCAD(out.interval.high)}`;
    if (covText && out.interval.coverage) covText.textContent = `coverage: ${Math.round(out.interval.coverage * 100)}%`;
    if (rangeWrap) rangeWrap.classList.remove('hidden');
  } else {
    if (rangeWrap) rangeWrap.classList.add('hidden');
  }
}

// ---------- Main ----------
async function main() {
  try {
    const catalog = await fetchCatalog();
    populateDropdowns(catalog);

    const form = document.getElementById('predict-form');
    const priceText = document.getElementById('priceText');
    const versionText = document.getElementById('versionText');
    const submitBtn = form.querySelector('button[type="submit"]');

    form.addEventListener('submit', async (e) => {
      e.preventDefault();

      const payload = {
        province: document.getElementById('province').value,
        city:     document.getElementById('city').value,
        beds:     parseInt(document.getElementById('beds').value, 10),
        baths:    parseInt(document.getElementById('baths').value, 10),
      };

      if (!validateClient(payload)) {
        showAlert('error', 'Please fix the highlighted fields.');
        return;
      }

      hideAlert();
      if (priceText)   priceText.textContent   = '—';
      if (versionText) versionText.textContent = 'model: —';
      if (submitBtn) { submitBtn.disabled = true; submitBtn.classList.add('opacity-70'); submitBtn.textContent = 'Predicting…'; }

      try {
        const out = await predict(payload);
        updateResultUI(out, payload);
        clearFieldError(document.getElementById('beds'),  document.getElementById('bedsHelp'));
        clearFieldError(document.getElementById('baths'), document.getElementById('bathsHelp'));
      } catch (err) {
        showAlert('error', err.message || String(err));
      } finally {
        if (submitBtn) { submitBtn.disabled = false; submitBtn.classList.remove('opacity-70'); submitBtn.textContent = 'Predict'; }
      }
    });
  } catch (err) {
    console.error(err);
    alert('Failed to initialize app: ' + (err.message || String(err)));
  }
}

main();