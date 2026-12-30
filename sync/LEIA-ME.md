# Servidor de contas do Simulador Pro

Já está ligado: a app usa sempre https://simulator-pro.tiagocolacoart.workers.dev .
Quem usa a app só escolhe **Entrar**, **Criar conta** ou **Continuar como convidado**.

Como funciona: o `wrangler.toml` na pasta principal diz à Cloudflare para publicar, no mesmo
endereço, a app (ficheiros estáticos) e o servidor de contas (`sync/worker.js`, com uma
Durable Object SQLite). Cada envio para `main` é publicado sozinho pela ligação Git da Cloudflare.

- A palavra-passe nunca é guardada: a app transforma-a (PBKDF2) antes de a enviar e o servidor volta a transformá-la.
- Máximo de 5 contas (`MAX_USERS` em `sync/worker.js`). 8 tentativas falhadas bloqueiam a conta 15 minutos.
- Origens autorizadas: `ORIGINS` no `wrangler.toml` (a própria app e o GitHub Pages).
