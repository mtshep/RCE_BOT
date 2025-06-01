

const { SlashCommandBuilder } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('playerlocation')
    .setDescription('Get your character’s in-game location via GPortal console'),

  async execute(interaction, client) {
    await interaction.deferReply({ ephemeral: true });

    const [playerRows] = await client.database_connection.query(
      'SELECT * FROM players WHERE discord_id = ?',
      [interaction.user.id]
    );

    const player = playerRows[0];
    if (!player) {
      return interaction.editReply('❌ You are not linked to a character.');
    }

    const serverId = player.server;
    const command = `server.printpos ${player.username}`;

    try {
      const result = await client.rce.servers.command(serverId.toString(), command, true);
      await interaction.editReply(`📍 **Location** for **${player.username}**:\n\`\`\`${result}\`\`\``);
    } catch (err) {
      console.error(err);
      await interaction.editReply('❌ Failed to retrieve player location from GPortal.');
    }
  }
};