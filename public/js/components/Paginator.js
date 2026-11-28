export class Paginator {
  constructor(container, { pageSize = 4, onPageChange = null } = {}) {
    this.container = container;
    this.pageSize = pageSize;
    this.onPageChange = onPageChange;
    this.currentPage = 1;
    this.totalItems = 0;
  }

  paginate(items, page = 1) {
    this.totalItems = items.length;
    const totalPages = this.getTotalPages();
    this.currentPage = Math.min(Math.max(1, Number(page) || 1), totalPages);

    const start = (this.currentPage - 1) * this.pageSize;
    const slice = items.slice(start, start + this.pageSize);
    this.render();
    return slice;
  }

  getTotalPages() {
    return Math.max(1, Math.ceil(this.totalItems / this.pageSize));
  }

  render() {
    if (!this.container) return;

    const totalPages = this.getTotalPages();
    if (this.totalItems === 0 || totalPages <= 1) {
      this.container.innerHTML = '';
      return;
    }

    const pages = [];
    for (let i = 1; i <= totalPages; i += 1) {
      const isActive = i === this.currentPage;
      pages.push(`
        <button
          class="pagination__link ${isActive ? 'pagination__link--active' : ''}"
          type="button"
          data-page="${i}"
          ${isActive ? 'aria-current="page"' : ''}
          aria-label="Page ${i}"
        >${i}</button>
      `);
    }

    this.container.innerHTML = `
      <button class="pagination__link" type="button" data-page="1" ${this.currentPage === 1 ? 'disabled' : ''} aria-label="First page">«</button>
      <button class="pagination__link" type="button" data-page="${Math.max(1, this.currentPage - 1)}" ${this.currentPage === 1 ? 'disabled' : ''} aria-label="Previous page">‹</button>
      ${pages.join('')}
      <button class="pagination__link" type="button" data-page="${Math.min(totalPages, this.currentPage + 1)}" ${this.currentPage === totalPages ? 'disabled' : ''} aria-label="Next page">›</button>
      <button class="pagination__link" type="button" data-page="${totalPages}" ${this.currentPage === totalPages ? 'disabled' : ''} aria-label="Last page">»</button>
    `;

    this.container.querySelectorAll('[data-page]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.disabled) return;
        const targetPage = Number(btn.dataset.page);
        if (targetPage !== this.currentPage && this.onPageChange) {
          this.onPageChange(targetPage);
        }
      });
    });
  }
}