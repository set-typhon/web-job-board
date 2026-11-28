export class HashRouter {
  constructor(onRouteChange) {
    this.onRouteChange = onRouteChange;
    this.handleHashChange = this.handleHashChange.bind(this);
  }

  start() {
    window.addEventListener('hashchange', this.handleHashChange);
    if (window.location.hash) {
      this.handleHashChange();
    }
  }

  stop() {
    window.removeEventListener('hashchange', this.handleHashChange);
  }

  parseHash(rawHash = window.location.hash) {
    const cleaned = rawHash.replace(/^#/, '');
    if (!cleaned) {
      return { path: '', params: new URLSearchParams() };
    }

    const [pathPart, queryPart = ''] = cleaned.split('?');
    const normalizedPath = pathPart.startsWith('/') ? pathPart : `/${pathPart}`;
    return {
      path: normalizedPath,
      params: new URLSearchParams(queryPart),
    };
  }

  navigate(path, paramsObj = {}) {
    const searchParams = new URLSearchParams();
    Object.entries(paramsObj).forEach(([key, value]) => {
      if (Array.isArray(value)) {
        value.forEach((v) => {
          if (v) searchParams.append(key, String(v));
        });
      } else if (value !== '' && value !== null && value !== undefined && value !== false) {
        searchParams.set(key, String(value));
      }
    });

    const query = searchParams.toString();
    const nextHash = `#${path}${query ? `?${query}` : ''}`;
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
  }

  syncQueryParams(paramsObj = {}) {
    const { path } = this.parseHash();
    const targetPath = path || '/list';
    const searchParams = new URLSearchParams();

    Object.entries(paramsObj).forEach(([key, value]) => {
      if (Array.isArray(value)) {
        value.forEach((v) => {
          if (v) searchParams.append(key, String(v));
        });
      } else if (value !== '' && value !== null && value !== undefined && value !== false && !(key === 'page' && Number(value) === 1) && !(key === 'sort' && value === 'popular')) {
        searchParams.set(key, String(value));
      }
    });

    const query = searchParams.toString();
    const nextHash = `#${targetPath}${query ? `?${query}` : ''}`;
    window.history.replaceState(null, '', nextHash);
  }

  handleHashChange() {
    const route = this.parseHash();
    if (this.onRouteChange) {
      this.onRouteChange(route);
    }
  }
}