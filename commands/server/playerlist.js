const { SlashCommandBuilder } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('playerlist')
    .setDescription('Lists all players currently online on the server'),

  async execute(interaction, client) {
    // Get the server object based on the Discord guild
    const server_identifier = await client.functions.get_server(client, interaction.guildId);

    const [rows] = await client.database_connection.execute(
      `SELECT display_name FROM players WHERE online = 1 AND server = ?`,
      [server_identifier.serverId[0]]
    );

    if (!rows.length) {
      await interaction.reply('No players are currently online.');
    } else {
      const playerList = rows.map(row => row.display_name).join('\n');
      await interaction.reply(`**Online Players (${rows.length}):**\n${playerList}`);
    }
  },
};