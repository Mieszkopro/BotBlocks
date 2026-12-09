export function normalizeBlocks(blocks) {
  return (Array.isArray(blocks) ? blocks : []).filter((block) =>
    block && typeof block.kind === 'string' && typeof block.value === 'string'
  );
}

export function matchesCondition(expression, message) {
  const [operator, ...rest] = String(expression ?? '').split(':');
  const expected = rest.join(':').trim();
  const content = String(message?.content ?? '');
  switch (operator.trim().toLowerCase()) {
    case 'contains': return content.toLowerCase().includes(expected.toLowerCase());
    case 'starts': return content.toLowerCase().startsWith(expected.toLowerCase());
    case 'equals': return content === expected;
    case 'has-role': return Boolean(message?.member?.roles?.cache?.some((role) => role.name === expected || role.id === expected));
    case 'is-admin': return Boolean(message?.member?.permissions?.has('Administrator'));
    default: return false;
  }
}

export function commandBlocks(blocks, content) {
  const ordered = normalizeBlocks(blocks);
  const index = ordered.findIndex((block) => block.kind === 'trigger' && block.value === content);
  if (index < 0) return [];
  return ordered.slice(index + 1).takeWhile
    ? ordered.slice(index + 1).takeWhile((block) => block.kind !== 'trigger')
    : ordered.slice(index + 1).filter((block) => block.kind !== 'trigger').slice(0, ordered.slice(index + 1).findIndex((block) => block.kind === 'trigger') < 0 ? undefined : ordered.slice(index + 1).findIndex((block) => block.kind === 'trigger'));
}

function interpolate(value, message) {
  return String(value)
    .replaceAll('{user}', message.author.toString())
    .replaceAll('{username}', message.author.username)
    .replaceAll('{server}', message.guild?.name ?? '')
    .replaceAll('{channel}', message.channel?.name ?? '');
}

async function resolveChannel(guild, value) {
  const raw = value.trim().replace(/^#/, '');
  if (!raw) return null;
  const byId = await guild.channels.fetch(raw).catch(() => null);
  if (byId?.isTextBased()) return byId;
  return guild.channels.cache.find((channel) => channel.name === raw && channel.isTextBased()) ?? null;
}

async function resolveRole(guild, value) {
  const raw = value.trim().replace(/^@/, '');
  if (!raw) return null;
  const byId = await guild.roles.fetch(raw).catch(() => null);
  return byId ?? guild.roles.cache.find((role) => role.name === raw) ?? null;
}

export async function executeCommand(blocks, message) {
  const actions = commandBlocks(blocks, message.content);
  if (!actions.length) return false;
  let target = message.channel;

  for (const block of actions) {
    const value = block.value.trim();
    if (block.kind === 'condition' && !matchesCondition(value, message)) return true;
    if (block.kind === 'channel') {
      const channel = await resolveChannel(message.guild, value);
      if (channel) target = channel;
    } else if (block.kind === 'delay') {
      const seconds = Math.max(0, Math.min(60, Number(value) || 0));
      if (seconds) await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
    } else if (block.kind === 'reply') {
      if (value) await target.send({ content: interpolate(value, message).slice(0, 2000), allowedMentions: { parse: [] } });
    } else if (block.kind === 'random_reply') {
      const choices = value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
      if (choices.length) {
        const chosen = choices[Math.floor(Math.random() * choices.length)];
        await target.send({ content: interpolate(chosen, message).slice(0, 2000), allowedMentions: { parse: [] } });
      }
    } else if (block.kind === 'reaction') {
      if (value) await message.react(value).catch(() => null);
    } else if (block.kind === 'add_role' || block.kind === 'remove_role') {
      const role = await resolveRole(message.guild, value);
      if (role && message.member?.manageable) {
        if (block.kind === 'add_role') await message.member.roles.add(role).catch(() => null);
        else await message.member.roles.remove(role).catch(() => null);
      }
    } else if (block.kind === 'delete_message') {
      await message.delete().catch(() => null);
    } else if (block.kind === 'dm') {
      if (value) await message.author.send({ content: interpolate(value, message).slice(0, 2000), allowedMentions: { parse: [] } }).catch(() => null);
    }
  }
  return true;
}
