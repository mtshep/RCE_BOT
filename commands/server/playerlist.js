function extractJsonFromLog(logString) {
  const jsonStart = logString.indexOf('[');
  if (jsonStart === -1) return null;

  const jsonString = logString.slice(jsonStart).replace(/\\n/g, '').replace(/\\"/g, '"');
  console.log('[DEBUG] Extracted JSON string:', jsonString);
  try {
    return JSON.parse(jsonString);
  } catch (e) {
    console.error('❌ Failed to parse extracted JSON:', e);
    return null;
  }
}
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

      if (!client.functions.is_json(response)) {
        await interaction.editReply('❌ Unexpected response from server. Check RCON output or logs.');
        await client.functions.log('error', '[PLAYERLIST] Invalid JSON:\n' + response);
        return;
      }

      const players = extractJsonFromLog(response);
      if (!players) {
        await interaction.editReply('❌ Failed to parse player list from server log.');
        return;
      }
      if (!players || players.length === 0) {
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