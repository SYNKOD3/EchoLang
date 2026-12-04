import { parseChatJid, sel } from './selectors';

export interface ActiveChat {
  /** Chat jid when a message is visible, otherwise `title:<title>`. */
  key: string;
  title: string;
}

export function getActiveChat(doc: Document = document): ActiveChat | null {
  if (!sel.main(doc)) return null;
  const title = sel.headerTitle(doc) ?? '';
  let jid: string | null = null;
  for (const msg of sel.messages(doc)) {
    jid = parseChatJid(msg.dataset.id);
    if (jid) break;
  }
  const key = jid ?? (title ? `title:${title}` : null);
  return key ? { key, title } : null;
}
