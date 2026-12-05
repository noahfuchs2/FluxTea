// Konstanten für Physik
const C_W = 4.18; // J/(g*K) Wasser
const C_ICE = 2.1; // J/(g*K) Eis
const L_F = 334;   // J/g Schmelzwärme

// DOM Elemente cachen
const els = {
    vol: document.getElementById('vol'),
    t_target: document.getElementById('t_target'),
    t_hot: document.getElementById('t_hot'),
    method: document.getElementById('method'),
    t_cold_ice: document.getElementById('t_cold_ice'),
    t_cold_water: document.getElementById('t_cold_water'),
    iceGroup: document.getElementById('ice-temp-group'),
    waterGroup: document.getElementById('water-temp-group'),
    resHot: document.getElementById('res_hot'),
    resCold: document.getElementById('res_cold'),
    resTotal: document.getElementById('res_total'),
    resTypeText: document.getElementById('res_type_text'),
    log: document.getElementById('formula-log')
};

// Hilfsfunktion um Zahlen-Ranges zu erstellen
function populateSelect(id, start, end, selected, step = 1) {
    const el = document.getElementById(id);
    el.innerHTML = '';
    for (let i = start; i <= end; i += step) {
        const opt = document.createElement('option');
        opt.value = i;
        opt.text = i + " °C";
        if (i === selected) opt.selected = true;
        el.appendChild(opt);
    }
}

// Ranges initialisieren (Damit das Rad schön voll ist)
populateSelect('t_target', 20, 80, 54); // Trinktemp 20-80
populateSelect('t_hot', 60, 100, 90);   // Tee Temp 60-100
populateSelect('t_cold_water', 4, 25, 10); // Kaltwasser 4-25

// --- Einstellungen dauerhaft speichern (localStorage) ---
const STORAGE_KEY = 'fluxtea-settings';

function saveSettings() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
            vol: els.vol.value,
            t_target: els.t_target.value,
            t_hot: els.t_hot.value,
            method: els.method.value,
            t_cold_ice: els.t_cold_ice.value,
            t_cold_water: els.t_cold_water.value
        }));
    } catch (e) { /* z.B. privater Modus – egal */ }
}

function setSelectValue(select, value) {
    if (value === undefined || value === null) return;
    const hasOption = Array.from(select.options).some(o => o.value === String(value));
    if (hasOption) select.value = String(value);
}

function loadSettings() {
    try {
        const s = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
        if (s.vol !== undefined) els.vol.value = s.vol;
        setSelectValue(els.t_target, s.t_target);
        setSelectValue(els.t_hot, s.t_hot);
        setSelectValue(els.method, s.method);
        setSelectValue(els.t_cold_ice, s.t_cold_ice);
        setSelectValue(els.t_cold_water, s.t_cold_water);
    } catch (e) { /* defekter Speicher – Defaults nutzen */ }
}

// Event Listener für alle Inputs
[els.vol, els.t_target, els.t_hot, els.t_cold_ice, els.t_cold_water].forEach(el => {
    el.addEventListener('input', calculate); // Für Tippen
    el.addEventListener('change', calculate); // Sicherer für Selects
});

els.method.addEventListener('change', () => {
    toggleMethod();
    calculate();
});

function toggleMethod() {
    if(els.method.value === 'ice') {
        els.iceGroup.classList.remove('hidden');
        els.waterGroup.classList.add('hidden');
        els.resTypeText.innerText = "g Eis";
    } else {
        els.iceGroup.classList.add('hidden');
        els.waterGroup.classList.remove('hidden');
        els.resTypeText.innerText = "g Wasser";
    }
}

function calculate() {
    // Werte parsen (Fallback auf 0 um NaN zu vermeiden)
    const V_total = Math.max(0, parseFloat(els.vol.value) || 0);
    const T_target = parseFloat(els.t_target.value) || 0;
    const T_hot = parseFloat(els.t_hot.value) || 0;
    const method = els.method.value;
    
    let m_hot = 0, m_cold = 0;
    let logHTML = "";

    if (T_target >= T_hot) {
        // Zieltemperatur liegt auf oder über der Tee-Temperatur: keine Kühlung nötig
        m_hot = V_total;
        logHTML += createStepLog("Hinweis",
            "Die Zieltemperatur liegt über der Tee-Temperatur.",
            "Es ist keine Kühlung nötig – der Tee wird unverdünnt serviert."
        );
    } else if (method === 'water') {
        // --- WASSER LOGIK ---
        const T_cold = parseFloat(els.t_cold_water.value) || 0;
        
        const delta_hot = T_hot - T_target;
        const delta_cold = T_target - T_cold;
        
        // Division durch Null verhindern
        if ((delta_hot + delta_cold) !== 0) {
            m_hot = V_total * delta_cold / (delta_hot + delta_cold);
            m_cold = V_total - m_hot;
        }

        logHTML += createStepLog("1. Temperatur-Differenzen", 
            `ΔT_heiß = ${T_hot} - ${T_target} = <span class='highlight'>${delta_hot.toFixed(1)} K</span>`,
            `ΔT_kalt = ${T_target} - ${T_cold} = <span class='highlight'>${delta_cold.toFixed(1)} K</span>`
        );

        logHTML += createStepLog("2. Mischung berechnen", 
            `Formel: V_ges * ΔT_kalt / (ΔT_heiß + ΔT_kalt)`,
            `m_heiß = ${V_total} * ${delta_cold.toFixed(1)} / ${(delta_hot + delta_cold).toFixed(1)}`,
            `m_heiß = <span class='highlight'>${m_hot.toFixed(1)} g</span>`
        );

    } else {
        // --- EIS LOGIK ---
        const T_ice_start = parseFloat(els.t_cold_ice.value) || 0;

        const E_loss_tea_per_g = C_W * (T_hot - T_target);
        
        // Energieaufnahme Eis
        const E_warmup_ice = C_ICE * Math.abs(T_ice_start - 0); // Delta T bis 0
        const E_melting = L_F;
        const E_warmup_water = C_W * (T_target - 0); // Delta T von 0 bis Ziel
        const E_gain_ice_per_g = E_warmup_ice + E_melting + E_warmup_water;

        if ((E_gain_ice_per_g + E_loss_tea_per_g) !== 0) {
            const m_ice = V_total * E_loss_tea_per_g / (E_gain_ice_per_g + E_loss_tea_per_g);
            m_hot = V_total - m_ice;
            m_cold = m_ice;
        }

        logHTML += createStepLog("1. Energiebilanz Tee (Abgabe)",
            `Pro Gramm: 4.18 * (${T_hot} - ${T_target})`,
            `= <span class='highlight'>${E_loss_tea_per_g.toFixed(1)} J/g</span>`
        );

        logHTML += createStepLog("2. Energiebilanz Eis (Aufnahme)",
            `a) Aufwärmen: ${E_warmup_ice.toFixed(1)} J`,
            `b) Schmelzen: <b>${E_melting} J</b>`,
            `c) Erwärmen: ${E_warmup_water.toFixed(1)} J`,
            `Summe: <span class='highlight'>${E_gain_ice_per_g.toFixed(1)} J/g</span>`
        );

        const ratio = E_loss_tea_per_g > 0 ? (E_loss_tea_per_g / E_gain_ice_per_g) : 0;
        
        logHTML += createStepLog("3. Ergebnis",
            `Verhältnis Tee:Eis ≈ ${ratio.toFixed(2)}:1`,
            `Eis-Menge: <span class='highlight'>${m_cold.toFixed(1)} g</span>`
        );
    }

    // UI Update
    els.resHot.innerText = Math.round(m_hot);
    els.resCold.innerText = Math.round(m_cold);
    els.resTotal.innerText = Math.round(m_hot + m_cold);
    els.log.innerHTML = logHTML;

    saveSettings();
}

function createStepLog(title, ...rows) {
    return `<div class='step'>
                <div class='step-title'>${title}</div>
                ${rows.map(r => `<div class='math-row'>${r}</div>`).join('')}
            </div>`;
}

// --- Installations-Hinweis (iOS: Home-Screen, andere Plattformen: Install-Button) ---
const PROMPT_DISMISS_KEY = 'fluxtea-prompt-dismissed';
let deferredInstallEvent = null;

function setupInstallPrompt() {
    const prompt = document.getElementById('install-prompt');
    const promptAction = document.getElementById('prompt-action');
    const promptSubtitle = document.getElementById('prompt-subtitle');

    const dismiss = () => {
        prompt.classList.add('hidden');
        try { sessionStorage.setItem(PROMPT_DISMISS_KEY, '1'); } catch (e) { /* egal */ }
    };

    document.getElementById('close-prompt').addEventListener('click', dismiss);

    let dismissed = false;
    try { dismissed = sessionStorage.getItem(PROMPT_DISMISS_KEY) === '1'; } catch (e) { /* egal */ }
    if (dismissed) return;

    // 1. Prüfen ob iOS (iPhone/iPad/iPod)
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
    
    // 2. Prüfen ob bereits im "Standalone" (App) Modus
    const isStandalone = window.navigator.standalone === true
        || window.matchMedia('(display-mode: standalone)').matches;

    if (isIOS && !isStandalone) {
        // iOS: Hinweis auf "Teilen -> Zum Home-Bildschirm"
        prompt.classList.add('ios');
        promptSubtitle.innerText = 'Tippe auf Teilen und dann auf „Zum Home-Bildschirm“.';
        setTimeout(() => prompt.classList.remove('hidden'), 2000);
    }

    // Andere Plattformen: Installations-Button anbieten, sobald der Browser es erlaubt
    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferredInstallEvent = e;
        if (isIOS || isStandalone) return;
        promptAction.classList.remove('hidden');
        promptSubtitle.innerText = 'Als App installieren – für schnellen Zugriff.';
        prompt.classList.remove('hidden');
    });

    promptAction.addEventListener('click', async () => {
        if (!deferredInstallEvent) return;
        deferredInstallEvent.prompt();
        try {
            const choice = await deferredInstallEvent.userChoice;
            if (choice && choice.outcome === 'accepted') {
                prompt.classList.add('hidden');
            }
        } catch (e) { /* egal */ }
        deferredInstallEvent = null;
    });

    window.addEventListener('appinstalled', () => {
        prompt.classList.add('hidden');
        deferredInstallEvent = null;
    });
}

// --- Service Worker registrieren (Voraussetzung für PWA-Installation) ---
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js').catch((err) => {
            console.warn('[ServiceWorker] Registrierung fehlgeschlagen:', err);
        });
    });
}

// --- Initialer Start: Reihenfolge ist wichtig ---
loadSettings();
toggleMethod();
calculate();
setupInstallPrompt();
