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
  const rest = ordered.slice(index + 1);
  const nextTrigger = rest.findIndex((block) => block.kind === 'trigger');
  return nextTrigger < 0 ? rest : rest.slice(0, nextTrigger);
}

function interpolate(value, message) {
  return String(value)
    .replaceAll('{user}', message.author.toString())
    .replaceAll('{username}', message.author.username)
    .replaceAll('{server}', message.guild?.name ?? '')
    .replaceAll('{channel}', message.channel?.name ?? '')
    .replaceAll('{user_id}', message.author.id)
    .replaceAll('{server_id}', message.guild?.id ?? '')
    .replaceAll('{member_count}', String(message.guild?.memberCount ?? ''));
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
    } else if (['timeout_member', 'kick_member', 'ban_member'].includes(block.kind)) {
      // Moderation actions are always administrator-only, even if the builder forgot to add a condition block.
      if (!message.member?.permissions?.has('Administrator') || !message.member?.moderatable && block.kind === 'timeout_member') continue;
      if (block.kind === 'timeout_member' && message.member?.moderatable) {
        const minutes = Math.max(1, Math.min(40320, Number(value) || 10));
        await message.member.timeout(minutes * 60 * 1000, 'BotBlocks moderation command').catch(() => null);
      } else if (block.kind === 'kick_member' && message.member?.kickable) {
        await message.member.kick(value.slice(0, 512) || 'BotBlocks command').catch(() => null);
      } else if (block.kind === 'ban_member' && message.member?.bannable) {
        await message.member.ban({ reason: value.slice(0, 512) || 'BotBlocks command' }).catch(() => null);
      }
    } else if (block.kind === 'clear_messages') {
      if (message.member?.permissions?.has('Administrator') && message.guild?.members?.me?.permissions?.has('ManageMessages')) {
        const amount = Math.max(1, Math.min(100, Number(value) || 10));
        await target.bulkDelete(amount, true).catch(() => null);
      }
    } else if (block.kind === 'pin_message') {
      if (message.member?.permissions?.has('Administrator') && message.guild?.members?.me?.permissions?.has('ManageMessages')) await message.pin().catch(() => null);
    } else if (block.kind === 'unpin_message') {
      if (message.member?.permissions?.has('Administrator') && message.guild?.members?.me?.permissions?.has('ManageMessages')) await message.unpin().catch(() => null);
    } else if (block.kind === 'set_nickname') {
      if (message.member?.permissions?.has('Administrator') && message.member?.manageable) await message.member.setNickname(value.slice(0, 32) || null).catch(() => null);
    }
  }
  return true;
}
