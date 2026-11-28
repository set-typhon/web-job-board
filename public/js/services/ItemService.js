import { http, fetchStaticDbFallback } from '../api/http.js';

const CACHE_TTL_MS = 60 * 1000;
const STORAGE_CACHE_KEY = 'heuristic_api_cache_v1';
const APPLICATIONS_STORAGE_KEY = 'heuristic_applications';
const SAVED_JOBS_STORAGE_KEY = 'heuristic_saved_jobs';

export class ItemService {
  constructor(client = http) {
    this.client = client;
    this.memoryCache = new Map();
    this.isFallbackMode = false;
  }

  readCache(key) {
    const now = Date.now();
    const memEntry = this.memoryCache.get(key);
    if (memEntry && now - memEntry.timestamp < CACHE_TTL_MS) {
      return memEntry.data;
    }

    try {
      const raw = localStorage.getItem(STORAGE_CACHE_KEY);
      if (!raw) return null;
      const store = JSON.parse(raw);
      const entry = store[key];
      if (entry && now - entry.timestamp < CACHE_TTL_MS) {
        this.memoryCache.set(key, entry);
        return entry.data;
      }
    } catch {
      // Ігноруємо помилки доступу до localStorage
    }

    return null;
  }

  writeCache(key, data) {
    const entry = { timestamp: Date.now(), data };
    this.memoryCache.set(key, entry);

    try {
      const raw = localStorage.getItem(STORAGE_CACHE_KEY);
      const store = raw ? JSON.parse(raw) : {};
      store[key] = entry;
      localStorage.setItem(STORAGE_CACHE_KEY, JSON.stringify(store));
    } catch {
      // Ігноруємо переповнення сховища
    }
  }

  clearCache(prefix = '') {
    for (const key of this.memoryCache.keys()) {
      if (!prefix || key.startsWith(prefix)) {
        this.memoryCache.delete(key);
      }
    }

    try {
      if (!prefix) {
        localStorage.removeItem(STORAGE_CACHE_KEY);
        return;
      }
      const raw = localStorage.getItem(STORAGE_CACHE_KEY);
      if (!raw) return;
      const store = JSON.parse(raw);
      Object.keys(store).forEach((key) => {
        if (key.startsWith(prefix)) {
          delete store[key];
        }
      });
      localStorage.setItem(STORAGE_CACHE_KEY, JSON.stringify(store));
    } catch {
      // Ігноруємо помилки сховища
    }
  }

  getSavedIdsFromLocal() {
    try {
      const raw = localStorage.getItem(SAVED_JOBS_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  syncSavedIdsToLocal(jobId, isSaved) {
    const current = new Set(this.getSavedIdsFromLocal());
    if (isSaved) {
      current.add(jobId);
    } else {
      current.delete(jobId);
    }
    localStorage.setItem(SAVED_JOBS_STORAGE_KEY, JSON.stringify([...current]));
  }

  mergeLocalSavedState(jobs) {
    const localSaved = new Set(this.getSavedIdsFromLocal());
    return jobs.map((job) => ({
      ...job,
      isSaved: Boolean(job.isSaved || localSaved.has(job.id)),
    }));
  }

  async getJobs({ forceRefresh = false } = {}) {
    const cacheKey = 'jobs:all';
    if (!forceRefresh) {
      const cached = this.readCache(cacheKey);
      if (cached) {
        return this.mergeLocalSavedState(cached);
      }
    }

    try {
      const response = await this.client.get('/jobs');
      this.isFallbackMode = false;
      const jobs = Array.isArray(response.data) ? response.data : [];
      this.writeCache(cacheKey, jobs);
      return this.mergeLocalSavedState(jobs);
    } catch {
      const fallbackDb = await fetchStaticDbFallback();
      this.isFallbackMode = true;
      const jobs = fallbackDb.jobs || [];
      this.writeCache(cacheKey, jobs);
      return this.mergeLocalSavedState(jobs);
    }
  }

  async getJobById(id, { forceRefresh = false } = {}) {
    const cacheKey = `jobs:item:${id}`;
    if (!forceRefresh) {
      const cached = this.readCache(cacheKey);
      if (cached) {
        return this.mergeLocalSavedState([cached])[0];
      }
    }

    try {
      const response = await this.client.get(`/jobs/${encodeURIComponent(id)}`);
      this.isFallbackMode = false;
      this.writeCache(cacheKey, response.data);
      return this.mergeLocalSavedState([response.data])[0];
    } catch {
      const allJobs = await this.getJobs({ forceRefresh });
      const found = allJobs.find((item) => item.id === id);
      if (!found) {
        throw new Error(`Job "${id}" not found.`);
      }
      return found;
    }
  }

  async getCompanies() {
    const cacheKey = 'companies:all';
    const cached = this.readCache(cacheKey);
    if (cached) return cached;

    try {
      const response = await this.client.get('/companies');
      const companies = Array.isArray(response.data) ? response.data : [];
      this.writeCache(cacheKey, companies);
      return companies;
    } catch {
      const fallbackDb = await fetchStaticDbFallback();
      const companies = fallbackDb.companies || [];
      this.writeCache(cacheKey, companies);
      return companies;
    }
  }

  async toggleSaveJob(jobId, nextSavedState) {
    // Оновлюємо локальний стан і відправляємо PATCH на json-server
    this.syncSavedIdsToLocal(jobId, nextSavedState);

    try {
      const response = await this.client.patch(`/jobs/${encodeURIComponent(jobId)}`, {
        isSaved: nextSavedState,
      });
      this.clearCache('jobs:');
      return response.data;
    } catch (error) {
      // Якщо json-server запущений, але повернув помилку — прокидаємо її для відкату UI
      if (!this.isFallbackMode) {
        this.syncSavedIdsToLocal(jobId, !nextSavedState);
        throw error;
      }
      this.clearCache('jobs:');
      return { id: jobId, isSaved: nextSavedState };
    }
  }

  async submitApplication(payload) {
    const record = {
      ...payload,
      submittedAt: new Date().toISOString(),
    };

    // Зберігаємо копію в localStorage (обов'язкова вимога)
    try {
      const raw = localStorage.getItem(APPLICATIONS_STORAGE_KEY);
      const list = raw ? JSON.parse(raw) : [];
      list.push(record);
      localStorage.setItem(APPLICATIONS_STORAGE_KEY, JSON.stringify(list));
    } catch {
      // Ігноруємо помилки сховища
    }

    // Відправляємо POST у json-server
    try {
      const response = await this.client.post('/applications', record);
      return response.data;
    } catch (error) {
      if (!this.isFallbackMode) {
        throw error;
      }
      return { ...record, id: `local-${Date.now()}` };
    }
  }
}