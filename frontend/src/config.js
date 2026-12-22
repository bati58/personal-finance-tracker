const API_BASE_URL = (
  import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:8000' : '/api')
).replace(/\/$/, '');

export default API_BASE_URL;

// Only the local demo links back to the persistent development app.
export const personalApp = 'http://localhost:5173/';
