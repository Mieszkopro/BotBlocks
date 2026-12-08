export function repliesFor(blocks, message) {
  const ordered = [...(Array.isArray(blocks) ? blocks : [])]
    .filter((block) => block && (block.kind === 'trigger' || block.kind === 'reply') && typeof block.value === 'string')
    .sort((a, b) => Number(a.id) - Number(b.id));
  const triggers = ordered.filter((block) => block.kind === 'trigger');
  const replies = ordered.filter((block) => block.kind === 'reply');

  for (const trigger of triggers) {
    if (message.content !== trigger.value) continue;
    const triggerIndex = ordered.indexOf(trigger);
    const followingReply = ordered.slice(triggerIndex + 1).find((block) => block.kind === 'reply');
    const reply = followingReply ?? replies[0];
    if (reply) return reply.value;
  }
  return null;
}
