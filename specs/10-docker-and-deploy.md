# Spec 10 — Docker, Deploy (EC2) e README

> **Pré-requisito:** Specs 00–09 concluídos e testados.  
> **Objetivo:** Configurar Docker para desenvolvimento local, deploy no EC2 e escrever o README.

---

## 1. docker-compose.yml (desenvolvimento local)

Para desenvolvimento local, apenas o PostgreSQL roda no Docker. A aplicação roda com `npm run dev` direto na máquina.

```yaml
version: '3.8'

services:
  postgres:
    image: postgres:16-alpine
    container_name: lumi_postgres
    environment:
      POSTGRES_DB: lumi_db
      POSTGRES_USER: lumi_user
      POSTGRES_PASSWORD: lumi_password
    ports:
      - "5432:5432"
    volumes:
      - lumi_postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U lumi_user -d lumi_db"]
      interval: 5s
      timeout: 5s
      retries: 5

volumes:
  lumi_postgres_data:
```

**Nota:** Não incluir a aplicação no docker-compose. O avaliador roda `docker-compose up -d` para o banco e `npm run dev` para a API.

---

## 2. Dockerfile (para deploy no EC2)

```dockerfile
FROM node:20-alpine AS builder

WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
RUN npm run build

FROM node:20-alpine AS runner

WORKDIR /app
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY package*.json ./

EXPOSE 3000

CMD ["node", "dist/server.js"]
```

**Nota:** No EC2, a aplicação não roda via Docker — roda diretamente com PM2. O Dockerfile é fornecido como alternativa opcional.

---

## 3. ecosystem.config.js (PM2 — para EC2)

```javascript
module.exports = {
  apps: [
    {
      name: 'lumi-api',
      script: './dist/server.js',
      instances: 1,
      autorestart: true,
      watch: false,
      env: {
        NODE_ENV: 'production',
      },
    },
    {
      name: 'lumi-worker',
      script: './dist/worker.process.js',
      instances: 1,
      autorestart: true,
      watch: false,
      env: {
        NODE_ENV: 'production',
      },
    },
  ],
};
```

---

## 4. Passos de Deploy no EC2

Script de setup para documentar no README (não executar — apenas documentar):

```bash
# 1. Conectar na instância EC2
ssh -i your-key.pem ec2-user@your-ec2-ip

# 2. Instalar Node.js 20
curl -fsSL https://rpm.nodesource.com/setup_20.x | sudo bash -
sudo yum install -y nodejs

# 3. Instalar PM2 globalmente
sudo npm install -g pm2

# 4. Clonar repositório (ou enviar arquivos via scp)
git clone https://github.com/seu-usuario/lumi-invoices-api.git
cd lumi-invoices-api

# 5. Instalar dependências
npm ci

# 6. Configurar variáveis de ambiente
cp .env.example .env
nano .env  # preencher com valores reais

# 7. Build TypeScript
npm run build

# 8. Iniciar com PM2
pm2 start ecosystem.config.js

# 9. Salvar configuração do PM2 para reiniciar automaticamente
pm2 save
pm2 startup
```

---

## 5. README.md

O README deve conter as seguintes seções **nesta ordem:**

```markdown
# Lumi Invoices API

Breve descrição do projeto (2-3 linhas).

## Tecnologias

Lista das tecnologias principais e versões.

## Decisões Arquiteturais

Link para ARCHITECTURE.md com breve resumo das principais decisões.

## Pré-requisitos

- Node.js 20+
- Docker e Docker Compose
- Conta AWS (para SQS, EC2, RDS) ou apenas PostgreSQL local via Docker para dev

## Configuração Local (Desenvolvimento)

### 1. Clonar o repositório
### 2. Instalar dependências
### 3. Configurar variáveis de ambiente
### 4. Subir PostgreSQL com Docker
### 5. Executar migrations
### 6. Iniciar API e Worker

## Variáveis de Ambiente

Tabela com todas as variáveis, descrição e exemplo.

## Endpoints da API

Tabela com método, rota, descrição e exemplos de request/response.

## Exemplos de Requisições

Exemplos usando curl para cada endpoint.

## Testes

Como executar os testes unitários e ver o relatório de cobertura.

## Deploy (AWS EC2)

Resumo dos passos de deploy.

## Estrutura do Projeto

Árvore de pastas com breve descrição de cada módulo.
```

---

## 6. Exemplos de Requisições (para o README)

### Upload de fatura
```bash
curl -X POST http://localhost:3000/api/invoices/upload \
  -F "invoice=@./fatura-set-2024.pdf" \
  -F "clientId=cliente123"
```

### Listar faturas
```bash
# Todas as faturas
curl http://localhost:3000/api/invoices

# Filtrar por cliente
curl "http://localhost:3000/api/invoices?clientNumber=7202210726"

# Filtrar por mês
curl "http://localhost:3000/api/invoices?referenceMonth=SET/2024"

# Filtro combinado
curl "http://localhost:3000/api/invoices?clientNumber=7202210726&referenceMonth=SET/2024"
```

### Dashboard de energia
```bash
# Geral
curl http://localhost:3000/api/dashboard/energy-results

# Por cliente
curl "http://localhost:3000/api/dashboard/energy-results?clientNumber=7202210726"
```

### Dashboard financeiro
```bash
# Geral
curl http://localhost:3000/api/dashboard/financial-results

# Por cliente
curl "http://localhost:3000/api/dashboard/financial-results?clientNumber=7202210726"
```

### Escutar SSE (JavaScript — browser console)
```javascript
const evtSource = new EventSource('http://localhost:3000/events/cliente123');
evtSource.onmessage = (e) => console.log(JSON.parse(e.data));
```

---

## Critérios de Aceite

- [ ] `docker-compose up -d` sobe o PostgreSQL sem erros
- [ ] `npm run dev` inicia a API sem erros após `docker-compose up -d`
- [ ] `npm run dev:worker` inicia o Worker sem erros
- [ ] `npm test` passa com todos os testes
- [ ] README cobre todos os passos necessários para um avaliador rodar o projeto do zero
- [ ] `.env` não está commitado no repositório (verificar `.gitignore`)
