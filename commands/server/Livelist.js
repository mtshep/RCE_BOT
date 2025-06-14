const { SlashCommandBuilder } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('liveplayers')
    .setDescription('Live Player List')
    .addStringOption(option =>
      option.setName('server')
        .setDescription('Select your server')
        .setRequired(true)),

  async execute(interaction, client) {
    await interaction.deferReply({ ephemeral: true });

    const serverIdentifier = interaction.options.getString('server');

    const [[serverRow]] = await client.database_connection.query(
      'SELECT * FROM servers WHERE identifier = ? LIMIT 1',
      [serverIdentifier]
    );

    if (!serverRow) {
      return interaction.editReply('❌ Invalid server selected.');
    }



    const command = `global.playerlist`;

    try {
      const result = await client.rce.servers.command(serverIdentifier, command, true);
      console.log('[DEBUG] Raw result from server.printpos:', result);

      let locationLine = 'Unavailable';

      if (result && typeof result === 'object' && result.response) {
        locationLine = result.response.trim();
      } else if (typeof result === 'string') {
        const lines = result.split('\n');
        locationLine = lines[1]?.trim() || 'Unavailable';
      }

      await interaction.editReply(
        `📍 **Location** for **${player.display_name}** on **${serverIdentifier}**:\n\`\`\`${locationLine}\`\`\``
      );
    } catch (err) {
      console.error(err);
      await interaction.editReply('❌ Failed to retrieve player location from GPortal.');
    }
  }
};