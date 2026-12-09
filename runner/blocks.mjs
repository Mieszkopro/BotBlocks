const BLOCK_ALIASES = {"extra_001":"reply","extra_002":"reply","extra_003":"dm","extra_004":"random_reply","extra_005":"reply","extra_006":"reply","extra_007":"reply","extra_008":"reply","extra_009":"reply","extra_010":"dm","extra_011":"condition","extra_012":"condition","extra_013":"condition","extra_014":"condition","extra_015":"condition","extra_016":"delay","extra_017":"delay","extra_018":"delay","extra_019":"delay","extra_020":"delay","extra_021":"channel","extra_022":"channel","extra_023":"channel","extra_024":"channel","extra_025":"channel","extra_026":"reply","extra_027":"clear_messages","extra_028":"clear_messages","extra_029":"clear_messages","extra_030":"clear_messages","extra_031":"add_role","extra_032":"remove_role","extra_033":"add_role","extra_034":"remove_role","extra_035":"add_role","extra_036":"remove_role","extra_037":"add_role","extra_038":"remove_role","extra_039":"add_role","extra_040":"remove_role","extra_041":"timeout_member","extra_042":"timeout_member","extra_043":"timeout_member","extra_044":"timeout_member","extra_045":"kick_member","extra_046":"ban_member","extra_047":"clear_messages","extra_048":"clear_messages","extra_049":"delete_message","extra_050":"set_nickname","extra_051":"reaction","extra_052":"reaction","extra_053":"reaction","extra_054":"reaction","extra_055":"reaction","extra_056":"reaction","extra_057":"reaction","extra_058":"reaction","extra_059":"pin_message","extra_060":"unpin_message","extra_061":"dm","extra_062":"dm","extra_063":"dm","extra_064":"dm","extra_065":"set_nickname","extra_066":"add_role","extra_067":"remove_role","extra_068":"reply","extra_069":"reply","extra_070":"reply","extra_071":"reply","extra_072":"reply","extra_073":"reply","extra_074":"reply","extra_075":"reply","extra_076":"reply","extra_077":"random_reply","extra_078":"reaction","extra_079":"channel","extra_080":"reply","extra_081":"random_reply","extra_082":"random_reply","extra_083":"random_reply","extra_084":"random_reply","extra_085":"random_reply","extra_086":"random_reply","extra_087":"random_reply","extra_088":"reaction","extra_089":"random_reply","extra_090":"random_reply","extra_091":"delay","extra_092":"delay","extra_093":"delay","extra_094":"delay","extra_095":"delay","extra_096":"condition","extra_097":"condition","extra_098":"condition","extra_099":"condition","extra_100":"condition"};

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

export function commandBlocks(blocks, content, message = null) {
  const ordered = normalizeBlocks(blocks);
  const trigger = ordered.find((block) => block.kind === 'trigger' && (block.value === content || String(content).startsWith(block.value + ' ')));
  if (!trigger) return [];
  if (Object.prototype.hasOwnProperty.call(trigger, 'nextId')) {
    const byId = new Map(ordered.map((block) => [block.id, block]));
    const actions = [];
    const seen = new Set([trigger.id]);
    const walk = (startId) => {
      let nextId = startId ?? null;
      while (nextId !== null && !seen.has(nextId)) {
        seen.add(nextId);
        const next = byId.get(nextId);
        if (!next) break;
        actions.push(next);
        if (next.kind === 'condition') {
          if (next.nextTrueId != null || next.nextFalseId != null) {
            walk(message && matchesCondition(next.value, message) ? next.nextTrueId : next.nextFalseId);
            return;
          }
          if (message && !matchesCondition(next.value, message)) return;
        }
        nextId = next.nextId ?? null;
      }
    };
    walk(trigger.nextId ?? null);
    return actions;
  }
  const index = ordered.indexOf(trigger);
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

function botHas(message, permission) {
  return Boolean(message.guild?.members?.me?.permissions?.has(permission));
}

async function explain(message, text) {
  await message.reply({ content: text, allowedMentions: { parse: [] } }).catch(() => null);
}

export async function executeCommand(blocks, message) {
  const actions = commandBlocks(blocks, message.content, message);
  if (!actions.length) return false;
  let target = message.channel;
  const mentionedMember = message.mentions?.members?.first?.() ?? null;

  for (const block of actions) {
    const value = block.value.trim();
    const kind = BLOCK_ALIASES[block.kind] ?? block.kind;
    if (kind === 'condition') continue;
    if (kind === 'channel') {
      const channel = await resolveChannel(message.guild, value);
      if (channel) target = channel;
      else await explain(message, 'Nie znaleziono kanału. Sprawdź nazwę lub ID i uprawnienia bota.');
    } else if (kind === 'delay') {
      const seconds = Math.max(0, Math.min(60, Number(value) || 0));
      if (seconds) await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
    } else if (kind === 'reply') {
      if (value) await target.send({ content: interpolate(value, message).slice(0, 2000), allowedMentions: { parse: [] } });
    } else if (kind === 'random_reply') {
      const choices = value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
      if (choices.length) {
        const chosen = choices[Math.floor(Math.random() * choices.length)];
        await target.send({ content: interpolate(chosen, message).slice(0, 2000), allowedMentions: { parse: [] } });
      }
    } else if (kind === 'reaction') {
      if (value) await message.react(value).catch(() => null);
    } else if (kind === 'add_role' || kind === 'remove_role') {
      const role = await resolveRole(message.guild, value);
      if (role && message.member?.manageable && botHas(message, 'ManageRoles')) {
        if (kind === 'add_role') await message.member.roles.add(role).catch(() => null);
        else await message.member.roles.remove(role).catch(() => null);
      }
    } else if (kind === 'delete_message') {
      if (botHas(message, 'ManageMessages')) await message.delete().catch(() => null);
    } else if (kind === 'mention_user') {
      if (value) await target.send({ content: interpolate(value, message).slice(0, 2000), allowedMentions: { users: [message.author.id] } });
    } else if (kind === 'send_embed') {
      const [title, ...descriptionParts] = value.split('|');
      await target.send({ embeds: [{ title: interpolate(title.trim(), message).slice(0, 256), description: interpolate(descriptionParts.join('|').trim(), message).slice(0, 4000) || ' ' }] });
    } else if (kind === 'create_thread') {
      if (botHas(message, 'CreatePublicThreads')) await message.startThread({ name: value.slice(0, 100) || 'Dyskusja', autoArchiveDuration: 1440 }).catch(() => null);
    } else if (kind === 'lock_channel' || kind === 'unlock_channel') {
      if (message.member?.permissions?.has('Administrator') && botHas(message, 'ManageChannels')) await message.channel.permissionOverwrites.edit(message.guild.roles.everyone, { SendMessages: kind === 'unlock_channel' ? null : false }).catch(() => null);
      else await explain(message, 'Do blokowania kanału potrzebny jest administrator oraz uprawnienie „Zarządzanie kanałami”.');
    } else if (kind === 'server_info') {
      await target.send({ content: interpolate(value, message) + '\\nSerwer: ' + (message.guild?.name ?? 'DM') + '\\nCzłonkowie: ' + (message.guild?.memberCount ?? '—'), allowedMentions: { parse: [] } });
    } else if (kind === 'dm') {
      if (value) await message.author.send({ content: interpolate(value, message).slice(0, 2000), allowedMentions: { parse: [] } }).catch(() => null);
    } else if (['timeout_member', 'kick_member', 'ban_member', 'set_nickname'].includes(kind)) {
      if (!message.member?.permissions?.has('Administrator')) {
        await explain(message, 'Tej akcji może użyć tylko administrator serwera.');
        continue;
      }
      if (!mentionedMember) {
        await explain(message, 'Oznacz osobę, której dotyczy ta akcja, np. !ban @użytkownik.');
        continue;
      }
      if (!mentionedMember.manageable) {
        await explain(message, 'Bot nie może zarządzać tą osobą. Sprawdź hierarchię ról.');
        continue;
      }
      if (kind === 'timeout_member') {
        if (!botHas(message, 'ModerateMembers') || !mentionedMember.moderatable) {
          await explain(message, 'Bot potrzebuje uprawnienia „Moderuj członków”, a wskazana osoba musi być niżej w hierarchii ról.');
          continue;
        }
        const minutes = Math.max(1, Math.min(40320, Number(value) || 10));
        await mentionedMember.timeout(minutes * 60 * 1000, 'BotBlocks moderation command').catch(() => null);
      } else if (kind === 'kick_member') {
        if (!botHas(message, 'KickMembers') || !mentionedMember.kickable) {
          await explain(message, 'Bot potrzebuje uprawnienia „Wyrzucaj członków”, a wskazana osoba musi być niżej w hierarchii ról.');
          continue;
        }
        await mentionedMember.kick(value.slice(0, 512) || 'BotBlocks command').catch(() => null);
      } else if (kind === 'ban_member') {
        if (!botHas(message, 'BanMembers') || !mentionedMember.bannable) {
          await explain(message, 'Bot potrzebuje uprawnienia „Banuj członków”, a wskazana osoba musi być niżej w hierarchii ról.');
          continue;
        }
        await mentionedMember.ban({ reason: value.slice(0, 512) || 'BotBlocks command' }).catch(() => null);
      } else if (kind === 'set_nickname') {
        if (!botHas(message, 'ManageNicknames')) {
          await explain(message, 'Bot potrzebuje uprawnienia „Zarządzanie pseudonimami”.');
          continue;
        }
        await mentionedMember.setNickname(value.slice(0, 32) || null).catch(() => null);
      }
    } else if (kind === 'clear_messages') {
      if (message.member?.permissions?.has('Administrator') && botHas(message, 'ManageMessages')) {
        const amount = Math.max(1, Math.min(100, Number(value) || 10));
        await target.bulkDelete(amount, true).catch(() => null);
      } else {
        await explain(message, 'Do czyszczenia czatu potrzebny jest administrator oraz uprawnienie bota „Zarządzanie wiadomościami”.');
      }
    } else if (kind === 'pin_message' || kind === 'unpin_message') {
      if (message.member?.permissions?.has('Administrator') && botHas(message, 'ManageMessages')) {
        if (kind === 'pin_message') await message.pin().catch(() => null);
        else await message.unpin().catch(() => null);
      }
    }
  }
  return true;
}
