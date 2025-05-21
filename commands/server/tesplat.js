// Detect when playerlist command is sent
if (message.includes("Executing console system command 'global.playerlist'")) {
  console.log(`\n[${server.identifier}] Playerlist command sent.`);
}

// Detect and parse the JSON blob from global.playerlist output
if (message.includes('"DisplayName":')) {
  try {
    const start = message.indexOf('[\n');
    const jsonStr = message.slice(start)
      .replace(/\\n/g, '')   // Remove escaped newlines
      .replace(/\\"/g, '"'); // Unescape quotes

    const players = JSON.parse(jsonStr);

    console.log(`\n[${server.identifier}] Online Players (${players.length}):`);
    players.slice(0, 5).forEach((p, i) => {
      console.log(`${i + 1}. ${p.DisplayName} - Health: ${p.Health}, Ping: ${p.Ping}, Time: ${p.ConnectedSeconds}s`);
    });
  } catch (err) {
    console.error('[playerlist parser error]', err.message);
  }
}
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