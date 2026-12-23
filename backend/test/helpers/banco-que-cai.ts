import { once } from 'node:events';
import {
  connect,
  createServer,
  type AddressInfo,
  type Server,
  type Socket,
} from 'node:net';

/**
 * Fica entre a API e o PostgreSQL dos testes e faz o papel do banco que desliga: `cair` corta as
 * conexões abertas e recusa as novas; `voltar` atende de novo, na mesma porta.
 */
export class BancoQueCai {
  /** Onde a API deve procurar o banco. Vale depois do primeiro `voltar`. */
  porta = 0;
  private servidor?: Server;
  private readonly abertas = new Set<Socket>();

  constructor(
    private readonly hostReal: string,
    private readonly portaReal: number,
  ) {}

  async voltar(): Promise<void> {
    if (this.servidor) return;
    this.servidor = createServer((api) => {
      const banco = connect(this.portaReal, this.hostReal);
      this.abertas.add(api);
      api.on('close', () => {
        this.abertas.delete(api);
        banco.destroy();
      });
      banco.on('close', () => api.destroy());
      // O corte é o que o teste quer; quem sente é o outro lado, no `close`.
      api.on('error', () => undefined);
      banco.on('error', () => undefined);
      api.pipe(banco);
      banco.pipe(api);
    });
    this.servidor.listen(this.porta, '127.0.0.1');
    await once(this.servidor, 'listening');
    this.porta = (this.servidor.address() as AddressInfo).port;
  }

  async cair(): Promise<void> {
    const servidor = this.servidor;
    if (!servidor) return;
    this.servidor = undefined;
    const fechou = once(servidor, 'close');
    servidor.close();
    for (const conexao of this.abertas) conexao.destroy();
    await fechou;
  }
}
