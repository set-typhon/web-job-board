import { ItemService } from './services/ItemService.js';
import { ListView } from './components/ListView.js';
import { Paginator } from './components/Paginator.js';
import { HashRouter } from './router/HashRouter.js';
import { ApplyFormController } from './components/ApplyFormController.js';

const itemService = new ItemService();

function showToast(message, isError = false) {
  let toast = document.getElementById('ui-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'ui-toast';
    toast.className = 'ui-toast';
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.classList.toggle('ui-toast--error', isError);
  toast.classList.add('is-visible');

  clearTimeout(toast.hideTimer);
  toast.hideTimer = setTimeout(() => {
    toast.classList.remove('is-visible');
  }, 3000);
}

function initGlobalControls() {
  const menuToggle = document.querySelector('[data-menu-toggle]');
  const primaryNav = document.querySelector('[data-primary-nav]');
  if (menuToggle && primaryNav) {
    menuToggle.addEventListener('click', () => {
      const isExpanded = menuToggle.getAttribute('aria-expanded') === 'true';
      menuToggle.setAttribute('aria-expanded', String(!isExpanded));
      primaryNav.classList.toggle('is-open', !isExpanded);
    });
  }

  const filterToggle = document.getElementById('jobs-filters-toggle');
  const filtersPanel = document.getElementById('jobs-filters');
  if (filterToggle && filtersPanel) {
    filterToggle.addEventListener('click', (event) => {
      event.stopPropagation();
      const isOpen = filtersPanel.classList.toggle('is-open');
      filterToggle.setAttribute('aria-expanded', String(isOpen));
    });

    document.addEventListener('click', (event) => {
      if (!filtersPanel.contains(event.target) && !filterToggle.contains(event.target)) {
        filtersPanel.classList.remove('is-open');
        filterToggle.setAttribute('aria-expanded', 'false');
      }
    });
  }
}

class JobsCatalogController {
  constructor(rootEl, router) {
    this.root = rootEl;
    this.router = router;
    this.allJobs = [];
    this.state = {
      q: '',
      location: '',
      workplace: '',
      type: '',
      roles: [],
      typeFilters: [],
      remoteOnly: false,
      featuredOnly: false,
      sort: 'popular',
      page: 1,
    };

    this.listContainer = this.root.querySelector('.job-list');
    this.paginationContainer = this.root.querySelector('.pagination');
    this.countHeading = this.root.querySelector('#jobs-results-title');
    this.searchForm = this.root.querySelector('.job-search');
    this.filterForm = this.root.querySelector('.filter-form');
    this.sortSelect = this.root.querySelector('#jobs-sort');

    this.listView = new ListView(this.listContainer, {
      onToggleSave: async (jobId, nextState) => {
        try {
          await itemService.toggleSaveJob(jobId, nextState);
          const target = this.allJobs.find((j) => j.id === jobId);
          if (target) target.isSaved = nextState;
          showToast(nextState ? 'Job saved to favorites.' : 'Removed from saved jobs.');
        } catch (err) {
          showToast('Failed to update saved state. Changes reverted.', true);
          throw err;
        }
      },
    });

    this.paginator = new Paginator(this.paginationContainer, {
      pageSize: 4,
      onPageChange: (nextPage) => {
        this.state.page = nextPage;
        this.applyStateAndRender();
      },
    });
  }

  readInitialParams(params = new URLSearchParams(window.location.search)) {
    this.state.q = params.get('q') || '';
    this.state.location = params.get('location') || '';
    this.state.workplace = params.get('workplace') || '';
    this.state.type = params.get('type') || '';
    this.state.roles = params.getAll('role');
    this.state.typeFilters = params.getAll('typeFilter');
    this.state.remoteOnly = params.get('remoteOnly') === 'true';
    this.state.featuredOnly = params.get('featuredOnly') === 'true';
    this.state.sort = params.get('sort') || 'popular';
    this.state.page = Number(params.get('page')) || 1;
    this.syncControlsFromState();
  }

  syncControlsFromState() {
    if (this.searchForm) {
      const qInput = this.searchForm.querySelector('[name="q"]');
      const locInput = this.searchForm.querySelector('[name="location"]');
      const wpSelect = this.searchForm.querySelector('[name="workplace"]');
      const typeSelect = this.searchForm.querySelector('[name="type"]');
      if (qInput) qInput.value = this.state.q;
      if (locInput) locInput.value = this.state.location;
      if (wpSelect) wpSelect.value = this.state.workplace;
      if (typeSelect) typeSelect.value = this.state.type;
    }

    if (this.filterForm) {
      this.filterForm.querySelectorAll('[name="role"]').forEach((cb) => {
        cb.checked = this.state.roles.includes(cb.value);
      });
      this.filterForm.querySelectorAll('[name="typeFilter"]').forEach((cb) => {
        cb.checked = this.state.typeFilters.includes(cb.value);
      });
      const remoteCb = this.filterForm.querySelector('[name="remoteOnly"]');
      const featuredCb = this.filterForm.querySelector('[name="featuredOnly"]');
      if (remoteCb) remoteCb.checked = this.state.remoteOnly;
      if (featuredCb) featuredCb.checked = this.state.featuredOnly;
    }

    if (this.sortSelect) {
      this.sortSelect.value = this.state.sort;
    }
  }

  bindControls() {
    if (this.searchForm) {
      this.searchForm.addEventListener('submit', (event) => {
        event.preventDefault();
        const fd = new FormData(this.searchForm);
        this.state.q = String(fd.get('q') || '').trim();
        this.state.location = String(fd.get('location') || '').trim();
        this.state.workplace = String(fd.get('workplace') || '');
        this.state.type = String(fd.get('type') || '');
        this.state.page = 1;
        this.applyStateAndRender();
      });
    }

    if (this.filterForm) {
      this.filterForm.addEventListener('submit', (event) => {
        event.preventDefault();
        const fd = new FormData(this.filterForm);
        this.state.roles = fd.getAll('role');
        this.state.typeFilters = fd.getAll('typeFilter');
        this.state.remoteOnly = fd.get('remoteOnly') === 'true';
        this.state.featuredOnly = fd.get('featuredOnly') === 'true';
        this.state.page = 1;
        this.applyStateAndRender();

        const panel = document.getElementById('jobs-filters');
        const toggle = document.getElementById('jobs-filters-toggle');
        if (panel) panel.classList.remove('is-open');
        if (toggle) toggle.setAttribute('aria-expanded', 'false');
      });

      const resetLink = this.filterForm.querySelector('.filter-form__reset');
      if (resetLink) {
        resetLink.addEventListener('click', (event) => {
          event.preventDefault();
          this.resetFilters();
        });
      }
    }

    if (this.sortSelect) {
      this.sortSelect.addEventListener('change', () => {
        this.state.sort = this.sortSelect.value;
        this.state.page = 1;
        this.applyStateAndRender();
      });
    }
  }

  resetFilters() {
    this.state = {
      q: '',
      location: '',
      workplace: '',
      type: '',
      roles: [],
      typeFilters: [],
      remoteOnly: false,
      featuredOnly: false,
      sort: 'popular',
      page: 1,
    };
    this.syncControlsFromState();
    this.applyStateAndRender();
  }

  getFilteredAndSortedJobs() {
    const qLower = this.state.q.toLowerCase();
    const locLower = this.state.location.toLowerCase();

    const filtered = this.allJobs.filter((job) => {
      if (qLower) {
        const haystack = `${job.title} ${job.company?.name || ''} ${(job.tags || []).join(' ')}`.toLowerCase();
        if (!haystack.includes(qLower)) return false;
      }
      if (locLower && !job.location.toLowerCase().includes(locLower)) {
        return false;
      }
      if (this.state.workplace && job.workplace !== this.state.workplace) {
        return false;
      }
      if (this.state.type && job.employmentType !== this.state.type) {
        return false;
      }
      if (this.state.roles.length > 0 && !this.state.roles.includes(job.department)) {
        return false;
      }
      if (this.state.typeFilters.length > 0 && !this.state.typeFilters.includes(job.employmentType)) {
        return false;
      }
      if (this.state.remoteOnly && job.workplace !== 'Remote') {
        return false;
      }
      if (this.state.featuredOnly && !job.isFeatured) {
        return false;
      }
      return true;
    });

    const sorted = [...filtered];
    if (this.state.sort === 'newest') {
      sorted.sort((a, b) => String(b.datePosted).localeCompare(String(a.datePosted)));
    } else if (this.state.sort === 'company') {
      sorted.sort((a, b) => String(a.company?.name || '').localeCompare(String(b.company?.name || '')));
    }

    return sorted;
  }

  applyStateAndRender() {
    const filtered = this.getFilteredAndSortedJobs();
    if (this.countHeading) {
      this.countHeading.textContent = `Showing: ${filtered.length} jobs`;
    }

    this.router.syncQueryParams({
      q: this.state.q,
      location: this.state.location,
      workplace: this.state.workplace,
      type: this.state.type,
      role: this.state.roles,
      typeFilter: this.state.typeFilters,
      remoteOnly: this.state.remoteOnly,
      featuredOnly: this.state.featuredOnly,
      sort: this.state.sort,
      page: this.state.page,
    });

    if (filtered.length === 0) {
      this.listView.renderEmpty(() => this.resetFilters());
      if (this.paginationContainer) this.paginationContainer.innerHTML = '';
      return;
    }

    const pageSlice = this.paginator.paginate(filtered, this.state.page);
    this.listView.render(pageSlice);
  }

  async init(initialParams) {
    this.bindControls();
    this.readInitialParams(initialParams);
    this.listView.renderLoading('Loading open positions...');

    try {
      this.allJobs = await itemService.getJobs();
      this.applyStateAndRender();
    } catch (error) {
      this.listView.renderError(error.message, () => this.init(initialParams));
    }
  }
}

async function renderJobDetailsView(mainContainer, jobId) {
  mainContainer.innerHTML = `
    <div class="job-details-page">
      <div class="ui-state ui-state--loading" role="status">
        <span class="ui-state__spinner" aria-hidden="true"></span>
        <p class="ui-state__text">Loading job details...</p>
      </div>
    </div>
  `;

  try {
    const [job, companies] = await Promise.all([
      itemService.getJobById(jobId),
      itemService.getCompanies(),
    ]);
    const company = companies.find((c) => c.name === job.company?.name);

    mainContainer.innerHTML = `
      <div class="job-details-page">
        <nav class="breadcrumbs" aria-label="Breadcrumb">
          <ol class="breadcrumbs__list">
            <li class="breadcrumbs__item"><a href="#/list">Jobs</a></li>
            <li class="breadcrumbs__item"><a href="#/list?role=${encodeURIComponent(job.department || 'Engineering')}">${job.department || 'Engineering'}</a></li>
            <li class="breadcrumbs__item" aria-current="page">${job.title}</li>
          </ol>
        </nav>

        <div class="job-details-layout">
          <article class="job-details">
            <header class="job-details__header">
              <img class="job-details__company-logo" src="${job.company?.logo || ''}" alt="${job.company?.name || ''} logo">
              <div class="job-details__heading">
                <h1 class="job-details__title">${job.title}</h1>
                <p class="job-details__meta">
                  <span>${job.company?.name || ''}</span>
                  <span aria-hidden="true">•</span>
                  <span>${job.location}</span>
                  <span aria-hidden="true">•</span>
                  <span>${job.employmentType}</span>
                </p>
              </div>
            </header>

            <section class="job-details__section">
              <p class="job-details__description">${job.description}</p>
            </section>

            <section class="job-details__section">
              <h2 class="job-details__section-title">Responsibilities</h2>
              <ul class="job-details__list">
                ${(job.responsibilities || []).map((item) => `<li>${item}</li>`).join('')}
              </ul>
            </section>

            <section class="job-details__section">
              <h2 class="job-details__section-title">Qualifications</h2>
              <ul class="job-details__list">
                ${(job.qualifications || []).map((item) => `<li>${item}</li>`).join('')}
              </ul>
            </section>

            <section class="job-overview">
              <table class="job-overview__table">
                <tbody>
                  <tr><th scope="row">Location</th><td>${job.location}</td></tr>
                  <tr><th scope="row">Job type</th><td>${job.employmentType}</td></tr>
                  <tr><th scope="row">Workplace</th><td>${job.workplace || ''}</td></tr>
                  <tr><th scope="row">Salary</th><td>${job.salary || ''}</td></tr>
                  <tr><th scope="row">Date posted</th><td>${job.datePosted || ''}</td></tr>
                </tbody>
              </table>
            </section>
          </article>

          <aside class="job-details-sidebar" aria-label="Company and application actions">
            <div class="job-details-sidebar__actions">
              <a class="job-details-sidebar__apply" href="#/apply/${encodeURIComponent(job.id)}">Apply for this job</a>
              <button
                class="job-details-sidebar__save"
                type="button"
                aria-label="Save this job"
                aria-pressed="${Boolean(job.isSaved)}"
                data-detail-save
              >${job.isSaved ? 'Saved' : 'Save'}</button>
            </div>

            ${company ? `
              <section class="company-card">
                <header class="company-card__header">
                  <img class="company-card__logo" src="${company.logo}" alt="${company.name} logo">
                  <div>
                    <h3>${company.name}</h3>
                    <p>${company.industry}</p>
                  </div>
                </header>
                <p class="company-card__description">${company.description}</p>
                <dl class="company-card__facts">
                  <div class="company-card__fact"><dt>Founded</dt><dd>${company.founded}</dd></div>
                  <div class="company-card__fact"><dt>Company size</dt><dd>${company.size}</dd></div>
                </dl>
              </section>
            ` : ''}
          </aside>
        </div>
      </div>
    `;

    const saveBtn = mainContainer.querySelector('[data-detail-save]');
    if (saveBtn) {
      saveBtn.addEventListener('click', async () => {
        const prev = saveBtn.getAttribute('aria-pressed') === 'true';
        const next = !prev;
        saveBtn.setAttribute('aria-pressed', String(next));
        saveBtn.textContent = next ? 'Saved' : 'Save';
        try {
          await itemService.toggleSaveJob(job.id, next);
          showToast(next ? 'Job saved to favorites.' : 'Removed from saved jobs.');
        } catch {
          saveBtn.setAttribute('aria-pressed', String(prev));
          saveBtn.textContent = prev ? 'Saved' : 'Save';
          showToast('Failed to update saved state.', true);
        }
      });
    }
  } catch (error) {
    mainContainer.innerHTML = `
      <div class="job-details-page">
        <div class="ui-state ui-state--error" role="alert">
          <p class="ui-state__text">${error.message}</p>
          <a class="job-card__apply" href="#/list">Back to jobs</a>
        </div>
      </div>
    `;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  initGlobalControls();

  const mainEl = document.getElementById('main-content');
  let catalogController = null;

  const router = new HashRouter(async ({ path, params }) => {
    if (!mainEl) return;

    if (path === '/list' || path === '/jobs') {
      if (!mainEl.querySelector('.jobs-layout')) {
        window.location.href = `jobs.html#${path}${params.toString() ? `?${params.toString()}` : ''}`;
        return;
      }
      if (!catalogController) {
        catalogController = new JobsCatalogController(mainEl, router);
        await catalogController.init(params);
      } else {
        catalogController.readInitialParams(params);
        catalogController.applyStateAndRender();
      }
      return;
    }

    if (path.startsWith('/item/') || path.startsWith('/jobs/')) {
      const id = decodeURIComponent(path.split('/')[2] || '');
      if (id) {
        await renderJobDetailsView(mainEl, id);
      }
      return;
    }

    if (path.startsWith('/apply/')) {
      const id = decodeURIComponent(path.split('/')[2] || '');
      if (id && !mainEl.querySelector('.application-form')) {
        window.location.href = `apply.html?id=${encodeURIComponent(id)}`;
      }
    }
  });

  router.start();

  // Ініціалізація поточної сторінки без хешу
  if (!window.location.hash && mainEl) {
    if (mainEl.querySelector('.jobs-layout')) {
      catalogController = new JobsCatalogController(mainEl, router);
      catalogController.init(new URLSearchParams(window.location.search));
    } else if (mainEl.querySelector('.home-featured-jobs .job-list')) {
      const homeListEl = mainEl.querySelector('.home-featured-jobs .job-list');
      const homeListView = new ListView(homeListEl, {
        onToggleSave: (jobId, nextState) => itemService.toggleSaveJob(jobId, nextState),
      });
      homeListView.renderLoading('Loading featured jobs...');
      itemService.getJobs()
        .then((jobs) => homeListView.render(jobs.filter((j) => j.isFeatured).slice(0, 4)))
        .catch((err) => homeListView.renderError(err.message));

      const homeSearch = mainEl.querySelector('.home-search-section .job-search');
      if (homeSearch) {
        homeSearch.addEventListener('submit', (event) => {
          event.preventDefault();
          const fd = new FormData(homeSearch);
          const query = new URLSearchParams();
          for (const [k, v] of fd.entries()) {
            if (v) query.set(k, String(v));
          }
          window.location.href = `jobs.html#/list?${query.toString()}`;
        });
      }
    } else if (mainEl.querySelector('.application-form')) {
      const form = mainEl.querySelector('.application-form');
      const jobId = form.querySelector('[name="jobId"]')?.value || new URLSearchParams(window.location.search).get('id') || 'job-001';
      const jobTitle = mainEl.querySelector('.apply-page__job-title')?.textContent || '';
      new ApplyFormController(form, itemService, { jobId, jobTitle });
    }
  }
});