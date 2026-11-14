// BETA ONLINE Phase I: the social calls (server/supabase/migrations/20261029120000_social.sql), for one character.
// Every call names the character it acts for; the server checks it is the signed-in account's own.
export function socialApi(client, charId) {
  const rpc = (fn, args = {}) => client.rpc(fn, { p_char: charId(), ...args });
  return {
    state: (zone) => rpc('social_state', { p_zone: zone ?? null }),
    answer: (invite, accept) => rpc('invite_answer', { p_invite: invite, p_accept: !!accept }),
    cancel: (invite) => rpc('invite_cancel', { p_invite: invite }),
    partyCreate: () => rpc('party_create'),
    partyInvite: (name) => rpc('party_invite', { p_name: name }),
    partyLeave: () => rpc('party_leave'),
    partyKick: (name) => rpc('party_kick', { p_name: name }),
    partyPromote: (name) => rpc('party_promote', { p_name: name }),
    partyDisband: () => rpc('party_disband'),
    guildCreate: (name, emblem) => rpc('guild_create', { p_name: name, p_emblem: emblem ?? null }),
    guildEmblem: (emblem) => rpc('set_guild_emblem', { p_emblem: emblem }),
    guildInvite: (name) => rpc('guild_invite', { p_name: name }),
    guildLeave: () => rpc('guild_leave'),
    guildKick: (name) => rpc('guild_kick', { p_name: name }),
    guildRank: (name, rank) => rpc('guild_set_rank', { p_name: name, p_rank: rank }),
    guildLeader: (name) => rpc('guild_promote_leader', { p_name: name }),
    guildDisband: () => rpc('guild_disband'),
    guildFaces: (ids) => client.rpc('guild_faces', { p_ids: ids }),
    friendAdd: (name) => rpc('friend_add', { p_name: name }),
    friendRemove: (name) => rpc('friend_remove', { p_name: name }),
  };
}
