const { SlashCommandBuilder } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('playerlisttest')
    .setDescription('Request and display the current player list for a Rust server'),

  async execute(interaction, client) {
    const server_id = '7798183';

    try {
      const server = await client.functions.get_server(client, server_id);
      console.log('[DEBUG] get_server returned:', server);
      if (!server || !server.identifier) {
        return interaction.reply({
          content: '❌ Server not found or not initialized.',
          ephemeral: true
        });
      }

      await client.rce.servers.command(server.identifier, 'global.playerlist');

      await interaction.reply({
        content: `📡 Player list requested for \`${server.identifier}\`. Check the logs for results.`,
        ephemeral: true
      });
    } catch (err) {
      console.error('[playerlist slash command error]', err.message);
      await interaction.reply({
        content: `❌ Failed to request player list: ${err.message}`,
        ephemeral: true
      });
    }
  }
};