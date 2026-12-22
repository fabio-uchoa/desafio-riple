import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';

/**
 * Serve o front compilado na mesma origem da API, usado na publicação.
 * Endereço de tela (`/ordens-servico/...`) recebe o index.html e o Angular
 * resolve a rota; `/api` e arquivo inexistente seguem para o Nest.
 */
export function servirFront(app: NestExpressApplication, pasta: string): void {
  app.useStaticAssets(pasta);
  app.use((req: Request, res: Response, next: NextFunction) => {
    const ehApi = req.path === '/api' || req.path.startsWith('/api/');
    const ehTela =
      req.method === 'GET' && !ehApi && Boolean(req.accepts('html'));
    const ehArquivo = /\.[^/]+$/.test(req.path);
    if (!ehTela || ehArquivo) {
      next();
      return;
    }
    res.sendFile('index.html', { root: pasta });
  });
}
