import { isEmail, isRequired } from '../core/validators.js';
import { toast } from '../core/helpers.js';

const FIELDS = [
  { id: 'leadFirstName', label: 'Prénom',    key: 'firstName', type: 'text',  required: true },
  { id: 'leadLastName',  label: 'Nom',       key: 'lastName',  type: 'text',  required: true },
  { id: 'leadCompany',   label: 'Société',   key: 'company',   type: 'text',  required: true },
  { id: 'leadEmail',     label: 'Email',     key: 'email',     type: 'email', required: true },
  { id: 'leadPhone',     label: 'Téléphone', key: 'phone',     type: 'tel',   required: false }
];

function validateField(f, val) {
  if (!f.required) return true;
  return f.type === 'email' ? isEmail(val) : isRequired(val);
}

function markField(container, id, valid) {
  const input = container.querySelector(`#${id}`);
  if (!input) return;
  input.classList.toggle('ev-input--error', !valid);
  input.classList.toggle('ev-input--ok',    valid);
}

export function createLeadGate({ onSubmit }) {
  return {
    render() {
      const inputs = FIELDS.map(f => `
        <div class="ev-field">
          <label for="${f.id}">${f.label}${f.required ? ' <span class="ev-required">*</span>' : ''}</label>
          <input class="ev-input" id="${f.id}" type="${f.type}" autocomplete="${f.key}" placeholder="${f.label}" />
        </div>
      `).join('');

      return `
        <div class="ev-dark-card">
          <div class="ev-eyebrow" style="color:#8df6b7">Export &amp; contact</div>
          <h3 class="ev-title" style="font-size:22px;color:#fff;margin-bottom:6px">Débloquer l'export PDF</h3>
          <p style="color:rgba(255,255,255,.72);line-height:1.6;margin:0 0 14px">
            Renseignez vos coordonnées pour recevoir l'audit complet et générer l'export.
          </p>
          <div class="ev-grid g2">${inputs}</div>
          <label class="ev-check ev-check--dark" id="consentLabel" style="margin-top:12px;gap:10px;cursor:pointer">
            <input type="checkbox" id="leadConsent" />
            <span>J'accepte le traitement de mes données conformément à la politique de confidentialité. <span class="ev-required">*</span></span>
          </label>
          <div class="ev-actions" style="margin-top:14px">
            <button class="ev-btn ev-btn--primary" id="leadSubmit" style="min-width:220px">
              <span id="leadSubmitLabel">Envoyer et exporter →</span>
            </button>
          </div>
        </div>
      `;
    },

    bind(container) {
      const btn      = container.querySelector('#leadSubmit');
      const labelEl  = container.querySelector('#leadSubmitLabel');
      const consentLabel = container.querySelector('#consentLabel');
      if (!btn) return;

      // Validation inline au blur
      FIELDS.forEach(f => {
        const input = container.querySelector(`#${f.id}`);
        if (!input) return;
        input.addEventListener('blur', () => {
          markField(container, f.id, validateField(f, input.value.trim()));
        });
      });

      btn.addEventListener('click', async () => {
        let hasError = false;
        const contact = {};

        FIELDS.forEach(f => {
          const val = container.querySelector(`#${f.id}`)?.value.trim() || '';
          contact[f.key] = val;
          const valid = validateField(f, val);
          markField(container, f.id, valid);
          if (!valid) hasError = true;
        });

        contact.consent = !!container.querySelector('#leadConsent')?.checked;
        if (!contact.consent) {
          hasError = true;
          consentLabel?.classList.add('ev-check--error');
        } else {
          consentLabel?.classList.remove('ev-check--error');
        }

        if (hasError) {
          toast('Merci de renseigner tous les champs obligatoires (*).', 'error');
          return;
        }

        btn.disabled = true;
        labelEl.textContent = 'Envoi en cours…';

        try {
          await onSubmit(contact);
          toast('✓ Envoi réalisé — export PDF déclenché !', 'success');
          labelEl.textContent = '✓ Envoyé';
        } catch (err) {
          console.error('[LeadGate]', err);
          toast('Une erreur est survenue. Veuillez réessayer.', 'error');
          btn.disabled = false;
          labelEl.textContent = 'Envoyer et exporter →';
        }
      });
    }
  };
}
