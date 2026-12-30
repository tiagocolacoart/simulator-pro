# Servidor de contas do Simulador Pro

Guarda o progresso dos 4 simuladores (Lucid Simulator, simulação livre, treino de futuros e carreira) numa conta com nome e palavra-passe, para usares a mesma avaliação no telemóvel e no computador.

Corre no plano gratuito da Cloudflare, tal como o Futures News Alert. Faz-se uma vez.

## Ligar (5 minutos)

1. Entra em [dash.cloudflare.com](https://dash.cloudflare.com) com a conta que já usas para o Futures News Alert.
2. **Workers & Pages** > **Create application** > **Import a repository** (GitHub) e escolhe `simulator-pro`.
3. Nome do projeto: `simulator-sync`. Em **Root directory** (ou "Path") escreve `sync`. Comando de publicação: `npx wrangler deploy`.
4. **Save and Deploy**. No fim aparece um endereço terminado em `workers.dev`, por exemplo `https://simulator-sync.<o-teu-nome>.workers.dev`.
5. No simulador: Definições (roda dentada) > **Conta (vários aparelhos)** > cola o endereço, escolhe um nome e uma palavra-passe e carrega em **Criar conta**.
6. Nos outros aparelhos: mesmas Definições, mesmo endereço, **Entrar**.

## Como funciona

- A palavra-passe é transformada no próprio aparelho (PBKDF2, 200 000 voltas) antes de sair. O servidor só guarda um hash desse resultado, com sal próprio. Ninguém, nem tu, consegue ver a palavra-passe no servidor.
- Só a página `https://tiagocolacoart.github.io` pode usar este servidor. No máximo 5 contas. Ao fim de 8 palavras-passe erradas, a conta fica bloqueada 15 minutos.
- O progresso envia-se sozinho quando fazes alguma coisa (no máximo uma vez por minuto) e quando fechas ou escondes a app. Ao abrir, a app vai buscar o mais recente.
- Se os dois aparelhos mudaram ao mesmo tempo, a app pergunta qual queres manter.
- O tema, o tamanho do texto e as outras definições do aparelho não sincronizam. O endereço do Futures News Alert sincroniza.
