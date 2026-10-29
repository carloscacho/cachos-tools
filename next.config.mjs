/** @type {import('next').NextConfig} */
const nextConfig = {
  // Expõe ao navegador apenas se a IA está ativa e o nome do modelo —
  // a OMNIROUTE_API_KEY continua só no servidor (usada em /api/ai).
  env: {
    AI_ENABLED: process.env.OMNIROUTE_API_KEY ? '1' : '',
    AI_MODEL_LABEL: process.env.OMNIROUTE_MODEL || 'auto',
  },
};

export default nextConfig;
