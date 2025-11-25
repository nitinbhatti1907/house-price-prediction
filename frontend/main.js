// Same-origin API
const API_BASE = '';

async function fetchCatalog() {
  const res = await fetch(`${API_BASE}/catalog`);
  if (!res.ok) throw new Error('Failed to load /catalog');
  return res.json();
}

function populateDropdowns(catalog) {
  const provSel = document.getElementById('province');
  const citySel = document.getElementById('city');

  provSel.innerHTML = '';
  citySel.innerHTML = '';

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
    // reflect on right panel
    document.getElementById('pillProvince').textContent = selected || '—';
    document.getElementById('pillCity').textContent = citySel.value || '—';
  }

  provSel.addEventListener('change', updateCities);
  citySel.addEventListener('change', () => {
    document.getElementById('pillCity').textContent = citySel.value || '—';
  });
  updateCities();
}

async function predict(payload) {
  const res = await fetch(`${API_BASE}/predict`, {
    method: 'POST',
    headers: {'Content-Type':'application/json'},
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || 'Prediction failed');
  }
  return res.json();
}

function setLoading(isLoading) {
  const btn = document.getElementById('predictBtn');
  const spin = document.getElementById('btnSpinner');
  btn.disabled = isLoading;
  btn.classList.toggle('opacity-60', isLoading);
  spin.classList.toggle('hidden', !isLoading);
}

function animatePrice(targetNumber, el, duration = 700) {
  const start = performance.now();
  const startVal = 0;
  function step(now){
    const t = Math.min(1, (now - start) / duration);
    const val = Math.floor(startVal + (targetNumber - startVal) * t);
    el.textContent = new Intl.NumberFormat(undefined, { style: 'currency', currency: 'CAD', maximumFractionDigits: 0 }).format(val);
    if (t < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

async function main() {
  const form = document.getElementById('predict-form');
  const resultEl = document.getElementById('priceText');
  const versionEl = document.getElementById('versionText');
  const alertBox = document.getElementById('alert');

  try {
    const catalog = await fetchCatalog();
    populateDropdowns(catalog);

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      alertBox.classList.add('hidden');
      resultEl.textContent = '…';
      versionEl.textContent = 'model: —';
      // hide metrics until updated
      document.getElementById('accWrap').classList.add('hidden');
      document.getElementById('rangeWrap').classList.add('hidden');
      setLoading(true);

      const payload = {
        province: document.getElementById('province').value,
        city: document.getElementById('city').value,
        beds: parseInt(document.getElementById('beds').value || '0', 10),
        baths: parseInt(document.getElementById('baths').value || '0', 10),
      };

      try {
        const out = await predict(payload);
        const price = Number(out.price_pred || 0);
        animatePrice(price, resultEl);
        versionEl.textContent = `model: ${out.model_version || 'n/a'}`;
        document.getElementById('pillProvince').textContent = payload.province;
        document.getElementById('pillCity').textContent = payload.city;

        // Expected accuracy %
        if (typeof out.expected_accuracy_pct === 'number') {
          document.getElementById('accText').textContent = `${out.expected_accuracy_pct}%`;
          document.getElementById('accWrap').classList.remove('hidden');
        }

        // Optional: Likely range (if API provides interval)
        if (out.interval && typeof out.interval.low === 'number' && typeof out.interval.high === 'number') {
          const { low, high, coverage } = out.interval;
          const fmt = v => new Intl.NumberFormat(undefined, { style:'currency', currency:'CAD', maximumFractionDigits: 0 }).format(v);
          document.getElementById('rangeText').textContent = `${fmt(low)} — ${fmt(high)}`;
          document.getElementById('covText').textContent = `coverage: ${Math.round((coverage || 0) * 100)}%`;
          document.getElementById('rangeWrap').classList.remove('hidden');
        }
      } catch (err) {
        alertBox.textContent = err.message || String(err);
        alertBox.classList.remove('hidden');
        resultEl.textContent = '—';
        versionEl.textContent = 'model: —';
      } finally {
        setLoading(false);
      }
    });
  } catch (err) {
    console.error(err);
    alert('Failed to initialize app: ' + (err.message || String(err)));
  }
}

main();