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

      // Extract all DisplayName values using regex
      const displayNames = [...result.response.matchAll(/"DisplayName":\s*"([^"]+)"/g)].map(m => m[1]);

      if (!displayNames.length) {
        return await interaction.editReply('❌ No players found in response.');
      }

      const playerData = [];

      for (const name of displayNames) {
        const command = `server.printpos "${name}"`;
        try {
          const res = await client.rce.servers.command(serverIdentifier, command, true);
          let location = 'Unavailable';

          if (res && typeof res === 'object' && res.response) {
            location = res.response.trim();
          } else if (typeof res === 'string') {
            const lines = res.split('\n');
            location = lines[1]?.trim() || 'Unavailable';
          }

          playerData.push({ name, location });
        } catch {
          playerData.push({ name, location: 'Error retrieving location' });
        }
      }

      const chunks = [];
      while (playerData.length) chunks.push(playerData.splice(0, 10)); // paginate every 10 entries

      const embeds = chunks.map((chunk, i) => ({
        title: `📍 Player Locations (Page ${i + 1}/${chunks.length})`,
        color: 0x3498db,
        fields: chunk.map(p => ({
          name: p.name,
          value: `\`\`\`${p.location}\`\`\``,
          inline: false
        }))
      }));

      await interaction.editReply({ embeds });
    } catch (err) {
      console.error(err);
      await interaction.editReply('❌ Failed to retrieve player data from GPortal.');
    }
  }
};