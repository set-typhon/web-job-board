export class ListView {
  constructor(container, { basePath = '', onToggleSave = null } = {}) {
    this.container = container;
    this.basePath = basePath;
    this.onToggleSave = onToggleSave;
    this.bindEvents();
  }

  escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  resolveAssetPath(relativePath) {
    if (!relativePath) return '';
    if (/^https?:\/\//.test(relativePath)) return relativePath;
    const clean = relativePath.replace(/^\/+/, '');
    return this.basePath ? `${this.basePath}/${clean}` : clean;
  }

  renderLoading(message = 'Loading positions...') {
    if (!this.container) return;
    this.container.innerHTML = `
      <div class="ui-state ui-state--loading" role="status" aria-live="polite">
        <span class="ui-state__spinner" aria-hidden="true"></span>
        <p class="ui-state__text">${this.escapeHtml(message)}</p>
      </div>
    `;
  }

  renderError(message = 'Failed to load jobs.', onRetry = null) {
    if (!this.container) return;
    this.container.innerHTML = `
      <div class="ui-state ui-state--error" role="alert">
        <p class="ui-state__text">${this.escapeHtml(message)}</p>
        ${onRetry ? '<button class="job-card__apply" type="button" data-retry-btn>Try again</button>' : ''}
      </div>
    `;

    if (onRetry) {
      const btn = this.container.querySelector('[data-retry-btn]');
      if (btn) btn.addEventListener('click', onRetry);
    }
  }

  renderEmpty(onReset = null) {
    if (!this.container) return;
    this.container.innerHTML = `
      <div class="ui-state ui-state--empty" role="status">
        <p class="ui-state__title">No matching positions found</p>
        <p class="ui-state__text">Try adjusting your search keywords or clearing active filters.</p>
        ${onReset ? '<button class="job-card__apply" type="button" data-reset-btn>Reset filters</button>' : ''}
      </div>
    `;

    if (onReset) {
      const btn = this.container.querySelector('[data-reset-btn]');
      if (btn) btn.addEventListener('click', onReset);
    }
  }

  createCardMarkup(job) {
    const id = encodeURIComponent(job.id);
    const title = this.escapeHtml(job.title);
    const companyName = this.escapeHtml(job.company?.name || 'Startup');
    const location = this.escapeHtml(job.location);
    const employmentType = this.escapeHtml(job.employmentType);
    const logoSrc = this.escapeHtml(this.resolveAssetPath(job.company?.logo));
    const isSaved = Boolean(job.isSaved);

    return `
      <article class="job-card u-animate-slide" data-job-id="${this.escapeHtml(job.id)}">
        <div class="job-card__main">
          <img
            class="job-card__logo"
            src="${logoSrc}"
            alt="${companyName} logo"
            loading="lazy"
          >
          <div class="job-card__info">
            <h3 class="job-card__title">
              <a href="#/item/${id}" data-job-link="${this.escapeHtml(job.id)}">${title}</a>
            </h3>
            <p class="job-card__meta">
              <span>${companyName}</span>
              <span class="job-card__dot" aria-hidden="true">•</span>
              <span>${location}</span>
              <span class="job-card__dot" aria-hidden="true">•</span>
              <span>${employmentType}</span>
            </p>
          </div>
        </div>
        <div class="job-card__actions">
          <button
            class="job-card__save"
            type="button"
            aria-label="${isSaved ? 'Remove job from saved' : 'Save this job'}"
            aria-pressed="${isSaved}"
            data-favorite-toggle
            data-job-id="${this.escapeHtml(job.id)}"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <path stroke-linecap="round" stroke-linejoin="round" d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>
            </svg>
          </button>
          <a class="job-card__apply" href="#/apply/${id}" data-apply-link="${this.escapeHtml(job.id)}">Apply</a>
        </div>
      </article>
    `;
  }

  render(jobs) {
    if (!this.container) return;
    if (!jobs || jobs.length === 0) {
      this.renderEmpty();
      return;
    }
    this.container.innerHTML = jobs.map((job) => this.createCardMarkup(job)).join('');
  }

  bindEvents() {
    if (!this.container) return;

    this.container.addEventListener('click', async (event) => {
      const saveBtn = event.target.closest('[data-favorite-toggle]');
      if (!saveBtn) return;

      const jobId = saveBtn.dataset.jobId;
      const prevState = saveBtn.getAttribute('aria-pressed') === 'true';
      const nextState = !prevState;

      // Оптимістичне оновлення UI до відповіді сервера
      saveBtn.setAttribute('aria-pressed', String(nextState));
      saveBtn.setAttribute('aria-label', nextState ? 'Remove job from saved' : 'Save this job');

      if (this.onToggleSave) {
        try {
          await this.onToggleSave(jobId, nextState);
        } catch {
          // Відкат стану при помилці API
          saveBtn.setAttribute('aria-pressed', String(prevState));
          saveBtn.setAttribute('aria-label', prevState ? 'Remove job from saved' : 'Save this job');
        }
      }
    });
  }
}