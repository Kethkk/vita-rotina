# Vita — Rotina Pessoal para ZimaOS

App pessoal self-hosted para rodar no **ZimaOS** (via Docker), reunindo em um só lugar:

- **Hoje:** visão geral do dia com check-ins rápidos e resumo de **Próximas Compras (30 dias)** em `R$`.
- **Treinos & Esportes (Personal Trainer IA com Gemini):** sugere treinos personalizados (salváveis com 1 clique), cobra constância com base nos seus dias treinados e acompanha sua evolução física.
- **Nutricionista IA (com Gemini):** monta cardápios diários, avalia sua alimentação do dia, acompanha calorias/proteína e hidratação.
- **Rotina de Skincare:** passos de manhã e noite + controle de produtos com **preço (R$)**, **quando vai acabar**, barra de vida útil e botão **Já comprei / Repor**.
- **Remédios & Suplementos:** controle de horários diários (com baixa automática de estoque) + **preço (R$)**, **quando vai acabar**, aviso de receita médica e reposição rápida.

Todos os dados ficam salvos localmente em SQLite (`/DATA/AppData/vita-rotina/data/vita.db`) — nada pessoal sai do seu servidor (exceto as mensagens enviadas à Gemini API quando você conversa com os assistentes).

---

## Como instalar no ZimaOS (1 passo)

1. Abra o painel do seu **ZimaOS**.
2. Clique em **App Store** → **Install a customized app** (ou botão **+** → *Import*).
3. Clique em **Import** (Docker Compose) e cole o conteúdo do arquivo [`docker-compose.yml`](./docker-compose.yml) deste repositório.
4. Clique em **Install** e aguarde baixar a imagem `ghcr.io/kethkk/vita-rotina:latest`.
5. Abra o app na porta **`3080`** (ex: `http://SEU-IP-ZIMAOS:3080`).

### Ativando o Personal Trainer IA e a Nutricionista IA

1. Gere uma chave gratuita da **Gemini API** em [aistudio.google.com/apikey](https://aistudio.google.com/apikey).
2. No app **Vita**, abra **Configurações**, cole a chave e clique em **Testar Gemini IA** → **Salvar Configurações**.
   *(Se preferir, também pode preencher `GEMINI_API_KEY` diretamente nas variáveis de ambiente do container no ZimaOS.)*

### Dica para usar no celular

Abra `http://SEU-IP-ZIMAOS:3080` no navegador do celular e toque em **Adicionar à Tela Inicial** — o Vita funciona como um PWA com menu inferior nativo!

---

## Desenvolvimento local

```bash
npm install
npm run dev
```

- Frontend (Vite): `http://localhost:5173`
- Backend (Express + SQLite): `http://localhost:3080`
