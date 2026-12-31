/**
 * BANDZIMETRO SERVIÇOS E VENDAS — Backend Google Sheets + Backup por E-mail
 *
 * Como ativar (2 minutos):
 * 1. Aceda a https://sheets.new (com a conta albasinoarlome@gmail.com) e crie uma folha nova.
 * 2. No menu superior clique em: Extensões -> Apps Script.
 * 3. Apague o código existente, cole TODO este ficheiro e clique em Guardar (Ctrl+S).
 * 4. Clique em: Implementar -> Nova implementação -> Tipo: "Aplicação Web".
 *    - Executar como: "Eu (albasinoarlome@gmail.com)"
 *    - Quem tem acesso: "Qualquer pessoa"
 * 5. Clique em "Implementar", autorize as permissões e copie o URL gerado (termina em /exec).
 * 6. Cole esse URL na constante APPS_SCRIPT_URL no ficheiro index.html e faça commit no GitHub.
 */

const ADMIN_EMAIL = 'albasinoarlome@gmail.com';
const ADMIN_PIN = '2026';

const SHEET_TICKETS = 'Avarias';
const SHEET_ORDERS = 'Encomendas';
const SHEET_CATALOG = 'Catalogo';

const TICKET_HEADERS = [
  'id', 'code', 'nome', 'telefone', 'bairro', 'servico',
  'urgencia', 'referencia', 'descricao', 'estado', 'equipa',
  'diagnostico', 'material', 'createdAt'
];

const ORDER_HEADERS = [
  'id', 'code', 'items', 'total', 'delivery', 'cliente', 'telefone', 'estado', 'createdAt'
];

const CATALOG_HEADERS = ['id', 'name', 'cat', 'price', 'unit'];

const DEFAULT_CATALOG = [
  { id: 'm1', name: 'Disjuntor Diferencial Trifásico 63A', cat: 'Elétrico & Industrial', price: 2850, unit: 'unid' },
  { id: 'm2', name: 'Cabo Elétrico NYY 4x10mm (Rolo 50m)', cat: 'Elétrico & Industrial', price: 14500, unit: 'rolo' },
  { id: 'm3', name: 'Projetor LED Industrial 100W IP66', cat: 'Elétrico & Industrial', price: 1950, unit: 'unid' },
  { id: 'm4', name: 'Kit Solar Fotovoltaico 3kW (Painéis + Inversor)', cat: 'Automação & Geradores', price: 78000, unit: 'kit' },
  { id: 'm5', name: 'Quadro Automático ATS para Gerador 30kVA', cat: 'Automação & Geradores', price: 22500, unit: 'unid' },
  { id: 'm6', name: 'Motor Automatismo Portão Deslizante 600kg', cat: 'Automação & Geradores', price: 16800, unit: 'kit' },
  { id: 'm7', name: 'Kit 4 Câmaras CCTV Full HD + DVR 1TB', cat: 'Equipamentos de Segurança', price: 18500, unit: 'kit' },
  { id: 'm8', name: 'Cerca Elétrica Residencial (Central + 100m)', cat: 'Equipamentos de Segurança', price: 14200, unit: 'kit' },
  { id: 'e1', name: 'Capacete de Segurança Elétrica (Classe E - 20kV)', cat: 'Segurança Individual (EPI)', price: 950, unit: 'unid' },
  { id: 'e2', name: 'Botas de Segurança Isolantes Dielétricas', cat: 'Segurança Individual (EPI)', price: 3200, unit: 'par' },
  { id: 'e3', name: 'Luvas Isolantes de Alta Tensão (1000V / 5000V)', cat: 'Segurança Individual (EPI)', price: 2450, unit: 'par' },
  { id: 'e4', name: 'Arnês de Segurança Anti-Queda (Trabalho em Altura)', cat: 'Segurança Individual (EPI)', price: 4800, unit: 'unid' },
  { id: 'e5', name: 'Colete Refletor + Óculos de Proteção', cat: 'Segurança Individual (EPI)', price: 750, unit: 'kit' }
];

function getOrCreateSheet(name, headers) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.appendRow(headers);
    sheet.setFrozenRows(1);
  } else if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function sheetToObjects(sheet, headers) {
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];
  const values = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
  return values
    .filter(r => String(r[0] || '').trim() !== '')
    .map(row => {
      const obj = {};
      headers.forEach((h, i) => {
        obj[h] = row[i] !== undefined && row[i] !== null ? row[i] : '';
      });
      return obj;
    });
}

function readTickets() {
  const sheet = getOrCreateSheet(SHEET_TICKETS, TICKET_HEADERS);
  return sheetToObjects(sheet, TICKET_HEADERS).reverse();
}

function readOrders() {
  const sheet = getOrCreateSheet(SHEET_ORDERS, ORDER_HEADERS);
  return sheetToObjects(sheet, ORDER_HEADERS).map(o => {
    try { o.items = typeof o.items === 'string' ? JSON.parse(o.items || '[]') : o.items; } catch { o.items = []; }
    o.total = Number(o.total || 0);
    return o;
  }).reverse();
}

function readCatalog() {
  const sheet = getOrCreateSheet(SHEET_CATALOG, CATALOG_HEADERS);
  let items = sheetToObjects(sheet, CATALOG_HEADERS).map(c => ({
    ...c,
    price: Number(c.price || 0)
  }));
  if (items.length === 0) {
    DEFAULT_CATALOG.forEach(item => {
      sheet.appendRow(CATALOG_HEADERS.map(h => item[h]));
    });
    items = DEFAULT_CATALOG.slice();
  }
  return items;
}

function jsonResponse(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

function sendBackupEmail(subject, body) {
  try {
    MailApp.sendEmail({
      to: ADMIN_EMAIL,
      subject: subject,
      body: body
    });
  } catch (err) {
    // Não bloqueia a gravação na folha se o limite diário de e-mail for atingido
  }
}

function doGet(e) {
  const action = (e && e.parameter && e.parameter.action) || 'health';
  if (action === 'health') {
    return jsonResponse({ ok: true, service: 'Bandzimetro Google Sheets' });
  }
  if (action === 'all') {
    return jsonResponse({
      ok: true,
      tickets: readTickets(),
      orders: readOrders(),
      catalog: readCatalog()
    });
  }
  if (action === 'tickets') return jsonResponse(readTickets());
  if (action === 'orders') return jsonResponse(readOrders());
  if (action === 'catalog') return jsonResponse(readCatalog());
  return jsonResponse({ ok: false, error: 'Ação inválida' });
}

function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const action = body.action || '';

    if (action === 'createTicket') {
      const sheet = getOrCreateSheet(SHEET_TICKETS, TICKET_HEADERS);
      const existing = sheetToObjects(sheet, TICKET_HEADERS);
      const code = 'BDZ-2026-' + String(existing.length + 1).padStart(3, '0');
      const ticket = {
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
        code: code,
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
        createdAt: Utilities.formatDate(new Date(), 'Africa/Maputo', 'dd/MM/yyyy HH:mm')
      };
      sheet.appendRow(TICKET_HEADERS.map(h => ticket[h]));

      sendBackupEmail(
        `[BACKUP AVARIA] ${ticket.code} — ${ticket.bairro} (${ticket.nome})`,
        `Nova participação recebida no Bandzimetro App:\n\n` +
        `Protocolo: ${ticket.code}\n` +
        `Data/Hora: ${ticket.createdAt}\n` +
        `Cliente: ${ticket.nome}\n` +
        `Telefone: ${ticket.telefone}\n` +
        `Bairro: ${ticket.bairro}\n` +
        `Referência: ${ticket.referencia || '-'}\n` +
        `Serviço: ${ticket.servico}\n` +
        `Urgência: ${ticket.urgencia}\n` +
        `Descrição: ${ticket.descricao}\n\n` +
        `Este registo já está disponível no Painel de Administração.`
      );

      return jsonResponse({ ok: true, ticket: ticket });
    }

    if (action === 'updateTicket') {
      const sheet = getOrCreateSheet(SHEET_TICKETS, TICKET_HEADERS);
      const lastRow = sheet.getLastRow();
      if (lastRow <= 1) return jsonResponse({ ok: false, error: 'Não encontrado' });
      const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues().flat();
      const idx = ids.findIndex(id => String(id) === String(body.id));
      if (idx === -1) return jsonResponse({ ok: false, error: 'Não encontrado' });

      const rowNum = idx + 2;
      const rowValues = sheet.getRange(rowNum, 1, 1, TICKET_HEADERS.length).getValues()[0];
      const allowed = ['estado', 'equipa', 'diagnostico', 'material'];
      allowed.forEach(k => {
        if (body[k] !== undefined) {
          const colIdx = TICKET_HEADERS.indexOf(k);
          if (colIdx !== -1) rowValues[colIdx] = body[k];
        }
      });
      sheet.getRange(rowNum, 1, 1, TICKET_HEADERS.length).setValues([rowValues]);

      const updated = {};
      TICKET_HEADERS.forEach((h, i) => updated[h] = rowValues[i]);
      return jsonResponse({ ok: true, ticket: updated });
    }

    if (action === 'createOrder') {
      const sheet = getOrCreateSheet(SHEET_ORDERS, ORDER_HEADERS);
      const existing = sheetToObjects(sheet, ORDER_HEADERS);
      const order = {
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
        code: 'ENC-2026-' + String(existing.length + 1).padStart(3, '0'),
        items: Array.isArray(body.items) ? body.items : [],
        total: Number(body.total || 0),
        delivery: String(body.delivery || 'Levantar na Loja (Xai-Xai)'),
        cliente: String(body.cliente || 'Cliente WhatsApp'),
        telefone: String(body.telefone || ''),
        estado: 'Novo Pedido',
        createdAt: Utilities.formatDate(new Date(), 'Africa/Maputo', 'dd/MM/yyyy HH:mm')
      };
      sheet.appendRow([
        order.id,
        order.code,
        JSON.stringify(order.items),
        order.total,
        order.delivery,
        order.cliente,
        order.telefone,
        order.estado,
        order.createdAt
      ]);

      const itemsTxt = order.items.map(i => `- ${i.qty}x ${i.name} (${Number(i.price) * Number(i.qty)} MZN)`).join('\n');
      sendBackupEmail(
        `[BACKUP ENCOMENDA] ${order.code} — ${order.cliente}`,
        `Nova encomenda recebida:\n\nCódigo: ${order.code}\nCliente: ${order.cliente} (${order.telefone || '-'})\nEntrega: ${order.delivery}\nTotal: ${order.total} MZN\n\nItens:\n${itemsTxt}`
      );

      return jsonResponse({ ok: true, order: order });
    }

    if (action === 'addCatalog') {
      const sheet = getOrCreateSheet(SHEET_CATALOG, CATALOG_HEADERS);
      const item = {
        id: 'p' + Date.now().toString(36),
        name: String(body.name || '').trim(),
        cat: String(body.cat || 'Elétrico & Industrial'),
        price: Number(body.price || 0),
        unit: String(body.unit || 'unid').trim()
      };
      sheet.appendRow(CATALOG_HEADERS.map(h => item[h]));
      return jsonResponse({ ok: true, item: item });
    }

    if (action === 'updateCatalog') {
      const sheet = getOrCreateSheet(SHEET_CATALOG, CATALOG_HEADERS);
      const lastRow = sheet.getLastRow();
      if (lastRow <= 1) return jsonResponse({ ok: false, error: 'Não encontrado' });
      const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues().flat();
      const idx = ids.findIndex(id => String(id) === String(body.id));
      if (idx === -1) return jsonResponse({ ok: false, error: 'Não encontrado' });
      const rowNum = idx + 2;
      if (body.price !== undefined) sheet.getRange(rowNum, 4).setValue(Number(body.price));
      return jsonResponse({ ok: true });
    }

    if (action === 'deleteCatalog') {
      const sheet = getOrCreateSheet(SHEET_CATALOG, CATALOG_HEADERS);
      const lastRow = sheet.getLastRow();
      if (lastRow <= 1) return jsonResponse({ ok: true });
      const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues().flat();
      const idx = ids.findIndex(id => String(id) === String(body.id));
      if (idx !== -1) sheet.deleteRow(idx + 2);
      return jsonResponse({ ok: true });
    }

    if (action === 'adminLogin') {
      const email = String(body.email || '').trim().toLowerCase();
      const pin = String(body.pin || '').trim();
      if (email === ADMIN_EMAIL && pin === ADMIN_PIN) {
        return jsonResponse({ ok: true, email: ADMIN_EMAIL });
      }
      return jsonResponse({ ok: false, error: 'E-mail ou PIN incorreto.' });
    }

    if (action === 'seed') {
      const sheet = getOrCreateSheet(SHEET_TICKETS, TICKET_HEADERS);
      const existingIds = new Set(sheetToObjects(sheet, TICKET_HEADERS).map(t => String(t.id)));
      const samples = [
        { id: 's1', code: 'BDZ-2026-001', nome: 'Restaurante Marés', telefone: '842211334', bairro: 'Praia de Xai-Xai', servico: 'Instalação de Grupo Gerador', urgencia: 'Urgente (Mesmo dia)', referencia: 'Av. Marginal', descricao: 'Manutenção e calibração de quadro ATS do gerador de 45kVA.', estado: 'Equipa Alocada', equipa: 'Equipa 4 (Delta - Industrial, Geradores & Automação)', diagnostico: '', material: '', createdAt: '26/12/2026 09:15' },
        { id: 's2', code: 'BDZ-2026-002', nome: 'Maria Sitoe', telefone: '825544778', bairro: 'Patrice Lumumba', servico: 'Participação de Avaria Residencial', urgencia: 'Emergência Elétrica (Curto-circuito / Falha total)', referencia: 'Perto da Escola Secundária', descricao: 'Disjuntor geral a disparar sempre que se liga o termoacumulador.', estado: 'Pendente', equipa: '', diagnostico: '', material: '', createdAt: '26/12/2026 10:40' },
        { id: 's3', code: 'BDZ-2026-003', nome: 'Armazéns Gaza Lda', telefone: '879900112', bairro: 'Cidade Baixa (Centro)', servico: 'Instalação de Fotovoltaicos', urgencia: 'Normal (Agendamento)', referencia: 'Rua do Comércio', descricao: 'Orçamento para sistema solar híbrido 5kW + 4 câmaras CCTV.', estado: 'Resolvido', equipa: 'Equipa 5 (Fotovoltaicos & Segurança)', diagnostico: 'Levantamento técnico concluído e orçamento enviado ao cliente.', material: 'Kit Solar 5kW + CCTV 4CH', createdAt: '25/12/2026 15:20' }
      ];
      samples.forEach(s => {
        if (!existingIds.has(s.id)) sheet.appendRow(TICKET_HEADERS.map(h => s[h]));
      });
      return jsonResponse({ ok: true, tickets: readTickets() });
    }

    return jsonResponse({ ok: false, error: 'Ação desconhecida' });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}
