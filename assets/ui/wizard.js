/**
 * wizard.js — EcoVerta v7
 * - Onglet par site aux étapes 3 (État actuel) et 4 (État projeté)
 * - Sélecteur de scénario (sobriété / intermédiaire / ambitieux) par site
 * - Zone climatique H1/H2/H3 par site
 * - Heures d'occupation par site
 */

import { clone } from '../core/helpers.js';
import { createEmptySite } from '../core/state.js';
import { renderSiteForm } from './site-form.js';
import { MEASURES_CATALOG, SCENARIOS } from '../data/measures-catalog.js';

function getNestedValue(obj, path) {
  return path.split('.').reduce((ref, key) => ref?.[key], obj);
}

function syncInputValue(input, value) {
  if (input.tagName === 'SELECT') {
    const opt = [...input.options].find(o => o.value === String(value ?? ''));
    if (opt) input.value = opt.value;
  } else if (input.type === 'checkbox') {
    input.checked = !!value;
  } else {
    input.value = value ?? '';
  }
}

// ─── U-values fenêtres / portes ───────────────────────────────────────────────
const U_FENETRES = [
  { label:'Simple vitrage',           U:5.0 },
  { label:'Double vitrage ancien',    U:3.0 },
  { label:'Double vitrage standard',  U:2.6 },
  { label:'Double vitrage performant',U:1.6 },
  { label:'Triple vitrage',           U:1.0 }
];
const U_PORTES = [
  { label:'Pleine ancienne non isolée', U:3.5 },
  { label:'Pleine isolée',              U:1.8 },
  { label:'Vitrée ancienne',            U:3.0 },
  { label:'Vitrée isolée',              U:1.6 }
];
const uOpts = (list, current) => list.map(o =>
  `<option value="${o.U}" ${String(o.U) === String(current) ? 'selected' : ''}>${o.label} (U=${o.U})</option>`
).join('');

// ─── Rendu état actuel ────────────────────────────────────────────────────────
function renderCurrentSiteForm(site) {
  const env = site.currentState.envelope;
  return `
    <div class="ev-grid g3" data-site-form>
      <div class="ev-field"><label>Performance du bâtiment</label>
        <select class="ev-select" data-bind="identity.buildingPerf">
          <option value="Tres">Très énergivore (&gt; 420 kWh/m²)</option>
          <option value="Energivore">Énergivore (330–420 kWh/m²)</option>
          <option value="Insuffisante">Insuffisante (250–330 kWh/m²)</option>
          <option value="Convenable">Convenable (110–250 kWh/m²)</option>
          <option value="Bonne">Bonne (&lt; 110 kWh/m²)</option>
        </select></div>
      <div class="ev-field"><label>Zone climatique</label>
        <select class="ev-select" data-bind="identity.climateZone">
          <option value="H1">H1 — Nord / altitude (froid)</option>
          <option value="H2">H2 — Centre (tempéré)</option>
          <option value="H3">H3 — Sud / Méditerranée (doux)</option>
        </select></div>
      <div class="ev-field"><label>Occupation (h/jour)</label>
        <input class="ev-input" type="number" min="1" max="24" step="1"
          data-bind="data.occupancyHoursPerDay"
          value="${site.data.occupancyHoursPerDay ?? 10}" /></div>
      <div class="ev-field"><label>Énergie chauffage</label>
        <select class="ev-select" data-bind="currentState.heatingEnergy">
          <option value="gaz">Gaz naturel</option>
          <option value="fioul">Fioul</option>
          <option value="electricite">Électricité</option>
          <option value="reseau_chaleur">Réseau de chaleur</option>
          <option value="bois">Bois</option>
          <option value="granules">Granulés bois</option>
        </select></div>
      <div class="ev-field"><label>Système chauffage</label>
        <select class="ev-select" data-bind="currentState.heatingSystem">
          <option value="chaudiere_gaz">Chaudière gaz</option>
          <option value="chaudiere_fioul">Chaudière fioul</option>
          <option value="effet_joule">Électrique direct</option>
          <option value="pac">PAC existante</option>
        </select></div>
      <div class="ev-field"><label>GTB actuelle</label>
        <select class="ev-select" data-bind="currentState.gtbLevel">
          <option value="aucune">Aucune</option>
          <option value="partielle">Partielle</option>
          <option value="avancee">Avancée</option>
        </select></div>
      <div class="ev-field"><label>Éclairage actuel</label>
        <select class="ev-select" data-bind="currentState.lighting">
          <option value="incandescent">Incandescent</option>
          <option value="fluocompact">Fluocompact</option>
          <option value="led">LED</option>
        </select></div>
      <div class="ev-field"><label>Qualité des données</label>
        <select class="ev-select" data-bind="data.dataQuality">
          <option value="low">Faible (estimation)</option>
          <option value="medium">Moyenne (factures)</option>
          <option value="good">Bonne (sous-comptage)</option>
        </select></div>
      <div class="ev-field"><label>R murs (m²K/W)</label>
        <input class="ev-input" type="number" min="0" step="0.1"
          data-bind="currentState.envelope.wallR"
          value="${env.wallR ?? ''}" placeholder="Ex. 1.5" /></div>
      <div class="ev-field"><label>R toiture (m²K/W)</label>
        <input class="ev-input" type="number" min="0" step="0.1"
          data-bind="currentState.envelope.roofR"
          value="${env.roofR ?? ''}" placeholder="Ex. 3.0" /></div>
      <div class="ev-field"><label>Uw fenêtres (W/m²K)</label>
        <input class="ev-input" type="number" min="0" step="0.1"
          data-bind="currentState.envelope.windowUw"
          value="${env.windowUw ?? ''}" placeholder="Ex. 2.4" /></div>
    </div>`;
}

// ─── Rendu état projeté ───────────────────────────────────────────────────────
function renderProjectedSiteForm(site) {
  const sel = site.projectState?.selectedMeasures ?? [];
  const men = site.projectState?.menuiseries ?? {};
  const pv  = site.projectState?.pv ?? {};
  const fin = site.financial ?? {};
  const activeScenario = site.projectState?.scenario ?? 'intermediaire';

  // Sélecteur de scénario
  const scenarioCards = Object.values(SCENARIOS).map(sc => {
    const active = sc.id === activeScenario;
    return `
      <label class="ev-scenario-card ${active ? 'is-active' : ''}" style="cursor:pointer;">
        <input type="radio" name="scenario_${site.id}" value="${sc.id}"
          class="scenario-radio" ${active ? 'checked' : ''} style="display:none;">
        <div class="ev-scenario-card__head">
          <strong>${sc.label}</strong>
          <div class="ev-scenario-card__tags">
            ${sc.tags.map(t => `<span class="ev-tag">${t}</span>`).join('')}
          </div>
        </div>
        <p class="ev-scenario-card__desc">${sc.description}</p>
        <div class="ev-scenario-card__mults">
          <span>Gain ×${sc.gainMultiplier}</span>
          <span>CAPEX ×${sc.capexMultiplier}</span>
        </div>
      </label>`;
  }).join('');

  const postChecks = MEASURES_CATALOG.map(m => `
    <label class="ev-check" style="cursor:pointer;">
      <input type="checkbox" class="cb-measure" data-measure-id="${m.id}"
        ${sel.includes(m.id) ? 'checked' : ''} />
      <span>${m.label}
        ${m.roiTarget ? `<br><small style="color:#557265;font-weight:400">${m.roiTarget}</small>` : ''}
      </span>
    </label>`).join('');

  return `
    <div data-site-form>
      <!-- Scénario d'ambition -->
      <div class="ev-section-box">
        <h4>Scénario d'ambition travaux</h4>
        <div class="ev-scenario-row" style="margin-top:10px">${scenarioCards}</div>
      </div>

      <!-- Postes -->
      <div class="ev-section-box">
        <div class="ev-section-box__head">
          <h4>Postes de travaux</h4>
          <label class="ev-check" style="cursor:pointer;margin:0">
            <input type="checkbox" id="cbAll" /><span>Tout sélectionner</span>
          </label>
        </div>
        <div class="ev-checks" id="postsGrid">${postChecks}</div>
      </div>

      <!-- Menuiseries -->
      <div class="ev-section-box">
        <h4>Menuiseries (fenêtres + portes)</h4>
        <div class="ev-grid g3" style="margin-top:10px">
          <div class="ev-field"><label>Surface vitrée (m²)</label>
            <input class="ev-input" type="number" min="0" step="1"
              data-bind="projectState.menuiseries.surfaceFenetres"
              value="${men.surfaceFenetres ?? 120}" /></div>
          <div class="ev-field"><label>Fenêtres — avant</label>
            <select class="ev-select" data-bind="projectState.menuiseries.uFenetresAvant">
              ${uOpts(U_FENETRES, men.uFenetresAvant ?? 5.0)}
            </select></div>
          <div class="ev-field"><label>Fenêtres — après</label>
            <select class="ev-select" data-bind="projectState.menuiseries.uFenetresApres">
              ${uOpts(U_FENETRES, men.uFenetresApres ?? 1.6)}
            </select></div>
          <div class="ev-field"><label>Surface portes (m²)</label>
            <input class="ev-input" type="number" min="0" step="1"
              data-bind="projectState.menuiseries.surfacePortes"
              value="${men.surfacePortes ?? 20}" /></div>
          <div class="ev-field"><label>Portes — avant</label>
            <select class="ev-select" data-bind="projectState.menuiseries.uPortesAvant">
              ${uOpts(U_PORTES, men.uPortesAvant ?? 3.5)}
            </select></div>
          <div class="ev-field"><label>Portes — après</label>
            <select class="ev-select" data-bind="projectState.menuiseries.uPortesApres">
              ${uOpts(U_PORTES, men.uPortesApres ?? 1.8)}
            </select></div>
        </div>
      </div>

      <!-- PV -->
      <div class="ev-section-box">
        <div class="ev-section-box__head">
          <h4>Photovoltaïque</h4>
          <label class="ev-check" style="cursor:pointer;margin:0">
            <input type="checkbox" id="pvEnabled" ${pv.enabled ? 'checked':''} />
            <span>Activer</span>
          </label>
        </div>
        <div class="ev-grid g4" id="pvFields" style="${pv.enabled?'':'display:none'};margin-top:10px">
          <div class="ev-field"><label>Puissance (kWc)</label>
            <input class="ev-input" type="number" min="0" step="1"
              data-bind="projectState.pv.kwc" value="${pv.kwc ?? 0}" /></div>
          <div class="ev-field"><label>Coût (€/kWc)</label>
            <input class="ev-input" type="number" min="0" step="10"
              data-bind="projectState.pv.capexPerKwc" value="${pv.capexPerKwc ?? 1400}" /></div>
          <div class="ev-field"><label>Autoconso. (%)</label>
            <input class="ev-input" type="number" min="0" max="100" step="1"
              id="pvSelfInput" value="${Math.round((pv.selfConsumptionRate ?? 0.7) * 100)}" /></div>
          <div class="ev-field"><label>Productible (kWh/kWc/an)</label>
            <input class="ev-input" type="number" min="0" step="10"
              data-bind="projectState.pv.yieldKwhPerKwc" value="${pv.yieldKwhPerKwc ?? 1100}" /></div>
        </div>
      </div>

      <!-- Subventions -->
      <div class="ev-grid g2">
        <div class="ev-field"><label>Subventions estimées (%)</label>
          <input class="ev-input" type="number" min="0" max="80" step="5"
            data-bind="financial.subsidiesPct" value="${fin.subsidiesPct ?? 20}" /></div>
        <div class="ev-field"><label>Upgrade GTB</label>
          <select class="ev-select" data-bind="projectState.gtbUpgrade">
            <option value="aucun">Aucun</option>
            <option value="gtb_b">GTB classe B</option>
            <option value="gtb_a">GTB classe A</option>
          </select></div>
      </div>
    </div>`;
}

// ─── Wizard factory ───────────────────────────────────────────────────────────
export function createWizard({
  steps, rootEl, stepsNavEl, titleEl, subtitleEl, remainEl, progressFillEl,
  getProject, setProject, onCompute,
  portfolioView, resultsView, leadGate, onReset
}) {
  let currentStep     = 0;
  let activeSiteIndex = 0;

  function renderStepsNav() {
    stepsNavEl.innerHTML = steps.map((step, i) => `
      <button type="button"
        class="ev-step ${i === currentStep ? 'is-active' : ''} ${i < currentStep ? 'is-done' : ''}"
        data-step="${i}" aria-current="${i === currentStep ? 'step' : 'false'}">
        <div class="ev-step__n">${i < currentStep ? '✓' : i + 1}</div>
        <div><b>${step.short}</b><span>${step.subtitle}</span></div>
      </button>`).join('');

    stepsNavEl.querySelectorAll('[data-step]').forEach(btn => {
      btn.addEventListener('click', () => {
        const next = Number(btn.dataset.step);
        if (next <= currentStep || next === currentStep + 1) {
          activeSiteIndex = 0; currentStep = next; render();
        }
      });
    });
  }

  function updateHeader() {
    const rem = steps.length - currentStep - 1;
    titleEl.textContent    = `Étape ${currentStep + 1} sur ${steps.length} — ${steps[currentStep].title}`;
    subtitleEl.textContent = steps[currentStep].description;
    remainEl.textContent   = rem > 0 ? `${rem} étape${rem > 1 ? 's' : ''} restante${rem > 1 ? 's' : ''}` : 'Dernière étape';
    progressFillEl.style.width = `${((currentStep + 1) / steps.length) * 100}%`;
  }

  function patchProject(path, value, siteIndex = 0) {
    const project = clone(getProject());
    const isSite  = path.startsWith('site:');
    const root    = isSite ? project.sites[siteIndex] : project;
    const parts   = (isSite ? path.replace('site:', '') : path).split('.');
    let ref = root;
    for (let i = 0; i < parts.length - 1; i++) {
      if (ref[parts[i]] === undefined) ref[parts[i]] = {};
      ref = ref[parts[i]];
    }
    ref[parts[parts.length - 1]] = value;
    project.meta.updatedAt = new Date().toISOString();
    setProject(project);
  }

  function bindProjectInputs(scope = rootEl) {
    scope.querySelectorAll('[data-project-bind]').forEach(input => {
      const path = input.dataset.projectBind;
      syncInputValue(input, getNestedValue(getProject(), path));
      input.addEventListener('input', () => {
        const v = input.type === 'checkbox' ? input.checked : input.type === 'number' ? Number(input.value) : input.value;
        patchProject(path, v);
      });
    });
  }

  function bindSiteInputs(scope, siteIndex) {
    scope.querySelectorAll('[data-bind]').forEach(input => {
      const path = input.dataset.bind;
      syncInputValue(input, getNestedValue(getProject().sites[siteIndex], path));
      input.addEventListener('input', () => {
        const v = input.type === 'checkbox' ? input.checked : input.type === 'number' ? Number(input.value) : input.value;
        patchProject(`site:${path}`, v, siteIndex);
      });
    });
  }

  function renderSiteTabBar(container, sites, siteIndex) {
    const bar = container.querySelector('#siteTabBar');
    if (!bar) return;
    bar.innerHTML = sites.map((site, i) => `
      <button type="button" class="ev-site-tab ${i === siteIndex ? 'is-active' : ''}"
        data-site-tab="${i}">
        <span class="ev-site-tab__dot"></span>
        <span class="ev-site-tab__name">${site.identity.name || 'Site ' + (i + 1)}</span>
        ${sites.length > 1 ? `<span class="ev-site-tab__remove" data-site-remove="${i}" title="Supprimer">×</span>` : ''}
      </button>`).join('') +
      `<button type="button" class="ev-site-tab ev-site-tab--add" id="addSiteTabBtn">+ Site</button>`;

    bar.querySelectorAll('[data-site-tab]').forEach(btn => {
      btn.addEventListener('click', e => {
        if (e.target.dataset.siteRemove !== undefined) return;
        activeSiteIndex = Number(btn.dataset.siteTab);
        renderPanel();
      });
    });
    bar.querySelectorAll('[data-site-remove]').forEach(span => {
      span.addEventListener('click', e => {
        e.stopPropagation();
        const idx = Number(span.dataset.siteRemove);
        if (!confirm(`Supprimer "${sites[idx].identity.name}" ?`)) return;
        const project = clone(getProject());
        project.sites.splice(idx, 1);
        setProject(project);
        activeSiteIndex = Math.min(activeSiteIndex, project.sites.length - 1);
        renderPanel();
      });
    });
    bar.querySelector('#addSiteTabBtn')?.addEventListener('click', () => {
      const project = clone(getProject());
      const site = createEmptySite();
      site.identity.name = `Site ${project.sites.length + 1}`;
      project.sites.push(site);
      setProject(project);
      activeSiteIndex = project.sites.length - 1;
      renderPanel();
    });
  }

  // ── Panels ────────────────────────────────────────────────────────────────
  function panelProject() {
    const project = getProject();
    return `
      <section class="ev-panel is-active">
        <div class="ev-panel__head">
          <div><div class="ev-eyebrow">Étape 1</div><h2 class="ev-title">Portefeuille &amp; objectif</h2></div>
          <div class="ev-chip ev-chip--soft">Projet</div>
        </div>
        <div class="ev-grid g2">
          <div class="ev-field"><label>Nom du projet</label>
            <input class="ev-input" data-project-bind="meta.projectName"
              value="${project.meta.projectName}" placeholder="Ex. Portefeuille Île-de-France" /></div>
          <div class="ev-field"><label>Type de client</label>
            <select class="ev-select" data-project-bind="meta.customerType">
              <option value="tertiaire_prive">Tertiaire privé</option>
              <option value="public">Secteur public</option>
              <option value="copropriete">Copropriété</option>
              <option value="industrie">Industrie</option>
            </select></div>
          <div class="ev-field"><label>Objectif principal</label>
            <select class="ev-select" data-project-bind="meta.objective">
              <option value="economies">Réduction des consommations</option>
              <option value="decarbonation">Décarbonation</option>
              <option value="conformite">Conformité / trajectoire</option>
              <option value="valorisation">Valorisation patrimoniale</option>
            </select></div>
          <div class="ev-field"><label>Horizon cible</label>
            <select class="ev-select" data-project-bind="meta.horizon">
              <option value="2030">2030</option><option value="2035">2035</option>
              <option value="2040">2040</option><option value="2050">2050</option>
            </select></div>
        </div>
        <div class="ev-actions"><button class="ev-btn ev-btn--dark" data-next>Étape suivante →</button></div>
      </section>`;
  }

  function panelSites() {
    const project = getProject();
    return `
      <section class="ev-panel is-active">
        <div class="ev-panel__head">
          <div><div class="ev-eyebrow">Étape 2</div><h2 class="ev-title">Sites du portefeuille</h2></div>
          <div class="ev-chip ev-chip--soft">${project.sites.length} site(s)</div>
        </div>
        <div id="siteTabBar" class="ev-site-tabs" style="margin-bottom:14px"></div>
        <div id="siteFormContainer">${renderSiteForm(project.sites[activeSiteIndex])}</div>
        <div class="ev-actions">
          <button class="ev-btn ev-btn--light" data-prev>← Retour</button>
          <button class="ev-btn ev-btn--dark" data-next>Étape suivante →</button>
        </div>
      </section>`;
  }

  function panelCurrent() {
    const project = getProject();
    const site    = project.sites[activeSiteIndex];
    const hint    = project.sites.length > 1
      ? `<p class="ev-hint" style="margin-bottom:10px">Naviguez entre les onglets pour renseigner chaque bâtiment.</p>` : '';
    return `
      <section class="ev-panel is-active">
        <div class="ev-panel__head">
          <div><div class="ev-eyebrow">Étape 3</div><h2 class="ev-title">État actuel</h2></div>
          <div class="ev-chip ev-chip--soft">${site.identity.name}</div>
        </div>
        ${hint}
        <div id="siteTabBar" class="ev-site-tabs" style="margin-bottom:14px"></div>
        <div id="siteFormContainer">${renderCurrentSiteForm(site)}</div>
        <div class="ev-actions">
          <button class="ev-btn ev-btn--light" data-prev>← Retour</button>
          <button class="ev-btn ev-btn--dark" data-next>Étape suivante →</button>
        </div>
      </section>`;
  }

  function panelProjectState() {
    const project = getProject();
    const site    = project.sites[activeSiteIndex];
    const hint    = project.sites.length > 1
      ? `<p class="ev-hint" style="margin-bottom:10px">Chaque site peut avoir un scénario et des postes différents.</p>` : '';
    return `
      <section class="ev-panel is-active">
        <div class="ev-panel__head">
          <div><div class="ev-eyebrow">Étape 4</div><h2 class="ev-title">État projeté &amp; travaux</h2></div>
          <div class="ev-chip ev-chip--soft">${site.identity.name}</div>
        </div>
        ${hint}
        <div id="siteTabBar" class="ev-site-tabs" style="margin-bottom:14px"></div>
        <div id="siteFormContainer">${renderProjectedSiteForm(site)}</div>
        <div class="ev-actions">
          <button class="ev-btn ev-btn--light" data-prev>← Retour</button>
          <button class="ev-btn ev-btn--dark" data-next>Voir les résultats →</button>
        </div>
      </section>`;
  }

  function panelResults() {
    let auditResult;
    try { auditResult = onCompute(); } catch (e) { console.error('[Wizard]', e); auditResult = null; }
    return `
      <section class="ev-panel is-active">
        <div class="ev-panel__head">
          <div><div class="ev-eyebrow">Étape 5</div><h2 class="ev-title">Résultats &amp; export</h2></div>
          <div class="ev-chip ev-chip--soft">Analyse</div>
        </div>
        ${portfolioView.render(getProject(), auditResult)}
        <div style="margin-top:16px">${resultsView.render(auditResult)}</div>
        <div style="margin-top:16px" id="leadGateMount">${leadGate.render()}</div>
        <div class="ev-actions">
          <button class="ev-btn ev-btn--light" data-prev>← Retour</button>
          <button class="ev-btn ev-btn--light" id="resetProjectBtn">↺ Nouvelle simulation</button>
        </div>
      </section>`;
  }

  // ── Binding panels 3 & 4 ─────────────────────────────────────────────────
  function bindCurrentPanel(container, siteIndex) {
    bindSiteInputs(container, siteIndex);
  }

  function bindProjectedPanel(container, siteIndex) {
    bindSiteInputs(container, siteIndex);

    // Scénario radios
    container.querySelectorAll('.scenario-radio').forEach(radio => {
      radio.addEventListener('change', () => {
        patchProject('site:projectState.scenario', radio.value, siteIndex);
        // Mettre à jour l'apparence des cards
        container.querySelectorAll('.ev-scenario-card').forEach(card => {
          card.classList.toggle('is-active', card.querySelector('input')?.value === radio.value);
        });
      });
    });

    // Checkboxes postes
    const updateMeasures = () => {
      const ids = [...container.querySelectorAll('.cb-measure:checked')].map(cb => cb.dataset.measureId);
      patchProject('site:projectState.selectedMeasures', ids, siteIndex);
    };
    container.querySelectorAll('.cb-measure').forEach(cb => cb.addEventListener('change', updateMeasures));
    container.querySelector('#cbAll')?.addEventListener('change', e => {
      container.querySelectorAll('.cb-measure').forEach(cb => { cb.checked = e.target.checked; });
      updateMeasures();
    });

    // PV toggle
    const pvEnabled = container.querySelector('#pvEnabled');
    const pvFields  = container.querySelector('#pvFields');
    pvEnabled?.addEventListener('change', () => {
      pvFields.style.display = pvEnabled.checked ? '' : 'none';
      patchProject('site:projectState.pv.enabled', pvEnabled.checked, siteIndex);
    });
    const pvSelf = container.querySelector('#pvSelfInput');
    pvSelf?.addEventListener('input', () => {
      patchProject('site:projectState.pv.selfConsumptionRate', Number(pvSelf.value) / 100, siteIndex);
    });
  }

  // ── Render ────────────────────────────────────────────────────────────────
  function renderPanel() {
    const builders = [panelProject, panelSites, panelCurrent, panelProjectState, panelResults];
    rootEl.innerHTML = builders[currentStep]();

    if (currentStep === 0) bindProjectInputs(rootEl);

    if (currentStep === 1) {
      renderSiteTabBar(rootEl, getProject().sites, activeSiteIndex);
      const fc = rootEl.querySelector('#siteFormContainer');
      if (fc) {
        bindSiteInputs(fc, activeSiteIndex);
        fc.querySelectorAll('[data-bind="identity.name"]').forEach(input => {
          input.addEventListener('input', () => renderSiteTabBar(rootEl, getProject().sites, activeSiteIndex));
        });
      }
    }

    if (currentStep === 2) {
      renderSiteTabBar(rootEl, getProject().sites, activeSiteIndex);
      const fc = rootEl.querySelector('#siteFormContainer');
      if (fc) bindCurrentPanel(fc, activeSiteIndex);
      const chip = rootEl.querySelector('.ev-chip.ev-chip--soft');
      if (chip) chip.textContent = getProject().sites[activeSiteIndex]?.identity?.name ?? '';
    }

    if (currentStep === 3) {
      renderSiteTabBar(rootEl, getProject().sites, activeSiteIndex);
      const fc = rootEl.querySelector('#siteFormContainer');
      if (fc) bindProjectedPanel(fc, activeSiteIndex);
      const chip = rootEl.querySelector('.ev-chip.ev-chip--soft');
      if (chip) chip.textContent = getProject().sites[activeSiteIndex]?.identity?.name ?? '';
    }

    if (currentStep === 4) leadGate.bind(rootEl.querySelector('#leadGateMount'));

    rootEl.querySelectorAll('[data-next]').forEach(btn => btn.addEventListener('click', () => {
      if (currentStep < steps.length - 1) { activeSiteIndex = 0; currentStep++; render(); }
    }));
    rootEl.querySelectorAll('[data-prev]').forEach(btn => btn.addEventListener('click', () => {
      if (currentStep > 0) { activeSiteIndex = 0; currentStep--; render(); }
    }));
    rootEl.querySelector('#resetProjectBtn')?.addEventListener('click', () => {
      if (!confirm('Réinitialiser la simulation ?')) return;
      onReset(); currentStep = 0; activeSiteIndex = 0; render();
    });
  }

  function render() {
    renderStepsNav(); updateHeader(); renderPanel();
    rootEl.scrollIntoView({ behavior:'smooth', block:'start' });
  }

  return { init: render };
}
