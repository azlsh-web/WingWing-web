/** 서버 주소 (8주차 client의 config/environment.js). 로컬은 서버 3000, 앱 127.0.0.1:5173 */
const apiUrl = ((import.meta.env.VITE_API_BASE_URL as string | undefined) || 'http://localhost:3000').replace(/\/$/, '');
const clientUrl = typeof window === 'undefined' ? '' : window.location.origin;
export { apiUrl, clientUrl };
export default { apiUrl, clientUrl };
