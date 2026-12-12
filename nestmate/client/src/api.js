import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

// The server's address without "/api", used for Socket.io and for bill photos stored on the server
export const SERVER_URL = API_URL.replace(/\/api\/?$/, '');

export const api = axios.create({ baseURL: API_URL });

// Attach the login token to every request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Turn any API error into a message we can show the user
export function getError(err) {
  return err.response?.data?.message || 'Could not reach the server. Please try again.';
}

// Photos on Cloudinary have full URLs; photos saved by the server are "/uploads/..." paths
export function fileUrl(url) {
  if (!url) return '';
  return /^https?:\/\//.test(url) ? url : `${SERVER_URL}${url}`;
}
