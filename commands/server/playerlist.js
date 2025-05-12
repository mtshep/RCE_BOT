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

      // Send the RCON command to get the player list
      const response = await client.rce.servers.command(identifier, 'global.playerlist');

      // DEBUG: Post raw response directly into Discord
      await interaction.editReply({
        content: '📦 Raw response from server:\n```json\n' + JSON.stringify(response, null, 2).slice(0, 1900) + '\n```'
      });

      await client.functions.log('info', '[PLAYERLIST] Raw response:\n' + JSON.stringify(response, null, 2));
      return;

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