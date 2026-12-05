/**
 * Desk Dash — backend pessoal (Google Apps Script)
 *
 * Fica na SUA conta Google. O app só conhece o endereço (/exec) e um TOKEN.
 * Só Agenda e Gmail (leitura; a única alteração é marcar como lido o e-mail que você abrir no app).
 *
 * Propriedades do script (Configurações do projeto > Propriedades do script):
 *   TOKEN   gerado sozinho pela função setup()
 */

/** Rode UMA vez no editor: autoriza Agenda/Gmail e gera o TOKEN (aparece em Execuções > Registro). */
function setup() {
  CalendarApp.getDefaultCalendar().getName();
  GmailApp.getInboxUnreadCount();
  var p = PropertiesService.getScriptProperties();
  if (!p.getProperty('TOKEN')) p.setProperty('TOKEN', Utilities.getUuid() + Utilities.getUuid());
  Logger.log('COPIE ESTE TOKEN E COLE NO DESK DASH (Config > Contas > Intermediário): ' + p.getProperty('TOKEN'));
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
      case 'ping': return json_({ ok: true, time: new Date().toISOString() });
      case 'calendar': return json_({ ok: true, events: calendar_(Number(req.days) || 7) });
      case 'mail': { var m = mail_(); return json_({ ok: true, unread: m.unread, important: m.important, items: m.items }); }
      case 'mail_read': return json_({ ok: true, mail: mailRead_(req.id, req.mark) });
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
    return { id: t.getId(), from: name_(last.getFrom()), subject: t.getFirstMessageSubject(), time: last.getDate().toISOString(), important: t.isImportant() };
  });
  return { unread: unread, important: important, items: items };
}
/** Lê a última mensagem de uma conversa. Com mark=true, marca a conversa como lida (como no Gmail). */
function mailRead_(id, mark) {
  if (!id) throw new Error('e-mail inválido');
  var t = GmailApp.getThreadById(id);
  if (!t) throw new Error('e-mail não encontrado');
  var msgs = t.getMessages(), last = msgs[msgs.length - 1];
  if (mark === true || mark === 'true') t.markRead();
  var body = String(last.getPlainBody() || '').replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim();
  if (body.length > 8000) body = body.slice(0, 8000) + '\n\n[…] mensagem cortada; abra no Gmail para ler tudo.';
  return { id: id, from: last.getFrom(), to: last.getTo(), subject: last.getSubject() || t.getFirstMessageSubject(), time: last.getDate().toISOString(), count: msgs.length, body: body };
}
function name_(from) {
  var m = /^"?([^"<]+?)"?\s*</.exec(from);
  return (m ? m[1] : from).trim();
}
