export class ApplyFormController {
  constructor(formElement, itemService, { jobId = '', jobTitle = '', onSuccess = null } = {}) {
    this.form = formElement;
    this.itemService = itemService;
    this.jobId = jobId;
    this.jobTitle = jobTitle;
    this.onSuccess = onSuccess;

    if (this.form) {
      this.enhanceAttributes();
      this.bindEvents();
    }
  }

  enhanceAttributes() {
    this.form.setAttribute('novalidate', '');

    const textLimits = [
      ['#first-name', 2, 50],
      ['#last-name', 2, 50],
      ['#preferred-name', 0, 50],
      ['#city', 2, 60],
      ['#state', 2, 60],
      ['#salary-range', 3, 60],
    ];

    textLimits.forEach(([selector, minLen, maxLen]) => {
      const input = this.form.querySelector(selector);
      if (!input) return;
      if (minLen > 0) input.setAttribute('minlength', String(minLen));
      input.setAttribute('maxlength', String(maxLen));
    });

    const phoneInput = this.form.querySelector('#phone');
    if (phoneInput) {
      phoneInput.setAttribute('pattern', '^[+0-9\\s\\-()]{7,20}$');
      phoneInput.setAttribute('maxlength', '20');
    }

    const startDate = this.form.querySelector('#available-start');
    if (startDate) {
      const today = new Date().toISOString().split('T')[0];
      startDate.setAttribute('min', today);
    }

    this.form.querySelectorAll('textarea').forEach((area) => {
      area.setAttribute('maxlength', '1000');
    });
  }

  getErrorMessage(field) {
    if (field.validity.valueMissing) {
      return 'This field is required.';
    }
    if (field.validity.typeMismatch) {
      if (field.type === 'email') return 'Please enter a valid email address.';
      if (field.type === 'url') return 'Please enter a valid URL starting with https://.';
    }
    if (field.validity.patternMismatch) {
      return 'Please enter a valid phone number (7–20 digits or +, -, spaces).';
    }
    if (field.validity.tooShort) {
      return `Please enter at least ${field.minLength} characters.`;
    }
    if (field.validity.tooLong) {
      return `Please keep this value under ${field.maxLength} characters.`;
    }
    if (field.validity.rangeUnderflow) {
      return `Date cannot be earlier than ${field.min}.`;
    }
    return '';
  }

  setFieldError(field, message) {
    const wrapper = field.closest('.form-field') || field.closest('.form-option') || field.parentElement;
    if (!wrapper) return;

    let errorEl = wrapper.querySelector('.form-field__error');
    if (!errorEl) {
      errorEl = document.createElement('span');
      errorEl.className = 'form-field__error';
      errorEl.setAttribute('role', 'alert');
      wrapper.appendChild(errorEl);
    }

    errorEl.textContent = message;
    field.setAttribute('aria-invalid', message ? 'true' : 'false');
  }

  validateCheckboxGroup() {
    const group = this.form.querySelector('[data-required-checkbox-group]');
    if (!group) return true;

    const checkedCount = group.querySelectorAll('input[type="checkbox"]:checked').length;
    const isValid = checkedCount > 0;

    let errorEl = group.parentElement.querySelector('.form-field__error');
    if (!errorEl) {
      errorEl = document.createElement('span');
      errorEl.className = 'form-field__error';
      errorEl.setAttribute('role', 'alert');
      group.parentElement.appendChild(errorEl);
    }

    errorEl.textContent = isValid ? '' : 'Please select at least one opportunity type.';
    return isValid;
  }

  validateAll() {
    let firstInvalid = null;
    let isFormValid = true;

    this.form.querySelectorAll('input, select, textarea').forEach((field) => {
      if (field.type === 'hidden' || field.name === 'opportunityType') return;
      const message = this.getErrorMessage(field);
      this.setFieldError(field, message);
      if (message) {
        isFormValid = false;
        if (!firstInvalid) firstInvalid = field;
      }
    });

    if (!this.validateCheckboxGroup()) {
      isFormValid = false;
      if (!firstInvalid) {
        firstInvalid = this.form.querySelector('[data-required-checkbox-group] input');
      }
    }

    if (firstInvalid) {
      firstInvalid.focus();
    }

    return isFormValid;
  }

  showStatusBanner(message, isError = false) {
    let banner = this.form.parentElement.querySelector('.job-details__success');
    if (!banner) {
      banner = document.createElement('p');
      banner.className = 'job-details__success u-animate-appear';
      banner.setAttribute('role', 'status');
      this.form.parentElement.insertBefore(banner, this.form);
    }
    banner.textContent = message;
    banner.classList.toggle('ui-state--error-banner', isError);
    banner.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  bindEvents() {
    this.form.addEventListener('input', (event) => {
      const target = event.target;
      if (target.name === 'opportunityType') {
        this.validateCheckboxGroup();
        return;
      }
      if (target.matches('input, select, textarea')) {
        this.setFieldError(target, this.getErrorMessage(target));
      }
    });

    this.form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!this.validateAll()) return;

      const submitBtn = this.form.querySelector('[type="submit"]');
      if (submitBtn) submitBtn.disabled = true;

      const formData = new FormData(this.form);
      const opportunityTypes = formData.getAll('opportunityType');
      const payload = Object.fromEntries(formData.entries());
      payload.opportunityType = opportunityTypes;
      payload.jobId = this.jobId || payload.jobId;
      payload.jobTitle = this.jobTitle;

      // Зберігаємо імена прикріплених файлів для JSON-серіалізації
      ['resume', 'coverLetter', 'codeSamples', 'workSamples'].forEach((fileKey) => {
        const fileObj = formData.get(fileKey);
        payload[fileKey] = fileObj && fileObj.name ? fileObj.name : '';
      });

      try {
        await this.itemService.submitApplication(payload);
        this.form.reset();
        this.showStatusBanner('Application submitted! Saved to localStorage and sent to json-server.');
        if (this.onSuccess) this.onSuccess(payload);
      } catch (error) {
        this.showStatusBanner(error.message || 'Could not submit application.', true);
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    });
  }
}