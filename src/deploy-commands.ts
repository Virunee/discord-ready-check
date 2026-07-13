import { REST, Routes } from 'discord.js';
import 'dotenv/config';
import { readyCheckCommand } from './commands/ready-check.js';

const token = process.env.CLIENT_TOKEN;
const clientId = process.env.CLIENT_ID;
const guildId = process.env.GUILD_ID;

if (!token || !clientId) {
  console.error('Missing CLIENT_TOKEN or CLIENT_ID in environment (.env)');
  process.exit(1);
}

const body = [readyCheckCommand.data.toJSON()];

const rest = new REST({ version: '10' }).setToken(token);

async function main() {
  if (guildId) {
    await rest.put(Routes.applicationGuildCommands(clientId!, guildId), { body });
    console.log(`Registered ${body.length} guild command(s) for guild ${guildId}`);
  } else {
    await rest.put(Routes.applicationCommands(clientId!), { body });
    console.log(`Registered ${body.length} global command(s)`);
  }
}

main().catch((error) => {
  console.error('Failed to deploy commands:', error);
  process.exit(1);
});
