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
 *   TUYA_ENDPOINT       (opcional) casa inteligente Smart Life/Tuya, ex.: https://openapi.tuyaus.com
 *   TUYA_ACCESS_ID      (opcional) Access ID do projeto de nuvem da Tuya
 *   TUYA_ACCESS_SECRET  (opcional) Access Secret do projeto (fica só aqui)
 *   TUYA_UID            (opcional) UID da conta Smart Life vinculada ao projeto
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
      case 'ping': return json_({ ok: true, time: new Date().toISOString(), notion: !!p.getProperty('NOTION_DB'), claude: !!p.getProperty('CLAUDE_KEY'), alfred: !!p.getProperty('ALFRED_URL'), tuya: tuyaOn_(p) });
      case 'calendar': return json_({ ok: true, events: calendar_(Number(req.days) || 7) });
      case 'mail': { var m = mail_(); return json_({ ok: true, unread: m.unread, important: m.important, items: m.items }); }
      case 'notion': return json_({ ok: true, tasks: notion_(p) });
      case 'notion_toggle': notionToggle_(p, req.id, req.prop, !!req.value); return json_({ ok: true });
      case 'tuya': return json_(tuyaOn_(p) ? { ok: true, configured: true, devices: tuyaDevices_(p), scenes: tuyaScenes_(p) } : { ok: true, configured: false, devices: [], scenes: [] });
      case 'tuya_cmd': tuyaCmd_(p, req.id, req.code, req.value); return json_({ ok: true });
      case 'tuya_scene': tuyaScene_(p, req.home, req.id); return json_({ ok: true });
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

/* ---------- Casa inteligente: Tuya Cloud (aparelhos do Smart Life) ----------
   Assinatura HMAC-SHA256 da Tuya, feita aqui para o Access Secret nunca chegar ao app. */
function tuyaOn_(p) { return !!(p.getProperty('TUYA_ACCESS_ID') && p.getProperty('TUYA_ACCESS_SECRET') && p.getProperty('TUYA_UID')); }
function hex_(bytes) { return bytes.map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join(''); }
function tuyaReq_(p, method, path, body, noToken) {
  var base = (p.getProperty('TUYA_ENDPOINT') || 'https://openapi.tuyaus.com').replace(/\/$/, '');
  var id = p.getProperty('TUYA_ACCESS_ID'), secret = p.getProperty('TUYA_ACCESS_SECRET');
  var token = noToken ? '' : tuyaToken_(p);
  var payload = body ? JSON.stringify(body) : '';
  var parts = path.split('?'), url = parts[0];
  if (parts[1]) url += '?' + parts[1].split('&').sort().join('&');
  var t = String(Date.now()), nonce = Utilities.getUuid();
  var hash = hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, payload, Utilities.Charset.UTF_8));
  var str = id + token + t + nonce + [method, hash, '', url].join('\n');
  var sign = hex_(Utilities.computeHmacSha256Signature(str, secret, Utilities.Charset.UTF_8)).toUpperCase();
  var headers = { client_id: id, sign: sign, t: t, nonce: nonce, sign_method: 'HMAC-SHA256' };
  if (token) headers.access_token = token;
  var opt = { method: method.toLowerCase(), headers: headers, muteHttpExceptions: true };
  if (payload) { opt.payload = payload; opt.contentType = 'application/json'; }
  var j = JSON.parse(UrlFetchApp.fetch(base + url, opt).getContentText());
  if (!j.success) {
    if (!noToken && /token/i.test(String(j.msg)) && j.code === 1010) { CacheService.getScriptCache().remove('tuya_token'); }
    throw new Error('Tuya: ' + (j.msg || j.code) + (j.code === 28841002 || /expire/i.test(String(j.msg)) ? ' (o teste gratuito venceu: renove em platform.tuya.com)' : ''));
  }
  return j.result;
}
function tuyaToken_(p) {
  var c = CacheService.getScriptCache(), t = c.get('tuya_token');
  if (t) return t;
  var r = tuyaReq_(p, 'GET', '/v1.0/token?grant_type=1', null, true);
  c.put('tuya_token', r.access_token, Math.max(60, Math.min(21600, (r.expire_time || 7200) - 300)));
  return r.access_token;
}
function tuyaDevices_(p) {
  var list = tuyaReq_(p, 'GET', '/v1.0/users/' + p.getProperty('TUYA_UID') + '/devices', null) || [];
  return list.map(function (d) {
    var st = {}; (d.status || []).forEach(function (s) { st[s.code] = s.value; });
    var swc = ['switch_led', 'switch_1', 'switch', 'led_switch'].filter(function (k) { return k in st; })[0] || '';
    var bc = ['bright_value_v2', 'bright_value'].filter(function (k) { return k in st; })[0] || '';
    var bmax = bc === 'bright_value_v2' ? 1000 : 255;
    return { id: d.id, name: d.name, cat: d.category || '', online: !!d.online, sw: swc, on: swc ? !!st[swc] : null, bright: bc ? Math.round(Number(st[bc]) / bmax * 100) : null, icon: d.icon ? 'https://images.tuyaus.com/' + d.icon : '' };
  }).sort(function (a, b) { return a.name < b.name ? -1 : 1; });
}
function tuyaScenes_(p) {
  try {
    var homes = tuyaReq_(p, 'GET', '/v1.0/users/' + p.getProperty('TUYA_UID') + '/homes', null) || [], out = [];
    homes.forEach(function (h) {
      (tuyaReq_(p, 'GET', '/v1.0/homes/' + h.home_id + '/scenes', null) || []).forEach(function (s) { out.push({ home: String(h.home_id), id: s.scene_id, name: s.name }); });
    });
    return out;
  } catch (e) { return []; }
}
function tuyaCmd_(p, id, code, value) {
  if (!id || !code) throw new Error('aparelho inválido');
  tuyaReq_(p, 'POST', '/v1.0/devices/' + id + '/commands', { commands: [{ code: code, value: value }] });
}
function tuyaScene_(p, home, id) {
  if (!home || !id) throw new Error('cena inválida');
  tuyaReq_(p, 'POST', '/v1.0/homes/' + home + '/scenes/' + id + '/trigger', null);
}
