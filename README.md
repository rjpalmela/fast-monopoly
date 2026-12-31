# Fast Monopoly (nome de trabalho)

Jogo de propriedades em que **todos jogam ao mesmo tempo**. O nome visível no jogo é provisório: `Blockrush`. Muda-se em `client/main.js` (`TITLE`), `client/index.html` e `client/app.webmanifest`. "Monopoly" é marca registada, por isso não aparece no jogo.

## Correr

```
npm install
npm run build
npm start        # http://localhost:3000
npm test         # regras e salas
npm run sim      # equilíbrio: milhares de partidas só com AI
```

No Railway: build `npm run build`, start `node server/index.js`, health check `/health`. Não usar `npm start` em produção: o npm trata a paragem normal de cada publicação como erro e o Railway envia um email de "Deploy Crashed". Usa uma única instância: as mesas vivem na memória do servidor e perdem-se quando este reinicia.

## Textos para jogadores

- `client/guide.js`: "Como se joga", nas 6 línguas. Atualizar sempre que uma regra mudar.
- `client/legal.html`: encaminha links antigos para a página de termos. A página de termos e privacidade é uma só para todos os jogos You+3: https://youplus3.com/pt/terms/ (`terms.mjs` no repositório youplus3-com). Atualizar se o jogo passar a guardar mais dados.

## Regras

Cada ronda tem estas fases:

1. **Dados:** todos lançam, andam e acertam contas em simultâneo. As rendas seguem os donos no início da ronda e só conta o saldo final.
2. **Comprar (10 s, mais 15 s para quem precise de hipotecar):** cada um decide sobre a casa onde calhou. Se passar, fica livre.
3. **Leilão cego (5 s):** só se houver mais de um interessado. O mínimo é o preço da casa. Em empate, ganha quem tem menos dinheiro. Quem não oferecer nada fica com a oferta mínima.
4. **Negócios (30 s):** trocas, construção, hipotecas, saída da prisão. Uma proposta dura 20 s e pode ter até 4 contrapropostas; se o tempo da fase acabar, a negociação em curso pode terminar, mas não começam novas.
5. **Espera:** a ronda seguinte só começa com todos prontos. Ao fim de 30 s, quem está pronto vota; em empate, avança e o ausente fica em piloto automático até voltar.

- **Dupla:** mais 50% de tempo, só para quem a tirou. Três seguidas dão prisão.
- **Prisão:** até 6 rondas. Sai-se com dupla, com livre-trânsito ou a pagar 50 × rondas em falta. Um preso recebe rendas por inteiro, mas não troca nem constrói.
- **Dívidas:** quem chega aos negócios abaixo de zero tem mais 10 s. Quem acabar a ronda abaixo de zero vende e hipoteca automaticamente. Se não chegar, vai à falência e as propriedades voltam a ficar livres; quem tinha a receber já recebeu.
- **Fim:** ao fim das rondas escolhidas (20, 30, 40, 50, 100 ou sem limite; por defeito 50), quando todas as pessoas à mesa quiserem terminar, quando todos os humanos falirem ou quando só restar um jogador. Ganha o maior património.
- **Modo clássico (opção da mesa):** um jogador de cada vez. Lançar (20 s), comprar (20 s), negócios (60 s). Dupla joga outra vez. O que não se compra vai a leilão aberto a partir de 10. Prisão: 50 antes de lançar, ou 3 tentativas. Banco com 32 casas e 12 torres. Na falência, as propriedades passam para o credor; se a dívida for ao banco, ficam livres. Quem falhar o lançamento duas vezes seguidas fica em automático; a solo, o jogo espera. Regras em `shared/engine.js` (`rules.classic`), fluxo em `server/room.js` (`tickClassic`).
- **Opção da mesa:** começar com 3 propriedades cada. Desligada por defeito.
- Não há limite de casas no banco.

Os tempos e valores estão em `shared/board.js` (`RULES`).

## Uma mesa, várias versões

O servidor só conhece números de casas e valores base. `client/packs.js` dá a cada país as ruas, as estações, a moeda e o câmbio fixo; `client/i18n.js` tem os textos nas 6 línguas. O país vem do fuso horário do dispositivo e pode ser trocado antes de começar.

## Código

- `shared/engine.js`: regras, sem relógio nem rede
- `shared/ai.js`: três personalidades (arrojado, prudente, negociador)
- `server/room.js`: fases, tempos, leilão, trocas, votação
- `client/music.js`: música de fundo, composta em tempo real; o volume é `level`
- `client/demo.js`: a partida entre 4 AIs que se vê atrás do ecrã inicial; corre no browser, sem servidor
- `client/scene.js`: mesa 3D (Three.js); `client/textures.js`: tudo o que é desenhado

## Línguas, menu e som

Português, inglês, espanhol, francês, alemão e italiano, nas colunas de `client/i18n.js`. O botão You+3, o menu, o nickname e os níveis de música e efeitos vêm de `client/you3.js`, igual em todos os jogos You+3: muda-se no repositório youplus3-com e corre-se lá `node tools/share.mjs`.
