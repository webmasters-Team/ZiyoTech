const recordDay = (value) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(value)) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

const contactIdentity = (record, conversationsById) => {
  const linked = record.conversation_id
    ? conversationsById.get(`${record.business_id}:${record.conversation_id}`)
    : null;
  const identity = linked?.customer_identifier || record.customer_identifier || record.phone;
  return typeof identity === 'string' && identity.trim()
    ? `${record.business_id}:${identity.trim().toLowerCase()}`
    : null;
};

export function calculateUniqueContactCounts(conversations, leads, fromDay, toDay) {
  const conversationsById = new Map(conversations.map((conversation) => [
    `${conversation.business_id}:${conversation.id}`,
    conversation,
  ]));
  const records = [...conversations, ...leads];
  const firstSeen = new Map();
  const active = new Set();

  for (const record of records) {
    const day = recordDay(record.created_at);
    const identity = contactIdentity(record, conversationsById);
    if (!day || !identity) continue;
    if (day >= fromDay && day <= toDay) active.add(identity);
    if (!firstSeen.has(identity) || day < firstSeen.get(identity)) firstSeen.set(identity, day);
  }

  let newlyAcquired = 0;
  for (const day of firstSeen.values()) if (day >= fromDay && day <= toDay) newlyAcquired += 1;
  return { activeContacts: active.size, newlyAcquired };
}

export function classifyConversationHandling(conversations) {
  let humanTakeover = 0;
  let aiEnabled = 0;
  let other = 0;
  for (const conversation of conversations) {
    if (conversation.status === 'human_takeover') humanTakeover += 1;
    else if (conversation.ai_enabled === true || conversation.ai_enabled === 1) aiEnabled += 1;
    else other += 1;
  }
  return { humanTakeover, aiEnabled, other, total: conversations.length };
}

export function calculatePercentChange(current, previous) {
  if (!Number.isFinite(current) || !Number.isFinite(previous) || previous <= 0) return null;
  return Math.round((current - previous) / previous * 100);
}

export function countCalendarDays(fromDay, toDay) {
  const dayPattern = /^\d{4}-\d{2}-\d{2}$/;
  if (!dayPattern.test(fromDay) || !dayPattern.test(toDay) || fromDay > toDay) return null;
  const from = new Date(`${fromDay}T00:00:00Z`);
  const to = new Date(`${toDay}T00:00:00Z`);
  return Math.floor((to.getTime() - from.getTime()) / 86_400_000) + 1;
}
