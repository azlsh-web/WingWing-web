/** 진입점: npm run dev (tsx) · npm start (dist/server.js, Render) */
import { createApp } from './app.js';
import { readEnv } from './config/env.js';
import { createSupabaseServices } from './lib/supabase.js';

const env = readEnv();
const app = createApp(createSupabaseServices(env), { clientUrls: env.clientUrls });
app.listen(env.port, () => {
  console.log(`WingWing API: http://localhost:${env.port} (허용 주소: ${env.clientUrls.join(', ')})`);
});
