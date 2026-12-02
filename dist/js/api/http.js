const API_BASE_URL = 'http://localhost:3001';
const siteRoot = new URL('../../', import.meta.url).href;
const dbFallbackUrl = `${siteRoot}db.json`;

function createHttpClient() {
  if (!window.axios) {
    throw new Error('Axios library is not loaded.');
  }

  const instance = window.axios.create({
    baseURL: API_BASE_URL,
    timeout: 4000,
    headers: {
      'Content-Type': 'application/json',
    },
  });

  instance.interceptors.response.use(
    (response) => response,
    (error) => {
      const message = error.response
        ? `API error ${error.response.status}: ${error.response.statusText}`
        : 'Network error: json-server is unreachable';
      return Promise.reject(new Error(message));
    }
  );

  return instance;
}

export const http = createHttpClient();

export async function fetchStaticDbFallback() {
  const candidates = [dbFallbackUrl, './db.json', '../db.json', '../../db.json'];

  for (const url of candidates) {
    try {
      const response = await window.axios.get(url, { timeout: 3000 });
      if (response.data && Array.isArray(response.data.jobs)) {
        return response.data;
      }
    } catch {
     
    }
  }

  throw new Error('Unable to load data from json-server or fallback db.json.');
}