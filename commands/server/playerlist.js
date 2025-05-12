const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('playerlist')
    .setDescription('Displays the list of online players from the server'),

  async execute(interaction, client) {
    await interaction.deferReply();

    try {
      // Get server info linked to the guild
      const server = await client.functions.get_server_discord(client, interaction.guild.id);
      const identifier = server.identifier;

      // Send the RCON command and wait for the server to send a console message in response
      await client.rce.servers.command(identifier, 'global.playerlist');

      // Wait for the server to send a console message in response
      const logResponse = await client.rce.servers.listen(identifier, {
        filter: (msg) => msg.includes('global.playerlist') || msg.includes('"DisplayName":'),
        timeout: 5000
      });

      const jsonStart = logResponse.indexOf('[');
      if (jsonStart === -1) {
        await interaction.editReply('❌ No player data found in console output.');
        await client.functions.log('error', '[PLAYERLIST] No JSON array found in log response:\n' + logResponse);
        return;
      }

      const jsonString = logResponse.slice(jsonStart).replace(/\\n/g, '').replace(/\\"/g, '"');
      let players;
      try {
        players = JSON.parse(jsonString);
      } catch (err) {
        await interaction.editReply('❌ Failed to parse player list JSON.');
        await client.functions.log('error', '[PLAYERLIST] JSON parse error:\n' + jsonString);
        return;
      }

      if (!Array.isArray(players)) {
        const trimmed = JSON.stringify(players, null, 2).slice(0, 1000);
        await interaction.editReply({
          content: '❌ Unexpected response format. Raw output:\n```json\n' + trimmed + '\n```'
        });
        await client.functions.log('error', '[PLAYERLIST] Unexpected response format:\n' + JSON.stringify(players, null, 2));
        return;
      }

      if (players.length === 0) {
        return interaction.editReply('❌ No players are currently online.');
      }

      const playerList = players
        .map((p, i) => `${i + 1}. **${p.displayName}** (${p.platform})`)
        .join('\n')
        .slice(0, 4000); // Discord embed description limit

      const embed = new EmbedBuilder()
        .setTitle(`🧍 Online Players (${players.length})`)
        .setDescription(playerList)
        .setColor('#00b0f4')
        .setFooter({
          text: server.identifier,
          iconURL: process.env.EMBED_LOGO,
        })
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });

    } catch (err) {
      console.error(err);
      await client.functions.log('error', 'Error fetching player list:', err);
      return interaction.editReply('❌ Failed to retrieve the player list.');
    }
  }
};