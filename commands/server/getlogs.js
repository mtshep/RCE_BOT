const { SlashCommandBuilder } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('getlogs')
    .setDescription('Fetch current GPortal logs for a server')
    .addStringOption(option =>
      option.setName('server_id')
        .setDescription('The server identifier')
        .setRequired(true)
    ),

  async execute(interaction, client) {
    const server_id = interaction.options.getString('server_id');

    try {
      const logs = client.serverLogs?.get(server_id) || [];

      if (!logs || logs.length === 0) {
        await interaction.reply({
          content: `❌ No logs found for server \`${server_id}\`.`,
          ephemeral: true,
        });
        return;
      }

      const formatted = logs.slice(-5).map(l => `• ${l}`).join('\n').slice(0, 1900);

      await interaction.reply({
        content: `📜 Logs for \`${server_id}\`:\n\`\`\`\n${formatted}\n\`\`\``,
        ephemeral: true,
      });
    } catch (err) {
      console.error(`[GETLOGS ERROR]`, err);
      await interaction.reply({
        content: `❌ Failed to fetch logs: ${err.message}`,
        ephemeral: true,
      });
    }
  }
};