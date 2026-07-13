import {
  Role,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
} from 'discord.js';
import type { Command } from '../types.js';
import { hasActiveReadyCheck, startReadyCheck } from '../readyCheck/session.js';

const DEFAULT_DURATION = 30;
const MIN_DURATION = 10;
const MAX_DURATION = 300;

export const readyCheckCommand: Command = {
  data: new SlashCommandBuilder()
    .setName('ready-check')
    .setDescription('Start a Dota 2–style ready check')
    .addIntegerOption((option) =>
      option
        .setName('duration')
        .setDescription(`Timer in seconds (${MIN_DURATION}–${MAX_DURATION}, default ${DEFAULT_DURATION})`)
        .setMinValue(MIN_DURATION)
        .setMaxValue(MAX_DURATION),
    )
    .addRoleOption((option) =>
      option.setName('role').setDescription('Role to ping; also used for the No response list'),
    ),

  async execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.inGuild() || !interaction.channel || !interaction.channel.isTextBased()) {
      await interaction.reply({
        content: 'Ready checks can only be used in a server text channel.',
        ephemeral: true,
      });
      return;
    }

    const channelId = interaction.channelId;
    if (hasActiveReadyCheck(channelId)) {
      await interaction.reply({
        content: 'A ready check is already running in this channel. Wait for it to finish.',
        ephemeral: true,
      });
      return;
    }

    const duration = interaction.options.getInteger('duration') ?? DEFAULT_DURATION;
    const roleOption = interaction.options.getRole('role');
    let role: Role | null = null;
    if (roleOption instanceof Role) {
      role = roleOption;
    } else if (roleOption && interaction.guild) {
      role = await interaction.guild.roles.fetch(roleOption.id);
    }

    await startReadyCheck({
      interaction,
      durationSeconds: duration,
      role,
    });
  },
};
