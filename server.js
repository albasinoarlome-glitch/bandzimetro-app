const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const PUBLIC_DIR = path.join(__dirname, 'public');
const ADMIN_EMAIL = 'albasinoarlome@gmail.com';
const ADMIN_PIN = process.env.ADMIN_PIN || '2026';

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const INITIAL_DB = {
  tickets: [
    {
      id: 's1',
      code: 'BDZ-2026-001',
      nome: 'Restaurante Marés',
      telefone: '842211334',
      bairro: 'Praia de Xai-Xai',
      servico: 'Instalação de Grupo Gerador',
      urgencia: 'Urgente (Mesmo dia)',
      referencia: 'Av. Marginal',
      descricao: 'Manutenção e calibração de quadro ATS do gerador de 45kVA.',
      estado: 'Equipa Alocada',
      equipa: 'Equipa 4 (Delta - Industrial, Geradores & Automação)',
      diagnostico: '',
      material: '',
      createdAt: '26/12/2026 09:15'
    },
    {
      id: 's2',
      code: 'BDZ-2026-002',
      nome: 'Maria Sitoe',
      telefone: '825544778',
      bairro: 'Patrice Lumumba',
      servico: 'Participação de Avaria Residencial',
      urgencia: 'Emergência Elétrica (Curto-circuito / Falha total)',
      referencia: 'Perto da Escola Secundária',
      descricao: 'Disjuntor geral a disparar sempre que se liga o termoacumulador.',
      estado: 'Pendente',
      equipa: '',
      diagnostico: '',
      material: '',
      createdAt: '26/12/2026 10:40'
    },
    {
      id: 's3',
      code: 'BDZ-2026-003',
      nome: 'Armazéns Gaza Lda',
      telefone: '879900112',
      bairro: 'Cidade Baixa (Centro)',
      servico: 'Instalação de Fotovoltaicos',
      urgencia: 'Normal (Agendamento)',
      referencia: 'Rua do Comércio',
      descricao: 'Orçamento para sistema solar híbrido 5kW + 4 câmaras CCTV.',
      estado: 'Resolvido',
      equipa: 'Equipa 5 (Fotovoltaicos & Segurança)',
      diagnostico: 'Levantamento técnico concluído e orçamento enviado ao cliente.',
      material: 'Kit Solar 5kW + CCTV 4CH',
      createdAt: '25/12/2026 15:20'
    }
  ],
  orders: []
};

function readDB() {
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify(INITIAL_DB, null, 2));
    return JSON.parse(JSON.stringify(INITIAL_DB));
  }
  try {
    return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  } catch {
    return JSON.parse(JSON.stringify(INITIAL_DB));
  }
}

function writeDB(data) {
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
  if (typeof notifyClients === 'function') notifyClients('update');
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 1e6) req.destroy();
    });
    req.on('end', () => {
      try { resolve(body ? JSON.parse(body) : {}); }
      catch (e) { reject(e); }
    });
  });
}

function sendJSON(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  });
  res.end(JSON.stringify(data));
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml'
};

const sseClients = new Set();
function notifyClients(type) {
  const payload = `data: ${JSON.stringify({ type, ts: Date.now() })}\n\n`;
  for (const res of sseClients) {
    try { res.write(payload); } catch { sseClients.delete(res); }
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = url.pathname;

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    });
    return res.end();
  }

  // API Routes
  if (pathname === '/api/events' && req.method === 'GET') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'Access-Control-Allow-Origin': '*'
    });
    res.write('data: {"type":"connected"}\n\n');
    sseClients.add(res);
    req.on('close', () => sseClients.delete(res));
    return;
  }

  if (pathname === '/api/health' && req.method === 'GET') {
    return sendJSON(res, 200, { ok: true, service: 'Bandzimetro Plataforma' });
  }

  if (pathname === '/api/tickets' && req.method === 'GET') {
    const db = readDB();
    return sendJSON(res, 200, db.tickets);
  }

  if (pathname === '/api/tickets' && req.method === 'POST') {
    try {
      const body = await parseBody(req);
      const db = readDB();
      const code = 'BDZ-2026-' + String(db.tickets.length + 1).padStart(3, '0');
      const ticket = {
        id: Date.now().toString(36),
        code,
        nome: String(body.nome || '').trim(),
        telefone: String(body.telefone || '').trim(),
        bairro: String(body.bairro || ''),
        servico: String(body.servico || ''),
        urgencia: String(body.urgencia || 'Normal (Agendamento)'),
        referencia: String(body.referencia || '').trim(),
        descricao: String(body.descricao || '').trim(),
        estado: 'Pendente',
        equipa: '',
        diagnostico: '',
        material: '',
        createdAt: new Date().toLocaleString('pt-PT')
      };
      db.tickets.unshift(ticket);
      writeDB(db);
      return sendJSON(res, 201, ticket);
    } catch {
      return sendJSON(res, 400, { error: 'Dados inválidos' });
    }
  }

  if (pathname.startsWith('/api/tickets/') && req.method === 'PATCH') {
    try {
      const id = pathname.split('/').pop();
      const body = await parseBody(req);
      const db = readDB();
      const idx = db.tickets.findIndex(t => t.id === id);
      if (idx === -1) return sendJSON(res, 404, { error: 'Não encontrado' });
      const allowed = ['estado', 'equipa', 'diagnostico', 'material'];
      for (const k of allowed) {
        if (body[k] !== undefined) db.tickets[idx][k] = body[k];
      }
      writeDB(db);
      return sendJSON(res, 200, db.tickets[idx]);
    } catch {
      return sendJSON(res, 400, { error: 'Dados inválidos' });
    }
  }

  if (pathname === '/api/orders' && req.method === 'GET') {
    const db = readDB();
    return sendJSON(res, 200, db.orders);
  }

  if (pathname === '/api/orders' && req.method === 'POST') {
    try {
      const body = await parseBody(req);
      const db = readDB();
      const order = {
        id: Date.now().toString(36),
        code: 'ENC-2026-' + String(db.orders.length + 1).padStart(3, '0'),
        items: Array.isArray(body.items) ? body.items : [],
        total: Number(body.total || 0),
        delivery: String(body.delivery || 'Levantar na Loja (Xai-Xai)'),
        cliente: String(body.cliente || 'Cliente WhatsApp'),
        telefone: String(body.telefone || ''),
        estado: 'Novo Pedido',
        createdAt: new Date().toLocaleString('pt-PT')
      };
      db.orders.unshift(order);
      writeDB(db);
      return sendJSON(res, 201, order);
    } catch {
      return sendJSON(res, 400, { error: 'Dados inválidos' });
    }
  }

  if (pathname.startsWith('/api/orders/') && req.method === 'PATCH') {
    try {
      const id = pathname.split('/').pop();
      const body = await parseBody(req);
      const db = readDB();
      const idx = db.orders.findIndex(o => o.id === id);
      if (idx === -1) return sendJSON(res, 404, { error: 'Não encontrado' });
      if (body.estado !== undefined) db.orders[idx].estado = body.estado;
      writeDB(db);
      return sendJSON(res, 200, db.orders[idx]);
    } catch {
      return sendJSON(res, 400, { error: 'Dados inválidos' });
    }
  }

  if (pathname === '/api/seed' && req.method === 'POST') {
    const db = readDB();
    const existingIds = new Set(db.tickets.map(t => t.id));
    for (const t of INITIAL_DB.tickets) {
      if (!existingIds.has(t.id)) db.tickets.push(t);
    }
    writeDB(db);
    return sendJSON(res, 200, db.tickets);
  }

  if (pathname === '/api/admin/login' && req.method === 'POST') {
    try {
      const body = await parseBody(req);
      const email = String(body.email || '').trim().toLowerCase();
      const pin = String(body.pin || '').trim();
      if (email === ADMIN_EMAIL && pin === ADMIN_PIN) {
        return sendJSON(res, 200, { ok: true, email: ADMIN_EMAIL });
      }
      return sendJSON(res, 401, { ok: false, error: 'E-mail ou PIN incorreto.' });
    } catch {
      return sendJSON(res, 400, { ok: false, error: 'Dados inválidos' });
    }
  }

  // Static files (fallback to public/ or root)
  let filePath = path.join(PUBLIC_DIR, pathname === '/' ? 'index.html' : pathname);
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(__dirname, pathname === '/' ? 'index.html' : pathname);
  }
  if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    const ext = path.extname(filePath);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    return fs.createReadStream(filePath).pipe(res);
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Não encontrado');
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Bandzimetro Plataforma ativa na porta ${PORT}`);
});
