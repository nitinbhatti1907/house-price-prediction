'use strict';

// Same-origin API on FastAPI/HF Space/Local
const API_BASE = '';

let RANGES = { Number_Beds: null, Number_Baths: null };
let choicesProvince = null;
let choicesCity = null;

async function fetchCatalog() {
  const res = await fetch(`${API_BASE}/catalog`);
  if (!res.ok) throw new Error('Failed to load /catalog');
  return res.json();
}

function setAttr(el, attrs) {
  Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
}

function setHelp(el, msg, isError = false) {
  el.textContent = msg || '';
  el.classList.remove('hidden', 'text-slate-400', 'text-red-400');
  el.classList.add(isError ? 'text-red-400' : 'text-slate-400');
  if (!msg) el.classList.add('hidden');
}

function setFieldError(inputEl, helpEl, msg) {
  inputEl.classList.remove('border-slate-700', 'focus:ring-cyan-500');
  inputEl.classList.add('border-red-500', 'focus:ring-red-500');
  setHelp(helpEl, msg, true);
}

function clearFieldError(inputEl, helpEl) {
  inputEl.classList.remove('border-red-500', 'focus:ring-red-500');
  inputEl.classList.add('border-slate-700', 'focus:ring-cyan-500');
  setHelp(helpEl, '', false);
}

function showAlert(type, msg) {
  const box = document.getElementById('formAlert');
  box.classList.remove(
    'hidden', 'border-red-500', 'border-amber-500', 'border-emerald-500',
    'bg-red-500/10', 'bg-amber-500/10', 'bg-emerald-500/10',
    'text-red-300', 'text-amber-300', 'text-emerald-300'
  );
  if (type === 'error') {
    box.classList.add('border-red-500', 'bg-red-500/10', 'text-red-300');
  } else if (type === 'warn') {
    box.classList.add('border-amber-500', 'bg-amber-500/10', 'text-amber-300');
  } else {
    box.classList.add('border-emerald-500', 'bg-emerald-500/10', 'text-emerald-300');
  }
  box.textContent = msg;
}
function hideAlert() {
  const box = document.getElementById('formAlert');
  box.classList.add('hidden');
  box.textContent = '';
}

function enhanceSelect(el) {
  // Important: DO NOT pass "choices w-full" as a single token anywhere.
  el.classList.add('w-full');
  return new Choices(el, {
    searchEnabled: true,
    itemSelectText: '',
    allowHTML: false,
    shouldSort: false,
  });
}

function populateDropdowns(catalog) {
  const provSel  = document.getElementById('province');
  const citySel  = document.getElementById('city');
  const bedsInp  = document.getElementById('beds');
  const bathsInp = document.getElementById('baths');
  const bedsHelp = document.getElementById('bedsHelp');
  const bathsHelp= document.getElementById('bathsHelp');

  // Save ranges and reflect in UI
  RANGES = catalog.ranges || {};
  const br  = RANGES['Number_Beds']  || {};
  const bar = RANGES['Number_Baths'] || {};

  if (br.min != null) setAttr(bedsInp,  { min: br.min });
  if (br.max != null) setAttr(bedsInp,  { max: br.max,  placeholder: `${br.min}–${br.max}` });
  setHelp(bedsHelp,  (br.min!=null && br.max!=null) ? `Allowed: ${br.min}–${br.max}` : '');

  if (bar.min != null) setAttr(bathsInp, { min: bar.min });
  if (bar.max != null) setAttr(bathsInp, { max: bar.max, placeholder: `${bar.min}–${bar.max}` });
  setHelp(bathsHelp, (bar.min!=null && bar.max!=null) ? `Allowed: ${bar.min}–${bar.max}` : '');

  // Fill provinces
  provSel.innerHTML = '';
  (catalog.provinces || []).forEach(p => {
    const opt = document.createElement('option');
    opt.value = p; opt.textContent = p;
    provSel.appendChild(opt);
  });

  // Enhance both selects
  choicesProvince?.destroy();
  choicesCity?.destroy();
  choicesProvince = enhanceSelect(provSel);
  choicesCity     = enhanceSelect(citySel);

  function updateCities() {
    const selectedProv = provSel.value;
    const list = (catalog.cities_by_province || {})[selectedProv] || [];
    // Rebuild city options through Choices API
    choicesCity.clearStore();
    choicesCity.setChoices(
      list.map(c => ({ value: c, label: c })), 'value', 'label', true
    );
    // If there is a city, make sure something is selected
    if (list.length) {
      choicesCity.setChoiceByValue(list[0]);
    }
  }

  provSel.addEventListener('change', updateCities);
  updateCities();

  // Clear inline errors as user types
  bedsInp.addEventListener('input',  () => clearFieldError(bedsInp,  bedsHelp));
  bathsInp.addEventListener('input', () => clearFieldError(bathsInp, bathsHelp));
}

function validateClient(payload) {
  const bedsInp  = document.getElementById('beds');
  const bathsInp = document.getElementById('baths');
  const bedsHelp = document.getElementById('bedsHelp');
  const bathsHelp= document.getElementById('bathsHelp');

  hideAlert();
  let ok = true;

  const br  = RANGES['Number_Beds']  || {};
  const bar = RANGES['Number_Baths'] || {};

  if (br.min  != null && payload.beds  < br.min)  { setFieldError(bedsInp,  bedsHelp,  `Beds must be ≥ ${br.min}.`);   ok = false; }
  if (br.max  != null && payload.beds  > br.max)  { setFieldError(bedsInp,  bedsHelp,  `Beds must be ≤ ${br.max}.`);   ok = false; }
  if (bar.min != null && payload.baths < bar.min) { setFieldError(bathsInp, bathsHelp, `Baths must be ≥ ${bar.min}.`); ok = false; }
  if (bar.max != null && payload.baths > bar.max) { setFieldError(bathsInp, bathsHelp, `Baths must be ≤ ${bar.max}.`); ok = false; }

  return ok;
}

async function predict(payload) {
  const res = await fetch(`${API_BASE}/predict`, {
    method: 'POST',
    headers: { 'Content-Type':'application/json' },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    // Build a friendly message from FastAPI validation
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

        // Also reflect inline
        const bedsInp  = document.getElementById('beds');
        const bathsInp = document.getElementById('baths');
        const bedsHelp = document.getElementById('bedsHelp');
        const bathsHelp= document.getElementById('bathsHelp');
        messages.forEach(m => {
          if (m.toLowerCase().startsWith('beds'))  setFieldError(bedsInp,  bedsHelp,  m.replace(/^Beds:\s?/, ''));
          if (m.toLowerCase().startsWith('baths')) setFieldError(bathsInp, bathsHelp, m.replace(/^Baths:\s?/, ''));
        });

        if (messages.length) msg = messages.join('  •  ');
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

async function main() {
  try {
    const catalog = await fetchCatalog();
    populateDropdowns(catalog);

    const form       = document.getElementById('predict-form');
    const priceText  = document.getElementById('priceText');
    const versionTxt = document.getElementById('versionText');
    const pillProv   = document.getElementById('pillProvince');
    const pillCity   = document.getElementById('pillCity');
    const accWrap    = document.getElementById('accWrap');
    const accText    = document.getElementById('accText');
    const rangeWrap  = document.getElementById('rangeWrap');
    const rangeText  = document.getElementById('rangeText');
    const covText    = document.getElementById('covText');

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

      priceText.textContent = 'Predicting…';
      versionTxt.textContent = 'model: —';
      accWrap.classList.add('hidden');
      rangeWrap.classList.add('hidden');

      try {
        const out = await predict(payload);

        // Price + meta
        const dollars = Intl.NumberFormat(undefined, {
          style: 'currency', currency: 'CAD', maximumFractionDigits: 0
        }).format(out.price_pred || 0);
        priceText.textContent = dollars;
        versionTxt.textContent = `model: ${out.model_version || 'n/a'}`;

        // Pills
        pillProv.textContent = payload.province || '—';
        pillCity.textContent = payload.city || '—';

        // Accuracy (if present)
        if (typeof out.expected_accuracy_pct === 'number') {
          accText.textContent = `${out.expected_accuracy_pct}%`;
          accWrap.classList.remove('hidden');
        } else {
          accWrap.classList.add('hidden');
        }

        // Likely range (if present)
        if (out.interval && typeof out.interval.low === 'number' && typeof out.interval.high === 'number') {
          const low  = Intl.NumberFormat(undefined, { style:'currency', currency:'CAD', maximumFractionDigits: 0 }).format(out.interval.low);
          const high = Intl.NumberFormat(undefined, { style:'currency', currency:'CAD', maximumFractionDigits: 0 }).format(out.interval.high);
          rangeText.textContent = `${low} — ${high}`;
          covText.textContent   = `coverage: ${(out.interval.coverage*100 || 0).toFixed(0)}%`;
          rangeWrap.classList.remove('hidden');
        } else {
          rangeWrap.classList.add('hidden');
        }

        // Clear inline errors on success
        clearFieldError(document.getElementById('beds'),  document.getElementById('bedsHelp'));
        clearFieldError(document.getElementById('baths'), document.getElementById('bathsHelp'));
      } catch (err) {
        showAlert('error', err.message || String(err));
        priceText.textContent = '—';
        versionTxt.textContent = 'model: —';
      }
    });
  } catch (err) {
    console.error(err);
    alert('Failed to initialize app: ' + (err.message || String(err)));
  }
}

main();