# Discord Ready-Check Bot

A Dota 2–style ready-check bot for Discord. Run `/ready-check` and players react with ✅ or ❌; after the timer ends, the bot posts who is Ready, Not Ready, or didn't respond.

## Setup

### 1. Create a Discord application

1. Open the [Discord Developer Portal](https://discord.com/developers/applications) and create an application.
2. Under **Bot**, create a bot and copy the token.
3. Enable these **Privileged Gateway Intents** if prompted (reactions work with server members intent when scanning a role):
   - Server Members Intent (needed for accurate “No response” when pinging a role)
4. Under **OAuth2 → URL Generator**, select scopes `bot` and `applications.commands`, and permissions:
   - Send Messages
   - Embed Links
   - Add Reactions
   - Read Message History
   - Mention Everyone (only if you want role pings to work freely)
5. Invite the bot with the generated URL.

### 2. Configure the project

```bash
npm install
cp .env.example .env
```

Fill in `.env`:

| Variable       | Required | Description                                      |
|----------------|----------|--------------------------------------------------|
| `CLIENT_TOKEN` | yes      | Bot token                                        |
| `CLIENT_ID`    | yes      | Application ID                                   |
| `GUILD_ID`     | no       | Guild ID for instant command deploy while testing |

### 3. Register slash commands

```bash
npm run deploy-commands
```

With `GUILD_ID` set, commands appear in that server immediately. Without it, global registration can take up to about an hour.

### 4. Run the bot

```bash
# development (reload on change)
npm run dev

# production
npm run build
npm start
```

## Usage

```
/ready-check [duration] [role]
```

| Option     | Type    | Default | Description                          |
|------------|---------|---------|--------------------------------------|
| `duration` | integer | 30      | Timer in seconds (10–300)            |
| `role`     | role    | —       | Role to ping; used for “No response” |

Players react ✅ for Ready or ❌ for Not Ready. Switching reactions updates their status. When the timer ends, a results embed lists Ready, Not Ready, and No response (role members who never reacted, if a role was provided).

Only one ready-check can run per channel at a time.
