function ddCenterRequireGmail_(context) {
  if (typeof Gmail === 'undefined') throw new Error('Enable the advanced Gmail service.');
  let address;
  try {
    address = Gmail.Users.getProfile('me').emailAddress;
  } catch (error) {
    throw new Error('Gmail access is unavailable for the configured operator.');
  }
  if (String(address || '').toLowerCase() !== context.operator) {
    throw new Error('The Gmail mailbox does not match the configured operator.');
  }
}

function ddCenterGmailUrl_(operator) {
  return 'https://mail.google.com/mail/?authuser=' + encodeURIComponent(operator) + '#drafts';
}

function ddCenterGmailRaw_(operator, message, boundary) {
  const utf8 = value => Utilities.newBlob(value).getBytes();
  const foldBase64 = value => (Utilities.base64Encode(value).match(/.{1,76}/g) || []).join('\r\n');
  const words = [];
  let segment = '';
  for (const character of message.subject) {
    if (utf8(segment + character).length > 42) {
      words.push('=?UTF-8?B?' + Utilities.base64Encode(utf8(segment)) + '?=');
      segment = '';
    }
    segment += character;
  }
  words.push('=?UTF-8?B?' + Utilities.base64Encode(utf8(segment)) + '?=');
  const pdf = message.attachments[0];
  const filename = encodeURIComponent(pdf.getName()).replace(/[!'()*]/g,
    character => '%' + character.charCodeAt(0).toString(16).toUpperCase());
  const units = filename.match(/%[\dA-F]{2}|./g) || [];
  const chunks = [];
  let chunk = '';
  for (const unit of units) {
    if (chunk.length + unit.length > 42) { chunks.push(chunk); chunk = ''; }
    chunk += unit;
  }
  chunks.push(chunk);
  const filenameParams = chunks.map((part, index) =>
    ' filename*' + index + '*=' + (index === 0 ? "UTF-8''" : '') + part).join(';\r\n');
  const foldAddresses = value => value.split(', ').join(',\r\n ');
  const textPart = (subtype, body) => ['Content-Type: text/' + subtype + '; charset=UTF-8',
    'Content-Transfer-Encoding: base64', '', foldBase64(utf8(body))];
  const alternative = boundary + '-alternative';
  const content = message.htmlBody ? [
    'Content-Type: multipart/alternative; boundary="' + alternative + '"', '',
    '--' + alternative, ...textPart('plain', message.body),
    '--' + alternative, ...textPart('html', message.htmlBody), '--' + alternative + '--',
  ] : textPart('plain', message.body);
  const mime = [
    'From: ' + operator, 'To: ' + foldAddresses(message.to),
    ...(message.cc ? ['Cc: ' + foldAddresses(message.cc)] : []),
    ...(message.bcc ? ['Bcc: ' + foldAddresses(message.bcc)] : []),
    'Date: ' + new Date().toUTCString(), 'Subject: ' + words.join('\r\n '),
    'MIME-Version: 1.0', 'Content-Type: multipart/mixed; boundary="' + boundary + '"', '',
    '--' + boundary, ...content, '--' + boundary, 'Content-Type: application/pdf',
    'Content-Disposition: attachment;\r\n' + filenameParams + ';\r\n filename="Datadog Usage Report.pdf"',
    'Content-Transfer-Encoding: base64', '', foldBase64(pdf.getBytes()), '--' + boundary + '--', '',
  ].join('\r\n');
  return Utilities.base64EncodeWebSafe(utf8(mime)).replace(/=+$/, '');
}

function ddCenterGmailDraftResult_(context, row) {
  const detail = JSON.parse(row[8] || '{}');
  return { attempt: row[1], event: row[5], gmailReference: detail.gmailReference,
    gmailUrl: ddCenterGmailUrl_(context.operator) };
}

function ddCenterGmailAttempts_(rows) {
  const attempts = new Map();
  for (const row of rows) {
    let entry = attempts.get(row[1]);
    if (['Gmail draft pending', 'Gmail send pending'].includes(row[5])) {
      const detail = JSON.parse(row[8] || '{}');
      entry = { approved: detail.approved, fingerprint: detail.fingerprint, row };
      attempts.set(row[1], entry);
    }
    if (entry) {
      entry.row = row;
      entry.detail = JSON.parse(row[8] || '{}');
    }
  }
  return attempts;
}

function ddCenterExistingGmail_(rows, preview, recipient) {
  for (const entry of ddCenterGmailAttempts_(rows).values()) {
    const { approved, row } = entry;
    if (ddCenterPendingGmail_(row[5]) && ddCenterApprovedGmail_(entry) && approved.scope === preview.scope &&
        approved.month === preview.month && approved.revision === preview.revision &&
        approved.deckId === preview.deckId && approved.hash === preview.hash &&
        approved.slideSourceKey === preview.slideSourceKey && approved.recipient === recipient) return row;
  }
  return null;
}

function ddCenterCreateGmailDraft_(context, reservation) {
  let event = 'Gmail draft unconfirmed';
  let gmailDraftId;
  try {
    if (ddCenterMode_(context.props) !== 'PRODUCTION') throw new Error('Operating mode changed.');
    const raw = ddCenterGmailRaw_(context.operator, reservation.message, reservation.gmailReference);
    const draft = Gmail.Users.Drafts.create({ message: { raw } }, 'me');
    if (typeof draft?.id === 'string' && draft.id) {
      gmailDraftId = draft.id;
      event = 'Gmail draft';
    }
  } catch (error) {
    // A response failure is ambiguous. The reserved reference is the recovery key.
  }
  return ddWithLock_(() => {
    const log = ddCenterEvents_(context, true);
    const latest = [...log.rows].reverse().find(row => row[1] === reservation.attempt);
    if (latest?.[5] !== 'Gmail draft pending') return ddCenterGmailDraftResult_(context, latest);
    ddCenterAppend_(log, context, reservation.attempt, reservation.preview, reservation.name, event,
      { gmailReference: reservation.gmailReference, attachment: reservation.preview.name,
        ...(gmailDraftId ? { gmailDraftId } : {}) });
    return { attempt: reservation.attempt, event, gmailReference: reservation.gmailReference,
      gmailUrl: ddCenterGmailUrl_(context.operator) };
  });
}

function ddCenterSendGmail_(context, reservation, saveDefaults) {
  const { attempt, preview, name, message, gmailReference, routing, recipient } = reservation;
  let event = 'Gmail send unconfirmed';
  let gmailMessageId;
  try {
    if (ddCenterMode_(context.props) !== 'PRODUCTION') throw new Error('Operating mode changed.');
    const raw = ddCenterGmailRaw_(context.operator, message, gmailReference);
    const response = Gmail.Users.Messages.send({ raw }, 'me');
    if (typeof response?.id === 'string' && response.id) {
      gmailMessageId = response.id;
      event = 'Gmail submitted';
    }
  } catch (error) {
    // A transport error can occur after Gmail accepts the message. Verify by reference.
  }
  return ddWithLock_(() => {
    const log = ddCenterEvents_(context, true);
    const latest = [...log.rows].reverse().find(row => row[1] === attempt);
    if (ddCenterPendingGmail_(latest?.[5])) {
      ddCenterAppend_(log, context, attempt, preview, name, event, { direct: true,
        gmailReference, attachment: preview.name, ...(gmailMessageId ? { gmailMessageId } : {}) });
    } else {
      event = latest[5];
    }
    let defaultsSaved;
    if (saveDefaults && gmailMessageId) {
      try {
        context.props.setProperty(ddCenterRoutingKey_(preview.scope), JSON.stringify({ mappedRecipient: recipient, routing }));
        defaultsSaved = true;
      } catch (error) {
        defaultsSaved = false;
      }
    }
    return { attempt, event, gmailReference, direct: true,
      ...(defaultsSaved === undefined ? {} : { defaultsSaved }) };
  });
}

function ddCenterGmailHeaders_(part, name) {
  return (part.headers || []).filter(header => header.name.toLowerCase() === name).map(header => header.value);
}

function ddCenterGmailAddresses_(values) {
  return values.flatMap(value => (value.match(/(?:[^",]|"(?:[^"\\]|\\.)*")+/g) || []).map(entry => {
    const bracketed = /<([^<>]+)>\s*$/.exec(entry);
    return String(bracketed ? bracketed[1] : entry).trim().toLowerCase();
  }));
}

function ddCenterGmailParts_(part) {
  return part.parts?.length && !part.filename ? part.parts.flatMap(ddCenterGmailParts_) : [part];
}

function ddCenterGmailPartBytes_(message, part) {
  const body = part.body || {};
  const data = body.attachmentId ? Gmail.Users.Messages.Attachments.get('me', message.id, body.attachmentId).data : body.data;
  return data ? Utilities.base64DecodeWebSafe(data) : [];
}

function ddCenterGmailMatches_(reference, label) {
  const listed = Gmail.Users.Messages.list('me', { labelIds: [label], q: '"' + reference + '"', maxResults: 20 });
  if (listed.nextPageToken) return { ambiguous: true, ids: (listed.messages || []).map(message => message.id) };
  const matches = [];
  for (const result of listed.messages || []) {
    const message = Gmail.Users.Messages.get('me', result.id, { format: 'full' });
    if (!message.labelIds?.includes(label) || !message.payload) continue;
    const parts = ddCenterGmailParts_(message.payload);
    const content = { text: [], html: [] };
    for (const part of parts) {
      if (part.filename || !['text/plain', 'text/html'].includes(part.mimeType) ||
          ddCenterGmailHeaders_(part, 'content-disposition').some(value => /^attachment\b/i.test(value))) continue;
      const type = part.mimeType === 'text/plain' ? 'text' : 'html';
      content[type].push(Utilities.newBlob(ddCenterGmailPartBytes_(message, part)).getDataAsString('UTF-8'));
    }
    if ([...content.text, ...content.html].some(value =>
      value.replace(/<[^>]*>/g, '').replace(/&nbsp;|\u00a0/g, ' ')
        .includes('Report Center reference: ' + reference))) matches.push({ message, parts, content });
  }
  if (matches.length > 1) return { ambiguous: true, ids: matches.map(match => match.message.id) };
  return { match: matches[0] };
}

function ddCenterGmailAudit_(match) {
  const headers = name => ddCenterGmailHeaders_(match.message.payload, name);
  const fields = { gmailMessageId: match.message.id, from: ddCenterGmailAddresses_(headers('from')),
    to: ddCenterGmailAddresses_(headers('to')), cc: ddCenterGmailAddresses_(headers('cc')),
    bcc: ddCenterGmailAddresses_(headers('bcc')), sentSubject: headers('subject').join(' '),
    sentDate: headers('date').join(' ') };
  const content = { text: match.content.text.join('\n\n'), html: match.content.html.join('\n\n') };
  // A Sheets cell cannot store an unbounded Gmail message. Keep full normal-size content and flag truncation.
  let budget = 38000 - JSON.stringify(fields).length;
  const shortened = field => {
    let value = field;
    while (JSON.stringify(value).length > Math.max(budget, 2)) value = value.slice(0, Math.floor(value.length / 2));
    budget -= JSON.stringify(value).length;
    return value;
  };
  const sentText = shortened(content.text);
  const sentHtml = shortened(content.html);
  return { ...fields, sentText, sentHtml, contentTruncated: sentText !== content.text || sentHtml !== content.html,
    sentContentSha256: ddCenterHash_(JSON.stringify(content)) };
}

function ddCenterGmailAttachment_(context, approved, match, evidence) {
  const allowed = address => {
    try { ddCenterEmail_(address, context.domains); return true; }
    catch (error) { return false; }
  };
  const same = (left, right) => JSON.stringify([...left].sort()) === JSON.stringify([...right].sort());
  const routing = approved.routing;
  const correctRouting = routing ? same(evidence.to, routing.to) && same(evidence.cc, routing.cc) &&
    (!evidence.bcc.length || same(evidence.bcc, routing.bcc)) :
    evidence.to.length === 1 && evidence.to[0] === approved.recipient && !evidence.bcc.length && evidence.cc.every(allowed);
  if (evidence.from.length !== 1 || evidence.from[0] !== context.operator || !correctRouting) {
    return { issue: 'Sender, To, Cc or Bcc differs from the approved distribution rules.' };
  }
  const files = match.parts.filter(part => {
    const disposition = ddCenterGmailHeaders_(part, 'content-disposition');
    const signatureImage = /^image\//i.test(part.mimeType || '') &&
      ddCenterGmailHeaders_(part, 'content-id').length && !disposition.some(value => /^attachment\b/i.test(value));
    return !signatureImage && (part.filename || part.mimeType === 'application/pdf' ||
      disposition.some(value => /^attachment\b/i.test(value)));
  });
  if (files.length !== 1 || files[0].mimeType !== 'application/pdf' || Number(files[0].body?.size) > 25 * 1024 * 1024) {
    return { issue: 'Gmail Sent does not contain exactly one approved PDF attachment.' };
  }
  const bytes = ddCenterGmailPartBytes_(match.message, files[0]);
  if (!bytes.length || bytes.length > 25 * 1024 * 1024 || ddCenterHash_(bytes) !== approved.hash) {
    return { issue: 'The PDF in Gmail Sent does not match the approved PDF.' };
  }
  return { blob: Utilities.newBlob(bytes, 'application/pdf', approved.name) };
}

function ddCenterListGmailDrafts_() {
  const drafts = [];
  let pageToken;
  for (let page = 0; page < 2; page++) {
    const response = Gmail.Users.Drafts.list('me', { maxResults: 100, ...(pageToken ? { pageToken } : {}) });
    drafts.push(...(response.drafts || []));
    pageToken = response.nextPageToken;
    if (!pageToken) break;
  }
  return { drafts, complete: !pageToken };
}

function ddCenterInspectGmail_(context, entry, getDrafts) {
  const { approved, detail, row } = entry;
  const found = ddCenterGmailMatches_(approved.gmailReference, 'SENT');
  if (found.ambiguous) return { issue: 'Multiple Gmail Sent messages match this reference.', sentMessageIds: found.ids };
  if (found.match) {
    if (approved.routing && detail.gmailMessageId && detail.gmailMessageId !== found.match.message.id) {
      return { issue: 'The message in Gmail Sent differs from the message accepted by Gmail.' };
    }
    const audit = ddCenterGmailAudit_(found.match);
    return { audit, ...ddCenterGmailAttachment_(context, approved, found.match, audit) };
  }
  if (approved.routing) {
    if (Date.now() - Date.parse(row[0]) < 120000 && row[5] !== 'Gmail verification required') return {};
    return { issue: 'No matching message in Gmail Sent yet. Verify again before taking further action.' };
  }
  const { drafts, complete } = getDrafts();
  if (detail.gmailDraftId && drafts.some(draft => draft.id === detail.gmailDraftId)) {
    return { draftId: detail.gmailDraftId };
  }
  if (!detail.gmailDraftId) {
    const foundDraft = ddCenterGmailMatches_(approved.gmailReference, 'DRAFT');
    if (foundDraft.ambiguous) return { issue: 'Multiple Gmail drafts match this reference.' };
    const draft = drafts.find(item => item.message?.id === foundDraft.match?.message.id);
    if (draft) return { draftId: draft.id };
  }
  // During draft creation the reservation may exist before Gmail returns an ID.
  if (row[5] === 'Gmail draft pending' && Date.now() - Date.parse(row[0]) < 120000) return {};
  return { issue: complete ? 'No matching message in Gmail Sent. The draft may be deleted, scheduled, or missing its reference.' :
    'Gmail draft search was incomplete. Check Drafts, Scheduled and Sent using the reference.' };
}

function ddCenterApprovedGmail_(entry) {
  const { approved, row, fingerprint } = entry || {};
  return Boolean(approved && /^RC[0-9a-f]{32}$/.test(approved.gmailReference) &&
    approved.scope === row[2] && approved.month === row[3] && approved.revision === Number(row[4]) &&
    ddCenterEventMode_(row) === 'PRODUCTION' && fingerprint === ddCenterHash_(JSON.stringify(approved)));
}

function ddCenterGmailRevisionIssue_(context, approved) {
  try {
    const { customer, state } = ddCenterResolve_(context, approved.scope, approved.month, approved.deckId);
    if (state.revision !== approved.revision || !Array.isArray(state.reviewQuality?.blocks) ||
        state.reviewQuality.blocks.length || ddCenterRecipient_({ ...context, mode: 'PRODUCTION' }, customer) !== approved.recipient) {
      return 'The approved revision, billing eligibility or Sales PIC changed after approval.';
    }
    ddCenterCheckSlideSource_(approved.scope, approved.month, approved.deckId, state, approved.slideSourceKey);
  } catch (error) {
    return 'The approved revision or Slides could not be verified after sending.';
  }
  return '';
}

function ddCenterSaveGmailCheck_(context, attempt, checked, expected) {
  return ddWithLock_(() => {
    const log = ddCenterEvents_(context, true);
    const entry = ddCenterGmailAttempts_(log.rows).get(attempt);
    if (!entry || !ddCenterApprovedGmail_(entry)) throw new Error('The original Gmail approval is unavailable.');
    const { approved, row, detail } = entry;
    if (!ddCenterPendingGmail_(row[5])) return { verified: row[5] === 'Confirmed sent', archive: detail.archive };
    if (!checked.audit && row[5] === 'Gmail draft' &&
        detail.gmailDraftId && !expected.detail.gmailDraftId) return { verified: false };
    const base = { gmailReference: approved.gmailReference, attachment: approved.name,
      ...(approved.routing ? { direct: true, ...(detail.gmailMessageId ? { gmailMessageId: detail.gmailMessageId } : {}) } : {}),
      ...(checked.draftId || detail.gmailDraftId ? { gmailDraftId: checked.draftId || detail.gmailDraftId } : {}) };
    const issue = checked.issue || (checked.audit ? ddCenterGmailRevisionIssue_(context, approved) : '');
    if (issue) {
      const outcome = { ...base, gmailIssue: issue, ...(checked.audit || {}),
        ...(checked.sentMessageIds ? { sentMessageIds: checked.sentMessageIds } : {}) };
      if (row[5] !== 'Gmail verification required' || JSON.stringify(detail) !== JSON.stringify({ ...outcome, mode: 'PRODUCTION' })) {
        ddCenterAppend_(log, context, attempt, approved, row[7], 'Gmail verification required', outcome);
      }
      return { verified: false, issue };
    }
    if (checked.draftId) {
      if (row[5] !== 'Gmail draft' || detail.gmailDraftId !== checked.draftId) {
        ddCenterAppend_(log, context, attempt, approved, row[7], 'Gmail draft', base);
      }
      return { verified: false };
    }
    if (!checked.audit || !checked.blob) return { verified: false };
    const audit = { ...base, ...checked.audit };
    ddCenterAppend_(log, context, attempt, approved, row[7], 'Confirmed sent', { ...audit, archive: { status: 'pending' } });
    const archive = ddCenterRecordArchive_(context, attempt, approved, checked.blob);
    ddCenterAppend_(log, context, attempt, approved, row[7], 'Confirmed sent', { ...audit, archive });
    return { verified: true, archive };
  });
}

function ddCenterGmailLease_(context, manual) {
  return ddWithLock_(() => {
    const state = JSON.parse(context.props.getProperty('DD_CENTER_GMAIL_RECONCILE') || '{}');
    const now = Date.now();
    if (state.until > now || (!manual && state.last > now - 60000)) return null;
    const lease = Utilities.getUuid();
    context.props.setProperty('DD_CENTER_GMAIL_RECONCILE', JSON.stringify({
      ...state, lease, until: now + 360000, ...(manual ? {} : { last: now }),
    }));
    return { lease, cursor: state.cursor };
  });
}

function ddCenterReconcileGmail_(context, attempt) {
  if (typeof Gmail === 'undefined' && !attempt) return { checked: 0 };
  const entries = ddCenterGmailAttempts_(ddCenterEvents_(context, false).rows);
  let pending = [...entries].filter(([, entry]) => ddCenterPendingGmail_(entry.row[5]));
  if (attempt) {
    const entry = entries.get(attempt);
    if (!ddCenterApprovedGmail_(entry)) throw new Error('The original Gmail approval is unavailable.');
    if (entry.row[5] === 'Confirmed sent') return { verified: true, archive: entry.detail.archive };
    pending = pending.filter(([id]) => id === attempt);
    if (!pending.length) throw new Error('This Gmail attempt is no longer pending verification.');
  }
  if (!pending.length) return { checked: 0 };
  const lease = ddCenterGmailLease_(context, Boolean(attempt));
  if (!lease) return { checked: 0, busy: true };
  let cursor = lease.cursor;
  let checked = 0;
  let result = { verified: false };
  try {
    ddCenterRequireGmail_(context);
    const index = !attempt ? pending.findIndex(([id]) => id === cursor) : -1;
    if (index >= 0) pending = [...pending.slice(index + 1), ...pending.slice(0, index + 1)];
    let drafts;
    for (const [id, entry] of pending.slice(0, 6)) {
      if (!attempt) cursor = id;
      if (!ddCenterApprovedGmail_(entry)) continue;
      let outcome;
      try {
        outcome = ddCenterInspectGmail_(context, entry, () => drafts || (drafts = ddCenterListGmailDrafts_()));
      } catch (error) {
        outcome = { issue: 'Gmail verification could not complete. Retry verification from Activity.' };
      }
      result = ddCenterSaveGmailCheck_(context, id, outcome, entry);
      checked++;
    }
    return attempt ? result : { checked };
  } finally {
    ddWithLock_(() => {
      const state = JSON.parse(context.props.getProperty('DD_CENTER_GMAIL_RECONCILE') || '{}');
      if (state.lease === lease.lease) context.props.setProperty('DD_CENTER_GMAIL_RECONCILE',
        JSON.stringify({ last: state.last, cursor, until: 0 }));
    });
  }
}

function verifyReportCenterGmailDelivery(attempt) {
  const context = ddCenterAccess_();
  if (typeof attempt !== 'string' || !/^[\w-]{36}$/.test(attempt)) throw new Error('Invalid Gmail attempt.');
  return ddCenterReconcileGmail_(context, attempt);
}

function reconcileReportCenterGmail() {
  return ddCenterReconcileGmail_(ddCenterAccess_());
}

function installReportCenterGmailReconciliation() {
  const context = ddCenterAccess_();
  ddCenterRequireGmail_(context);
  return ddWithLock_(() => {
    const handler = 'reconcileReportCenterGmailScheduled_';
    const existing = ScriptApp.getProjectTriggers().filter(trigger => trigger.getHandlerFunction() === handler);
    if (existing.length) return { installed: true };
    ScriptApp.newTrigger(handler).timeBased().everyMinutes(15).create();
    return { installed: true };
  });
}

function reconcileReportCenterGmailScheduled_() {
  const props = PropertiesService.getScriptProperties();
  const operator = (props.getProperty('DD_CENTER_OPERATOR_EMAIL') || '').trim().toLowerCase();
  if (!operator || Session.getEffectiveUser().getEmail().trim().toLowerCase() !== operator) {
    throw new Error('Gmail reconciliation must run as the configured operator.');
  }
  return ddCenterReconcileGmail_(ddCenterContext_(props, operator));
}
