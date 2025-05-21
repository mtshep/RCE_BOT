const { SlashCommandBuilder } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('playerlisttest')
    .setDescription('Request and display the current player list for a Rust server'),

  async execute(interaction, client) {
    const serverId = '7798183'; // Or dynamically retrieve based on context

    try {
      await client.rce.servers.command(serverId, 'global.playerlist');
      await interaction.reply({
        content: '📡 Player list requested. Check the logs for results.',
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