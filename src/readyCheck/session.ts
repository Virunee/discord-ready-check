import {
  Collection,
  EmbedBuilder,
  type ChatInputCommandInteraction,
  type Message,
  type Role,
  type Snowflake,
} from 'discord.js';

export const READY_EMOJI = '✅';
export const NOT_READY_EMOJI = '❌';

type Status = 'ready' | 'not_ready';

const activeChannels = new Set<Snowflake>();

export function hasActiveReadyCheck(channelId: Snowflake): boolean {
  return activeChannels.has(channelId);
}

function formatMentions(ids: Snowflake[]): string {
  if (ids.length === 0) return '_None_';
  return ids.map((id) => `<@${id}>`).join('\n');
}

function buildStartEmbed(
  starterId: Snowflake,
  durationSeconds: number,
  role: Role | null,
): EmbedBuilder {
  const endsAt = Math.floor(Date.now() / 1000) + durationSeconds;
  const embed = new EmbedBuilder()
    .setColor(0xe3a812)
    .setTitle('Ready Check')
    .setDescription(
      [
        `Started by <@${starterId}>`,
        '',
        `React with ${READY_EMOJI} **Ready** or ${NOT_READY_EMOJI} **Not Ready**.`,
        `Ends <t:${endsAt}:R> (${durationSeconds}s).`,
      ].join('\n'),
    )
    .setTimestamp();

  if (role) {
    embed.addFields({ name: 'Pinged', value: role.toString(), inline: true });
  }

  return embed;
}

function buildEndedEmbed(starterId: Snowflake): EmbedBuilder {
  return new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle('Ready Check — Ended')
    .setDescription(`Started by <@${starterId}>\n\nThis ready check has finished. See the results below.`)
    .setTimestamp();
}

function buildResultsEmbed(
  readyIds: Snowflake[],
  notReadyIds: Snowflake[],
  noResponseIds: Snowflake[],
  includeNoResponse: boolean,
): EmbedBuilder {
  const allSet = includeNoResponse
    ? readyIds.length > 0 && notReadyIds.length === 0 && noResponseIds.length === 0
    : readyIds.length > 0 && notReadyIds.length === 0;

  const embed = new EmbedBuilder()
    .setColor(allSet ? 0x57f287 : 0xed4245)
    .setTitle(allSet ? 'Ready Check — All Ready' : 'Ready Check — Results')
    .addFields(
      { name: `${READY_EMOJI} Ready (${readyIds.length})`, value: formatMentions(readyIds), inline: true },
      {
        name: `${NOT_READY_EMOJI} Not Ready (${notReadyIds.length})`,
        value: formatMentions(notReadyIds),
        inline: true,
      },
    )
    .setTimestamp();

  if (includeNoResponse) {
    embed.addFields({
      name: `No Response (${noResponseIds.length})`,
      value: formatMentions(noResponseIds),
      inline: true,
    });
  } else {
    embed.setFooter({
      text: 'No response list requires a role option (members who never reacted).',
    });
  }

  return embed;
}

async function collectFinalStatuses(message: Message): Promise<Map<Snowflake, Status>> {
  const statuses = new Map<Snowflake, Status>();

  const readyReaction = message.reactions.cache.get(READY_EMOJI);
  const notReadyReaction = message.reactions.cache.get(NOT_READY_EMOJI);

  if (readyReaction) {
    const users = await readyReaction.users.fetch();
    for (const [id, user] of users) {
      if (!user.bot) statuses.set(id, 'ready');
    }
  }

  if (notReadyReaction) {
    const users = await notReadyReaction.users.fetch();
    for (const [id, user] of users) {
      if (!user.bot) {
        // Prefer "not ready" if they somehow have both; live collector keeps XOR
        if (!statuses.has(id)) statuses.set(id, 'not_ready');
      }
    }
  }

  return statuses;
}

export async function startReadyCheck(options: {
  interaction: ChatInputCommandInteraction;
  durationSeconds: number;
  role: Role | null;
}): Promise<void> {
  const { interaction, durationSeconds, role } = options;
  const channelId = interaction.channelId;
  const starterId = interaction.user.id;

  activeChannels.add(channelId);

  try {
    const content = role ? `${role}` : undefined;
    const embed = buildStartEmbed(starterId, durationSeconds, role);

    await interaction.reply({
      content,
      embeds: [embed],
      allowedMentions: role ? { roles: [role.id] } : undefined,
    });

    const message = await interaction.fetchReply();
    if (!('react' in message)) {
      throw new Error('Expected a message reply for reactions');
    }

    await message.react(READY_EMOJI);
    await message.react(NOT_READY_EMOJI);

    const liveStatuses = new Map<Snowflake, Status>();

    const collector = message.createReactionCollector({
      filter: (reaction, user) => {
        if (user.bot) return false;
        const emoji = reaction.emoji.name;
        return emoji === READY_EMOJI || emoji === NOT_READY_EMOJI;
      },
      time: durationSeconds * 1000,
      dispose: true,
    });

    collector.on('collect', async (reaction, user) => {
      const emoji = reaction.emoji.name;
      const next: Status = emoji === READY_EMOJI ? 'ready' : 'not_ready';
      const previous = liveStatuses.get(user.id);

      liveStatuses.set(user.id, next);

      // Keep Ready XOR Not Ready by removing the other reaction
      if (previous && previous !== next) {
        const otherEmoji = next === 'ready' ? NOT_READY_EMOJI : READY_EMOJI;
        const other = message.reactions.cache.get(otherEmoji);
        if (other) {
          try {
            await other.users.remove(user.id);
          } catch {
            // User may have already removed it
          }
        }
      }
    });

    collector.on('remove', (reaction, user) => {
      if (user.bot) return;
      const emoji = reaction.emoji.name;
      const status: Status = emoji === READY_EMOJI ? 'ready' : 'not_ready';
      if (liveStatuses.get(user.id) === status) {
        liveStatuses.delete(user.id);
      }
    });

    await new Promise<void>((resolve) => {
      collector.on('end', () => resolve());
    });

    // Live map wins for conflicts; message fetch covers any missed collect events
    const statuses = await collectFinalStatuses(message);
    for (const [id, status] of liveStatuses) {
      statuses.set(id, status);
    }

    const readyIds: Snowflake[] = [];
    const notReadyIds: Snowflake[] = [];
    for (const [id, status] of statuses) {
      if (status === 'ready') readyIds.push(id);
      else notReadyIds.push(id);
    }

    let noResponseIds: Snowflake[] = [];
    const includeNoResponse = role !== null;

    if (role && interaction.guild) {
      try {
        const members =
          role.members.size > 0
            ? role.members
            : await interaction.guild.members.fetch().then(
                (all) =>
                  new Collection(
                    [...all.filter((m) => m.roles.cache.has(role.id)).entries()],
                  ),
              );

        noResponseIds = members
          .filter((member) => !member.user.bot && !statuses.has(member.id))
          .map((member) => member.id);
      } catch (error) {
        console.warn('Could not resolve role members for No response list:', error);
      }
    }

    await message.edit({
      content: role ? `${role}` : undefined,
      embeds: [buildEndedEmbed(starterId)],
      allowedMentions: role ? { roles: [role.id] } : undefined,
    });

    await interaction.followUp({
      embeds: [buildResultsEmbed(readyIds, notReadyIds, noResponseIds, includeNoResponse)],
    });
  } catch (error) {
    activeChannels.delete(channelId);
    throw error;
  }

  activeChannels.delete(channelId);
}
