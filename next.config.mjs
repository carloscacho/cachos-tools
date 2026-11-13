/** @type {import('next').NextConfig} */
const useOmniRoute = process.env.AI_PROVIDER === 'omniroute';

const nextConfig = {
  // Expõe ao navegador apenas se a IA está ativa e o nome do provedor padrão —
  // credenciais continuam só no servidor (usadas em /api/ai).
  // Padrão: Claude Code local (assinatura). AI_PROVIDER=omniroute volta ao OmniRoute.
  env: {
    AI_ENABLED: useOmniRoute ? (process.env.OMNIROUTE_API_KEY ? '1' : '') : '1',
    AI_MODEL_LABEL: useOmniRoute
      ? `OmniRoute (${process.env.OMNIROUTE_MODEL || 'auto'})`
      : `Claude (${process.env.CLAUDE_MODEL || 'sonnet'})`,
  },
};

export default nextConfig;
