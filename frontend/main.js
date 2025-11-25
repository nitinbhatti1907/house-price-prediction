// Same-origin API on Spaces/Local
const API_BASE = '';

let RANGES = {
  Number_Beds: null,
  Number_Baths: null
};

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
  box.classList.remove('hidden', 'border-red-500', 'border-amber-500', 'border-emerald-500',
                       'bg-red-500/10', 'bg-amber-500/10', 'bg-emerald-500/10', 'text-red-300',
                       'text-amber-300', 'text-emerald-300');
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

function populateDropdowns(catalog) {
  const provSel = document.getElementById('province');
  const citySel = document.getElementById('city');
  const bedsInp = document.getElementById('beds');
  const bathsInp = document.getElementById('baths');
  const bedsHelp = document.getElementById('bedsHelp');
  const bathsHelp = document.getElementById('bathsHelp');

  // Save ranges
  RANGES = catalog.ranges || {};
  const br = RANGES['Number_Beds'] || {};
  const bar = RANGES['Number_Baths'] || {};

  // Set min/max/placeholder from catalog, so users can’t exceed limits
  if (br.min != null) setAttr(bedsInp, { min: br.min });
  if (br.max != null) setAttr(bedsInp, { max: br.max, placeholder: `${br.min}–${br.max}` });
  setHelp(bedsHelp, br.min != null && br.max != null ? `Allowed: ${br.min}–${br.max}` : '');

  if (bar.min != null) setAttr(bathsInp, { min: bar.min });
  if (bar.max != null) setAttr(bathsInp, { max: bar.max, placeholder: `${bar.min}–${bar.max}` });
  setHelp(bathsHelp, bar.min != null && bar.max != null ? `Allowed: ${bar.min}–${bar.max}` : '');

  // Fill province + city
  provSel.innerHTML = '';
  (catalog.provinces || []).forEach(p => {
    const opt = document.createElement('option');
    opt.value = p; opt.textContent = p;
    provSel.appendChild(opt);
  });

  function updateCities() {
    const selected = provSel.value;
    citySel.innerHTML = '';
    const list = (catalog.cities_by_province || {})[selected] || [];
    list.forEach(c => {
      const opt = document.createElement('option');
      opt.value = c; opt.textContent = c;
      citySel.appendChild(opt);
    });
  }
  provSel.addEventListener('change', updateCities);
  updateCities();

  // On input, clear per-field errors
  bedsInp.addEventListener('input', () => clearFieldError(bedsInp, bedsHelp));
  bathsInp.addEventListener('input', () => clearFieldError(bathsInp, bathsHelp));
}

function validateClient(payload) {
  const bedsInp = document.getElementById('beds');
  const bathsInp = document.getElementById('baths');
  const bedsHelp = document.getElementById('bedsHelp');
  const bathsHelp = document.getElementById('bathsHelp');

  hideAlert();
  let ok = true;

  const br = RANGES['Number_Beds'] || {};
  const bar = RANGES['Number_Baths'] || {};

  if (br.min != null && payload.beds < br.min) {
    setFieldError(bedsInp, bedsHelp, `Beds must be ≥ ${br.min}.`);
    ok = false;
  }
  if (br.max != null && payload.beds > br.max) {
    setFieldError(bedsInp, bedsHelp, `Beds must be ≤ ${br.max}.`);
    ok = false;
  }
  if (bar.min != null && payload.baths < bar.min) {
    setFieldError(bathsInp, bathsHelp, `Baths must be ≥ ${bar.min}.`);
    ok = false;
  }
  if (bar.max != null && payload.baths > bar.max) {
    setFieldError(bathsInp, bathsHelp, `Baths must be ≤ ${bar.max}.`);
    ok = false;
  }

  return ok;
}

async function predict(payload) {
  const res = await fetch(`${API_BASE}/predict`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    // Try parse FastAPI error and produce readable text
    let msg = 'Request failed.';
    try {
      const err = await res.json();
      if (Array.isArray(err.detail)) {
        // Collect field-wise messages
        const messages = [];
        err.detail.forEach(d => {
          const loc = Array.isArray(d.loc) ? d.loc.join('.') : '';
          const field = (loc.includes('beds') && 'Beds') || (loc.includes('baths') && 'Baths') || null;
          if (field && d.msg) messages.push(`${field}: ${d.msg.replace('Input ', '')}`);
        });
        if (messages.length) msg = messages.join('  •  ');
        // Also set inline messages
        const bedsInp = document.getElementById('beds');
        const bathsInp = document.getElementById('baths');
        const bedsHelp = document.getElementById('bedsHelp');
        const bathsHelp = document.getElementById('bathsHelp');
        messages.forEach(m => {
          if (m.toLowerCase().startsWith('beds')) setFieldError(bedsInp, bedsHelp, m.replace(/^Beds:\s?/, ''));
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

async function main() {
  try {
    const catalog = await fetchCatalog();
    populateDropdowns(catalog);

    const form = document.getElementById('predict-form');
    const resultPrice = document.getElementById('result-price'); // optional, if you use a dedicated span
    const resultEl = document.getElementById('result'); // or your existing result box

    form.addEventListener('submit', async (e) => {
      e.preventDefault();

      // Build payload
      const payload = {
        province: document.getElementById('province').value,
        city: document.getElementById('city').value,
        beds: parseInt(document.getElementById('beds').value, 10),
        baths: parseInt(document.getElementById('baths').value, 10),
      };

      // Client-side validation using ranges from catalog
      if (!validateClient(payload)) {
        showAlert('error', 'Please fix the highlighted fields.');
        return;
      }

      hideAlert();

      // Optional: set a loading state in your UI
      if (resultEl) resultEl.textContent = 'Predicting…';

      try {
        const out = await predict(payload);
        const dollars = Intl.NumberFormat(undefined, { style: 'currency', currency: 'CAD', maximumFractionDigits: 0 })
          .format(out.price_pred || 0);

        // Update your UI (adjust to your layout)
        if (resultEl) resultEl.textContent = `Estimated price: ${dollars} (model: ${out.model_version || 'n/a'})`;

        // clear inline errors on success
        clearFieldError(document.getElementById('beds'), document.getElementById('bedsHelp'));
        clearFieldError(document.getElementById('baths'), document.getElementById('bathsHelp'));
      } catch (err) {
        showAlert('error', err.message || String(err));
      }
    });
  } catch (err) {
    console.error(err);
    alert('Failed to initialize app: ' + (err.message || String(err)));
  }
}

main();