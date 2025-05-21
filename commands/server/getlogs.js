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
      console.log('Available client.rce methods:', Object.keys(client.rce));
      console.log('Available client.rce.servers methods:', Object.keys(client.rce.servers));

      // TEMP: Simulate empty logs for now
      const logs = []; // Replace this with the actual method when known

      if (!logs || logs.length === 0) {
        await interaction.reply({
          content: `❌ No logs found for server \`${server_id}\`.`,
          ephemeral: true,
        });
        return;
      }

      const formatted = logs
        .map(log => `[${log.time || 'unknown'}] ${log.message || JSON.stringify(log)}`)
        .slice(0, 50) // show up to 50 entries
        .join('\n')
        .slice(0, 1900); // respect Discord limit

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