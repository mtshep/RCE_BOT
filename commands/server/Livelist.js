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
      console.log('[DEBUG] Raw result from global.playerlist:', result);

      if (!result || !result.response) {
        return await interaction.editReply('❌ No player data received from server.');
      }

      // Step 1: Parse the escaped JSON string
      let players;
      try {
        players = JSON.parse(JSON.parse(`"${result.response}"`));
      } catch (e) {
        return await interaction.editReply('❌ Failed to parse player list.');
      }

      if (!Array.isArray(players)) {
        return await interaction.editReply('❌ Player data format invalid.');
      }

      let locationMessages = [];

      for (const player of players) {
        if (!player.DisplayName) continue;

        const displayName = player.DisplayName;
        const printposCommand = `server.printpos "${displayName}"`;

        try {
          const posResult = await client.rce.servers.command(serverIdentifier, printposCommand, true);
          let locationLine = 'Unavailable';

          if (posResult && typeof posResult === 'object' && posResult.response) {
            locationLine = posResult.response.trim();
          } else if (typeof posResult === 'string') {
            const lines = posResult.split('\n');
            locationLine = lines[1]?.trim() || 'Unavailable';
          }

          locationMessages.push(`📍 **${displayName}**:\n\`\`\`${locationLine}\`\`\``);
        } catch (err) {
          locationMessages.push(`📍 **${displayName}**:\n\`\`\`Error retrieving location.\`\`\``);
        }
      }

      const finalMessage = locationMessages.length > 0
        ? locationMessages.join('\n')
        : 'No players online or data unavailable.';

      await interaction.editReply(finalMessage);
    } catch (err) {
      console.error(err);
      await interaction.editReply('❌ Failed to retrieve player data from GPortal.');
    }
  }
};