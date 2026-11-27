/**
 * Desk Dash — backend pessoal (Google Apps Script)
 *
 * Fica na SUA conta Google. O app só conhece o endereço (/exec) e um TOKEN.
 * As chaves (Claude, Notion, Alfred) ficam aqui, nas "Propriedades do script", e nunca vão para o repositório.
 *
 * Passo a passo: veja backend/LEIA-ME.md
 *
 * Propriedades do script (Configurações do projeto > Propriedades do script):
 *   TOKEN         gerado sozinho pela função setup()
 *   NOTION_TOKEN  (opcional) token da integração do Notion
 *   NOTION_DB     (opcional) ID do banco de dados de tarefas do Notion
 *   CLAUDE_KEY    (opcional) chave da API do Claude
 *   CLAUDE_MODEL  (opcional) nome do modelo; padrão: claude-sonnet-4-5
 *   ALFRED_URL    (opcional) endereço do seu Alfred (recebe POST {text, history} e devolve {reply})
 *   ALFRED_TOKEN  (opcional) enviado como "Authorization: Bearer ..." ao Alfred
 */

/** Rode UMA vez no editor: autoriza Agenda/Gmail e gera o TOKEN (aparece em Execuções > Registro). */
function setup() {
  CalendarApp.getDefaultCalendar().getName();
  GmailApp.getInboxUnreadCount();
  UrlFetchApp.fetch('https://www.google.com', { muteHttpExceptions: true });
  var p = PropertiesService.getScriptProperties();
  if (!p.getProperty('TOKEN')) p.setProperty('TOKEN', Utilities.getUuid() + Utilities.getUuid());
  Logger.log('TOKEN: ' + p.getProperty('TOKEN'));
}

function doGet(e) { return handle_(e); }
function doPost(e) { return handle_(e); }

function handle_(e) {
  var p = PropertiesService.getScriptProperties();
  var req = {};
  var q = (e && e.parameter) || {};
  Object.keys(q).forEach(function (k) { req[k] = q[k]; });
  if (e && e.postData && e.postData.contents) {
    try {
      var b = JSON.parse(e.postData.contents);
      Object.keys(b).forEach(function (k) { req[k] = b[k]; });
    } catch (x) { /* corpo que não é JSON */ }
  }
  var tok = p.getProperty('TOKEN');
  if (!tok || req.token !== tok) return json_({ ok: false, error: 'não autorizado' });
  try {
    switch (req.action) {
      case 'ping': return json_({ ok: true, time: new Date().toISOString(), notion: !!p.getProperty('NOTION_DB'), claude: !!p.getProperty('CLAUDE_KEY'), alfred: !!p.getProperty('ALFRED_URL') });
      case 'calendar': return json_({ ok: true, events: calendar_(Number(req.days) || 7) });
      case 'mail': { var m = mail_(); return json_({ ok: true, unread: m.unread, important: m.important, items: m.items }); }
      case 'notion': return json_({ ok: true, tasks: notion_(p) });
      case 'notion_toggle': notionToggle_(p, req.id, req.prop, !!req.value); return json_({ ok: true });
      case 'ask': return json_({ ok: true, reply: ask_(p, req.who, req.text, req.history) });
      default: return json_({ ok: false, error: 'ação desconhecida' });
    }
  } catch (err) {
    return json_({ ok: false, error: String((err && err.message) || err) });
  }
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/* ---------- Google Agenda ---------- */
function calendar_(days) {
  var now = new Date();
  var end = new Date(now.getTime() + days * 864e5);
  var out = [];
  CalendarApp.getAllCalendars().forEach(function (c) {
    if (!c.isSelected() || c.isHidden()) return;
    c.getEvents(now, end).forEach(function (ev) {
      out.push({
        id: ev.getId(), title: ev.getTitle(), start: ev.getStartTime().toISOString(), end: ev.getEndTime().toISOString(),
        allDay: ev.isAllDayEvent(), cal: c.getName(), guests: ev.getGuestList().length
      });
    });
  });
  out.sort(function (a, b) { return a.start < b.start ? -1 : a.start > b.start ? 1 : 0; });
  return out.slice(0, 60);
}

/* ---------- Gmail (somente leitura) ---------- */
function mail_() {
  var unread = GmailApp.getInboxUnreadCount();
  var important = GmailApp.search('in:inbox is:unread is:important', 0, 50).length;
  var items = GmailApp.search('in:inbox is:unread', 0, 5).map(function (t) {
    var msgs = t.getMessages();
    var last = msgs[msgs.length - 1];
    return { from: name_(last.getFrom()), subject: t.getFirstMessageSubject(), time: last.getDate().toISOString(), important: t.isImportant() };
  });
  return { unread: unread, important: important, items: items };
}
function name_(from) {
  var m = /^"?([^"<]+?)"?\s*</.exec(from);
  return (m ? m[1] : from).trim();
}

/* ---------- Notion ---------- */
function notionHeaders_(p) {
  return { Authorization: 'Bearer ' + p.getProperty('NOTION_TOKEN'), 'Notion-Version': '2022-06-28' };
}
function notion_(p) {
  if (!p.getProperty('NOTION_TOKEN') || !p.getProperty('NOTION_DB')) throw new Error('Notion não configurado no script');
  var res = UrlFetchApp.fetch('https://api.notion.com/v1/databases/' + p.getProperty('NOTION_DB') + '/query', {
    method: 'post', contentType: 'application/json', headers: notionHeaders_(p), muteHttpExceptions: true,
    payload: JSON.stringify({ page_size: 30, sorts: [{ timestamp: 'last_edited_time', direction: 'descending' }] })
  });
  var j = JSON.parse(res.getContentText());
  if (j.object === 'error') throw new Error('Notion: ' + j.message);
  return j.results.map(function (pg) {
    var title = '', done = false, prop = null, kind = null, due = null;
    Object.keys(pg.properties).forEach(function (k) {
      var v = pg.properties[k];
      if (v.type === 'title') title = v.title.map(function (t) { return t.plain_text; }).join('');
      else if (v.type === 'checkbox') { done = !!v.checkbox; prop = k; kind = 'checkbox'; }
      else if (v.type === 'status' && v.status && !prop) { done = /conclu|done|feito|complete|finaliz/i.test(v.status.name); prop = k; kind = 'status'; }
      else if (v.type === 'date' && v.date && !due) due = v.date.start;
    });
    return { id: pg.id, title: title || '(sem título)', done: done, prop: prop, kind: kind, due: due };
  });
}
function notionToggle_(p, id, prop, value) {
  if (!id || !prop) throw new Error('faltam dados');
  var props = {};
  props[prop] = { checkbox: value };
  var res = UrlFetchApp.fetch('https://api.notion.com/v1/pages/' + id, {
    method: 'patch', contentType: 'application/json', headers: notionHeaders_(p), muteHttpExceptions: true,
    payload: JSON.stringify({ properties: props })
  });
  var j = JSON.parse(res.getContentText());
  if (j.object === 'error') throw new Error('Notion: ' + j.message);
}

/* ---------- Voz: Claude e Alfred ---------- */
function agendaContext_() {
  try {
    var ev = calendar_(3).slice(0, 12).map(function (e) {
      var d = new Date(e.start);
      return Utilities.formatDate(d, Session.getScriptTimeZone(), "EEE dd/MM HH:mm") + ' ' + e.title;
    });
    return ev.length ? 'Próximos compromissos do Sam: ' + ev.join('; ') + '.' : 'Sem compromissos nos próximos 3 dias.';
  } catch (x) { return ''; }
}
function cleanHistory_(history) {
  if (typeof history === 'string') { try { history = JSON.parse(history); } catch (x) { history = []; } }
  var h = (history || []).slice(-8).map(function (m) { return { role: m.role === 'user' ? 'user' : 'assistant', content: String(m.text || '') }; });
  while (h.length && h[0].role !== 'user') h.shift();
  return h;
}
function ask_(p, who, text, history) {
  if (!text) throw new Error('texto vazio');
  if (who === 'Alfred') {
    var url = p.getProperty('ALFRED_URL');
    if (!url) throw new Error('Alfred ainda não configurado no script');
    var headers = {};
    if (p.getProperty('ALFRED_TOKEN')) headers.Authorization = 'Bearer ' + p.getProperty('ALFRED_TOKEN');
    var r = UrlFetchApp.fetch(url, { method: 'post', contentType: 'application/json', headers: headers, muteHttpExceptions: true, payload: JSON.stringify({ text: text, history: history || [] }) });
    var t = r.getContentText();
    try { var j = JSON.parse(t); t = j.reply || j.text || j.message || t; } catch (x) { /* resposta em texto puro */ }
    return String(t).slice(0, 4000);
  }
  var key = p.getProperty('CLAUDE_KEY');
  if (!key) throw new Error('Claude ainda não configurado no script');
  var msgs = cleanHistory_(history);
  msgs.push({ role: 'user', content: text });
  var system = 'Você é o assistente de voz do painel de mesa do Sam. Responda em português do Brasil, em até 3 frases curtas, sem markdown nem listas, de forma natural para ser falada em voz alta. ' +
    'Agora: ' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "EEEE, dd/MM/yyyy HH:mm") + '. ' + agendaContext_();
  var res = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    payload: JSON.stringify({ model: p.getProperty('CLAUDE_MODEL') || 'claude-sonnet-4-5', max_tokens: 500, system: system, messages: msgs })
  });
  var out = JSON.parse(res.getContentText());
  if (out.error) throw new Error('Claude: ' + out.error.message);
  return out.content.map(function (c) { return c.text || ''; }).join('').trim();
}
